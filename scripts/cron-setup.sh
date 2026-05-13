#!/bin/bash
# timebox — Cron Setup
# Run once: bash cron-setup.sh
#
# Installs notification cron jobs for the default schedule into your local crontab.
# Times below match the weekday + sunday templates in scheduler.py.
#
# Prerequisites:
#   export TELEGRAM_BOT_TOKEN="your_token"
#   export TELEGRAM_CHAT_ID="your_chat_id"
#   pip3 install requests
#
# Edit the schedule below to match your own day if you've changed the template.

SCRIPT="python3 $(pwd)/telegram-notify.py"

(crontab -l 2>/dev/null; cat <<EOF

# ── timebox notifications ────────────────────────────────────────
# Daily (every day)
58 6  * * *   $SCRIPT wake
58 22 * * *   $SCRIPT night_review

# Mon-Sat (weekday template)
28 7  * * 1-6 $SCRIPT workout
28 8  * * 1-6 $SCRIPT breakfast
58 8  * * 1-6 $SCRIPT learning_1
28 10 * * 1-6 $SCRIPT learning_2
58 11 * * 1-6 $SCRIPT admin
58 12 * * 1-6 $SCRIPT lunch
58 13 * * 1-6 $SCRIPT deep_work
38 15 * * 1-6 $SCRIPT wrap_work
58 16 * * 1-6 $SCRIPT collab_work
58 18 * * 1-6 $SCRIPT dinner
58 19 * * 1-6 $SCRIPT personal_project
58 21 * * 1-6 $SCRIPT reading
28 22 * * 1-6 $SCRIPT wind_down

# Sunday (lighter — review + family)
58 9  * * 0   $SCRIPT sunday_review
58 10 * * 0   $SCRIPT sunday_learning
58 13 * * 0   $SCRIPT sunday_backlog
58 15 * * 0   $SCRIPT sunday_prep
28 17 * * 0   $SCRIPT sunday_family
# ────────────────────────────────────────────────────────────────
EOF
) | crontab -

echo "Cron jobs installed. Run 'crontab -l' to verify."
