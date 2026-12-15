import logging
import os
import sys

log = logging.getLogger("main_server")
log.setLevel(logging.INFO)

# Always write log file into BaseFlaskApp/ regardless of process CWD.
_baseflaskapp_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
_log_path = os.path.join(_baseflaskapp_dir, "basic_logging.log")

if not log.handlers:
    formatter = logging.Formatter(
        fmt="%(asctime)s %(levelname)s %(name)s: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    fh = logging.FileHandler(_log_path, encoding="utf-8")
    fh.setFormatter(formatter)
    log.addHandler(fh)

    sh = logging.StreamHandler(sys.stderr)
    sh.setFormatter(formatter)
    log.addHandler(sh)
