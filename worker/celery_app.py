import os
from celery import Celery
from celery.schedules import crontab

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "wc2026",
    broker=REDIS_URL,
    backend=REDIS_URL,
    include=["tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
)

celery_app.conf.beat_schedule = {
    "lock-matches-every-minute": {
        "task": "tasks.lock_kickoff_matches",
        "schedule": crontab(minute="*"),
    },
    "recompute-leaderboard-every-5-min": {
        "task": "tasks.rebuild_country_leaderboards",
        "schedule": crontab(minute="*/5"),
    },
    "send-pre-match-reminders": {
        "task": "tasks.send_pre_match_reminders",
        "schedule": crontab(minute="*/5"),
    },
}
