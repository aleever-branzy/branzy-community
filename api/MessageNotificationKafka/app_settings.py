import os

APP_MODE = os.environ.get("APP_MODE", "debug")

BRANZY_WEB_BASE_URL = (
    (os.environ.get("BRANZY_WEB_BASE_URL") or "https://branzy.app").strip().rstrip("/")
)

PUSH_PROVIDER = (os.environ.get("PUSH_PROVIDER") or "fcm").strip().lower()

APNS_AUTH_KEY_PATH = (os.environ.get("APNS_AUTH_KEY_PATH") or "").strip()
APNS_KEY_ID = (os.environ.get("APNS_KEY_ID") or "").strip()
APNS_TEAM_ID = (os.environ.get("APNS_TEAM_ID") or "").strip()
APNS_BUNDLE_ID = (
    (os.environ.get("APNS_BUNDLE_ID") or "app.branzy.mobile").strip()
)
APNS_HOST = (
    (os.environ.get("APNS_HOST") or "https://api.push.apple.com")
    .strip()
    .rstrip("/")
)
APNS_SANDBOX_HOST = (
    (os.environ.get("APNS_SANDBOX_HOST") or "https://api.sandbox.push.apple.com")
    .strip()
    .rstrip("/")
)

EXECUTOR_MAX_WORKERS = int((os.environ.get("NOTIFIER_EXECUTOR_MAX_WORKERS") or "4").strip())

# A short quiet period turns a burst of messages into one notification containing
# the last message. The durable outbox makes this safe across notifier restarts.
MESSAGE_PUSH_DEBOUNCE_SECONDS = max(
    0,
    int((os.environ.get("MESSAGE_PUSH_DEBOUNCE_SECONDS") or "6").strip()),
)
MESSAGE_PUSH_OUTBOX_POLL_SECONDS = max(
    0.2,
    float((os.environ.get("MESSAGE_PUSH_OUTBOX_POLL_SECONDS") or "1").strip()),
)

KAFKA_BOOTSTRAP = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(",")
