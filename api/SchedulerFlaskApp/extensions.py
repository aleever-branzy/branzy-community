from flask_apscheduler import APScheduler
import logging

scheduler = APScheduler()

log = logging.getLogger("main_server")
log.setLevel(logging.INFO)
fh = logging.FileHandler("basic_logging.log")
log.addHandler(fh)
