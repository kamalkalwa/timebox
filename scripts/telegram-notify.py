#!/usr/bin/env python3
"""
timebox — Telegram block-transition notifier

Usage:
    python3 telegram-notify.py <slot>

Slots:
    wake | workout | breakfast |
    learning_1 | learning_2 | admin |
    lunch | deep_work | wrap_work | collab_work |
    dinner | personal_project | reading | wind_down | night_review |
    sunday_review | sunday_learning | sunday_backlog | sunday_prep | sunday_family

Each slot fires a Telegram message at its scheduled time with:
  - A short rotating quote (from quotes_bank.json)
  - A task line — what the block is asking you to do

Required env vars:
    TELEGRAM_BOT_TOKEN
    TELEGRAM_CHAT_ID
"""

import sys
import os
import json
import hashlib
import requests
from datetime import date
from pathlib import Path

# ── Config ────────────────────────────────────────────────────────────────────
TOKEN   = os.environ.get("TELEGRAM_BOT_TOKEN", "")
CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "")

BASE_DIR    = Path(__file__).parent
BANK_FILE   = BASE_DIR / "quotes_bank.json"

# ── Task lines — what each block is asking of you ────────────────────────────
TASKS = {
    # Weekday slots
    "wake":              "Feet on the floor. Water. No phone for the first hour.",
    "workout":           "Move the body. Gym / run / yoga — whatever you committed to. 60 min.",
    "breakfast":         "Eat. Shower. Dress. Be at your desk by 09:00.",
    "learning_1":        "90 min — new content. Study / read / take notes. Phone in another room.",
    "learning_2":        "90 min — practice. Problems, retrieval, answer writing. Apply what you took in.",
    "admin":             "60 min batched admin. Slack, email, async catch-up. No deep work here.",
    "lunch":             "Eat. Walk. No screens.",
    "deep_work":         "Declare ONE deliverable. 90 min on the hardest task of the day.",
    "wrap_work":         "80 min. Finish what you started. Get to a clean handoff state.",
    "collab_work":       "Meetings, code review, pair programming, syncs. NOT new deep work.",
    "dinner":            "Eat. Light. Be done in 30 min.",
    "personal_project":  "120 min. Side project / writing / skill-building. Independent compounding work.",
    "reading":           "Book or article. No screens preferred. 30 min.",
    "wind_down":         "Phone away. Light reading. Family time. Wind down for sleep.",
    "night_review":      "Did you finish what you declared? One honest sentence. Set tomorrow's ONE priority.",
    # Sunday slots
    "sunday_review":     "Weekly review. Numbers, goals, what worked. Pick next week's ONE priority per track.",
    "sunday_learning":   "Longer learning block. Pick the weakest area from the review.",
    "sunday_backlog":    "Week's leftover priorities. Side project deep dive. Pick what moves the needle.",
    "sunday_prep":       "Plan next week. Pre-write content. Clear admin. Load tomorrow's first task.",
    "sunday_family":     "Phone away. Be present till sleep.",
}

# ── Slot labels for the notification header ───────────────────────────────────
LABELS = {
    "wake":              "⏰ WAKE",
    "workout":           "💪 WORKOUT",
    "breakfast":         "🥤 BREAKFAST",
    "learning_1":        "📚 LEARNING BLOCK 1 (NEW)",
    "learning_2":        "📚 LEARNING BLOCK 2 (PRACTICE)",
    "admin":             "📥 ADMIN BLOCK",
    "lunch":             "🍽 LUNCH",
    "deep_work":         "🚀 DEEP WORK (90 MIN)",
    "wrap_work":         "🚀 WRAP WORK (80 MIN)",
    "collab_work":       "🤝 COLLABORATION BLOCK",
    "dinner":            "🍽 DINNER",
    "personal_project":  "🛠 PERSONAL PROJECT (2H)",
    "reading":           "📖 READING",
    "wind_down":         "🌙 WIND DOWN",
    "night_review":      "🌙 NIGHT REVIEW",
    "sunday_review":     "📊 SUNDAY REVIEW",
    "sunday_learning":   "📚 SUNDAY LEARNING (DEEP)",
    "sunday_backlog":    "🎯 SUNDAY BACKLOG (2H)",
    "sunday_prep":       "📝 SUNDAY PREP",
    "sunday_family":     "👨‍👩 FAMILY TIME",
}


def load_bank() -> dict:
    with open(BANK_FILE, "r") as f:
        return json.load(f)


def pick_quote(slot: str, quotes: list) -> str:
    """Deterministic pick — same slot, same date → same quote.
    Quotes rotate based on date hash so you don't see the same one twice in a row."""
    seed_str = f"{slot}-{date.today().isoformat()}"
    seed_int = int(hashlib.md5(seed_str.encode()).hexdigest(), 16)
    return quotes[seed_int % len(quotes)]


def send(slot: str) -> None:
    if not TOKEN or not CHAT_ID:
        print("ERROR: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set.")
        sys.exit(1)

    if slot not in TASKS:
        print(f"ERROR: Unknown slot '{slot}'.")
        print(f"Valid slots: {', '.join(TASKS.keys())}")
        sys.exit(1)

    bank   = load_bank()
    quotes = bank.get(slot, ["Show up. Do the work."])
    quote  = pick_quote(slot, quotes)
    task   = TASKS[slot]
    label  = LABELS.get(slot, slot.upper())

    message = (
        f"*{label}*\n\n"
        f"_{quote}_\n\n"
        f"→ {task}"
    )

    url     = f"https://api.telegram.org/bot{TOKEN}/sendMessage"
    payload = {
        "chat_id":    CHAT_ID,
        "text":       message,
        "parse_mode": "Markdown",
    }

    resp = requests.post(url, json=payload, timeout=10)

    if resp.status_code == 200:
        print(f"✓ Sent: {slot}")
    else:
        print(f"✗ Failed ({resp.status_code}): {resp.text}")
        sys.exit(1)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python3 telegram-notify.py <slot>")
        sys.exit(1)
    send(sys.argv[1])
