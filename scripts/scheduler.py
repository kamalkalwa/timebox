#!/usr/bin/env python3
"""
timebox — Notification Scheduler

Runs continuously. Sends Telegram notifications at the block-transition times
defined in the default schedule. Works locally (python3 scheduler.py) or
on any persistent host (fly.io, Hetzner, Railway, etc.).

Time zone: set via TZ env var (default UTC). Example: TZ=America/New_York.

Edit the schedule below to match your own day. Each block fires 2 minutes
before its start time so the notification arrives in time to declare.
"""

import os
import subprocess
import sys
from pathlib import Path

import requests
from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger

BASE_DIR = Path(__file__).parent
NOTIFY   = str(BASE_DIR / "telegram-notify.py")
TZ       = os.environ.get("TZ", "UTC")

TG_TOKEN      = os.environ.get("TELEGRAM_BOT_TOKEN", "")
NOTIFY_URL    = os.environ.get("NOTIFY_URL", "http://localhost:3000/api/notifications/due-now")
NOTIFY_SECRET = os.environ.get("NOTIFY_SHARED_SECRET", "")


def fire(slot: str) -> None:
    result = subprocess.run(
        [sys.executable, NOTIFY, slot],
        capture_output=True,
        text=True,
        env=os.environ.copy(),
    )
    print(result.stdout.strip() or result.stderr.strip())


def fire_due_now() -> None:
    """Poll the Nuxt app for end-of-block prompts due this minute and forward
    them to Telegram. Source of truth is Nuxt — respects /late overrides and
    manual block reorders that this Python process doesn't know about."""
    if not NOTIFY_SECRET or not TG_TOKEN:
        return
    try:
        r = requests.get(NOTIFY_URL, headers={"x-notify-secret": NOTIFY_SECRET}, timeout=10)
        if r.status_code != 200:
            print(f"due-now: HTTP {r.status_code} — {r.text[:200]}")
            return
        data = r.json()
        messages = data.get("messages", [])
        if not messages:
            return
        for msg in messages:
            send = requests.post(
                f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage",
                json=msg,
                timeout=10,
            )
            if send.status_code != 200:
                print(f"telegram send: HTTP {send.status_code} — {send.text[:200]}")
            else:
                print(f"sent end-prompt: {msg.get('text', '')[:60]}")
    except Exception as exc:
        print(f"fire_due_now error: {exc}")


scheduler = BlockingScheduler(timezone=TZ)
add = scheduler.add_job


# ── Every minute: poll Nuxt for end-of-block prompts ─────────────────────────
# Fires at :15 of every minute so it lands AFTER the local-time minute boundary
# (Nuxt computes the current minute in TZ and returns prompts for blocks ending now).
add(fire_due_now, CronTrigger(second=15, timezone=TZ))


# ── Daily (every day) ─────────────────────────────────────────────────────────
add(fire, CronTrigger(hour=6,  minute=58, timezone=TZ), args=["wake"])
# Fires inside Reading (22:00–22:30), before the phone-free wind-down block —
# nothing should need the phone after that.
add(fire, CronTrigger(hour=22, minute=5,  timezone=TZ), args=["night_review"])

# ── Mon-Sat (weekday template) ───────────────────────────────────────────────
add(fire, CronTrigger(day_of_week="mon-sat", hour=7,  minute=28, timezone=TZ), args=["workout"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=8,  minute=28, timezone=TZ), args=["breakfast"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=8,  minute=58, timezone=TZ), args=["learning_1"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=10, minute=28, timezone=TZ), args=["learning_2"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=11, minute=58, timezone=TZ), args=["admin"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=12, minute=58, timezone=TZ), args=["lunch"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=13, minute=58, timezone=TZ), args=["deep_work"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=15, minute=38, timezone=TZ), args=["wrap_work"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=16, minute=58, timezone=TZ), args=["collab_work"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=18, minute=58, timezone=TZ), args=["dinner"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=19, minute=58, timezone=TZ), args=["personal_project"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=21, minute=58, timezone=TZ), args=["reading"])
add(fire, CronTrigger(day_of_week="mon-sat", hour=22, minute=28, timezone=TZ), args=["wind_down"])

# ── Sunday (lighter — review + family) ───────────────────────────────────────
add(fire, CronTrigger(day_of_week="sun", hour=9,  minute=58, timezone=TZ), args=["sunday_review"])
add(fire, CronTrigger(day_of_week="sun", hour=10, minute=58, timezone=TZ), args=["sunday_learning"])
add(fire, CronTrigger(day_of_week="sun", hour=13, minute=58, timezone=TZ), args=["sunday_backlog"])
add(fire, CronTrigger(day_of_week="sun", hour=15, minute=58, timezone=TZ), args=["sunday_prep"])
add(fire, CronTrigger(day_of_week="sun", hour=17, minute=28, timezone=TZ), args=["sunday_family"])


if __name__ == "__main__":
    print(f"timebox scheduler running (TZ={TZ})...")
    print(f"Scheduled jobs: {len(scheduler.get_jobs())}")
    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        print("Scheduler stopped.")
