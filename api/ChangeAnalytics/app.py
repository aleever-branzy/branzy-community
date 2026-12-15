from kafka import KafkaConsumer
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from config import TaskColumnHistoryDbTable, TaskDbTable
import json
from datetime import datetime
import threading
import logging
import os


log = logging.getLogger("main_server")
log.setLevel(logging.INFO)
fh = logging.FileHandler("basic_logging.log")
log.addHandler(fh)


def json_deserializer(data):
    try:
        return json.loads(data.decode("utf-8"))
    except json.JSONDecodeError:
        print(f"Error decoding message: {data}")
        return None


# date_format, used in kafka events
kafka_date_format = "%d %b %Y %H:%M:%S"

# Define the Kafka consumer

add_task_consumer = KafkaConsumer(
    "add-task",
    bootstrap_servers=os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(","),
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    group_id="storing-task-status-statistics-group",
    value_deserializer=json_deserializer,
)

update_task_column_consumer = KafkaConsumer(
    "update-task-column",
    bootstrap_servers=os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(","),
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    group_id="storing-task-status-statistics-group",
    value_deserializer=json_deserializer,
)

update_task_column_success_status_consumer = KafkaConsumer(
    "update-task-column-success-status",
    bootstrap_servers=os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(","),
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    group_id="storing-task-status-statistics-group",
    value_deserializer=json_deserializer,
)


db_url = os.environ.get("SQLALCHEMY_DATABASE_URI", "")
# Define the database engine and session maker
engine = create_engine(db_url)
Session = sessionmaker(bind=engine)


def listen_to_add_task_events():
    for message in add_task_consumer:
        try:
            if message.value is None:
                print("Error decoding message")
                continue

            data = message.value
            date_object = datetime.strptime(data["timestamp"], kafka_date_format)

            data["timestamp"] = date_object
            session = Session()

            item = TaskColumnHistoryDbTable(
                task_id=data["task_id"],
                column_id=data["column_id"],
                start_timestamp=data["timestamp"],
                last_timestamp=data["timestamp"],
                cnt_times_in_column=1,
                prev_column_id=None,
                next_column_id=None,
            )

            session.add(item)
            session.commit()
            session.close()
            print("TaskInfo created")
        except Exception as e:
            log.warning(e)


# Loop over messages and insert items into the database
def listen_to_update_task_column_events():
    for message in update_task_column_consumer:
        try:
            if message.value is None:
                print("Error decoding message")
                continue

            data = message.value
            date_object = datetime.strptime(data["timestamp"], kafka_date_format)

            data["timestamp"] = date_object
            session = Session()

            # Закрываем предыдущий период
            prev_history_line = (
                session.query(TaskColumnHistoryDbTable)
                .filter_by(task_id=data["task_id"], column_id=data["prev_column_id"])
                .first()
            )
            if prev_history_line:
                if prev_history_line.column_id == data["target_column_id"]:
                    session.close()
                    print("TaskInfo not updated")
                    continue

                prev_history_line.next_column_id = data["target_column_id"]

                if prev_history_line.finish_timestamp is None:
                    prev_history_line.finish_timestamp = data["timestamp"]
                    # если значение acc_time_in_column уже есть, то прибавляем к нему разницу между
                    if prev_history_line.acc_time_in_column:
                        prev_history_line.acc_time_in_column = (
                            prev_history_line.acc_time_in_column
                            + (data["timestamp"] - prev_history_line.last_timestamp)
                        )
                    # иначе присваиваем разницу между текущим временем и временем начала
                    else:
                        prev_history_line.acc_time_in_column = (
                            data["timestamp"] - prev_history_line.last_timestamp
                        )
                prev_column_id = prev_history_line.column_id

            else:
                prev_column_id = None
            # Перед созданием новой записи проверяем, была ли задача уже в этой колонке
            target_history_line = (
                session.query(TaskColumnHistoryDbTable)
                .filter_by(task_id=data["task_id"], column_id=data["target_column_id"])
                .first()
            )
            if target_history_line:
                target_history_line.last_timestamp = data["timestamp"]
                target_history_line.finish_timestamp = None
                target_history_line.cnt_times_in_column = (
                    target_history_line.cnt_times_in_column + 1
                )
                target_history_line.prev_column_id = prev_column_id
                target_history_line.next_column_id = None
                session.commit()
                session.close()
                continue
            else:
                new_history_line = TaskColumnHistoryDbTable(
                    task_id=data["task_id"],
                    column_id=data["target_column_id"],
                    start_timestamp=data["timestamp"],
                    last_timestamp=data["timestamp"],
                    cnt_times_in_column=1,
                    prev_column_id=prev_column_id,
                    next_column_id=None,
                )
                session.add(new_history_line)

                session.commit()
                session.close()
                print("TaskInfo new item created")
        except Exception as e:
            log.warning(e)


def listen_to_update_task_column_success_status_events():
    for message in update_task_column_success_status_consumer:
        try:
            if message.value is None:
                print("Error decoding message")
                continue

            data = message.value
            date_object = datetime.strptime(data["timestamp"], kafka_date_format)
            data["timestamp"] = date_object

            task_id = data.get("task_id")
            status = data.get("status", None)
            if task_id is None or status is None:
                continue

            # Determine column_id (prefer event payload, fallback to DB lookup)
            column_id = data.get("column_id")
            session = Session()
            if column_id is None:
                task = session.query(TaskDbTable).filter_by(id=task_id).first()
                column_id = task.column_id if task else None

            if column_id is None:
                session.close()
                continue

            history_line = (
                session.query(TaskColumnHistoryDbTable)
                .filter_by(task_id=task_id, column_id=column_id)
                .order_by(TaskColumnHistoryDbTable.id.desc())
                .first()
            )

            if history_line is None:
                history_line = TaskColumnHistoryDbTable(
                    task_id=task_id,
                    column_id=column_id,
                    start_timestamp=data["timestamp"],
                    last_timestamp=data["timestamp"],
                    finish_timestamp=data["timestamp"] if bool(status) else None,
                    cnt_times_in_column=1,
                    prev_column_id=None,
                    next_column_id=None,
                )
                session.add(history_line)
                session.commit()
                session.close()
                continue

            if bool(status) is True:
                if history_line.finish_timestamp is None:
                    last_ts = history_line.last_timestamp or data["timestamp"]
                    delta = data["timestamp"] - last_ts
                    if delta.total_seconds() >= 0:
                        if history_line.acc_time_in_column:
                            history_line.acc_time_in_column = (
                                history_line.acc_time_in_column + delta
                            )
                        else:
                            history_line.acc_time_in_column = delta

                history_line.finish_timestamp = data["timestamp"]

            else:
                history_line.finish_timestamp = None
                history_line.last_timestamp = data["timestamp"]

            session.commit()
            session.close()
        except Exception as e:
            log.warning(e)





thread1 = threading.Thread(target=listen_to_add_task_events)
thread2 = threading.Thread(target=listen_to_update_task_column_events)
thread3 = threading.Thread(target=listen_to_update_task_column_success_status_events)

thread1.start()
thread2.start()
thread3.start()
