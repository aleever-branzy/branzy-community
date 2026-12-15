import os

from flask import Flask
from extensions import scheduler
from db_config.config import db


def _required_env(name):
    value = (os.environ.get(name) or "").strip()
    if not value:
        raise RuntimeError(f"{name} is not set (schedular_app.env)")
    return value


class Config:
    SCHEDULER_API_ENABLED = True
    PORT = 8002
    SQLALCHEMY_DATABASE_URI = _required_env("SQLALCHEMY_DATABASE_URI")
    SECRET_KEY = _required_env("SCHEDULER_SECRET_KEY")
    SQLALCHEMY_TRACK_MODIFICATIONS = False


app = Flask(__name__)
app.config.from_object(Config())
db.init_app(app)

scheduler.init_app(app)

with app.app_context():
    import tasks

scheduler.start()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=app.config["PORT"],
        debug=False,
        # use_reloader=False
    )
