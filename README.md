# timebox

A self-hosted accountability surface for your day.

A Telegram bot asks you at every block transition: *what did you declare, did you finish it, what's next.* A Nuxt dashboard stores the answers and shows the trendlines.

It is not a productivity dashboard. It is the **asking surface** — the thing that interrupts you at the boundaries you set, with the question you'd otherwise skip.

---

## Why this exists

Most time trackers wait. You forget to log, you log retrospectively, the data rots, you stop opening the app.

timebox flips that. The bot pings at each block transition, asks the single question that block was for, and writes the answer to SQLite. The dashboard is the review surface — you go there on Sunday, not Monday morning.

At the end of every block, the bot sends a separate prompt: *"deep work — done?"* with three inline buttons — **Done / Partial / Skip**. One tap, the answer goes into the log, the next block's declaration is now in front of you. The end-of-block prompt is the load-bearing mechanic — it catches the honest answer inside the five-minute window before rationalization replaces it.

The discipline is not in the data. The discipline is in the asking.

---

## What's in the box

- **Telegram bot** (`grammY`) — block-transition pings, expense logging, daily/weekly summaries
- **Nuxt 3 web app** — dashboard, calendar, day detail, expense ledger, monthly review
- **SQLite + Drizzle** — single-user, single-file database, sub-ms queries
- **Two scheduler options:**
  - `app/server/bot/notifications/scheduler.ts` (node-cron, runs inside the app)
  - `scripts/scheduler.py` (APScheduler, standalone process — useful if you don't want the web app running)
  - `scripts/cron-setup.sh` (plain crontab — simplest, no daemon)

---

## Quick start

### 1. Create a Telegram bot

Talk to [@BotFather](https://t.me/BotFather) and run `/newbot`. Note the token. Then get your chat ID — send any message to your new bot and visit:

```
https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates
```

The numeric `chat.id` in the response is yours.

### 2. Configure env

```bash
cp app/.env.example app/.env
# Edit app/.env — fill in:
#   APP_PASSWORD          — anything you like
#   TELEGRAM_BOT_TOKEN    — from BotFather
#   TELEGRAM_CHAT_ID      — from /getUpdates
#   NOTIFY_SHARED_SECRET  — any long random string; only used between Python and Nuxt
#   TZ                    — e.g. Asia/Kolkata, America/New_York, UTC
```

### 3. Run the web app

```bash
cd app
npm install
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`, log in with `APP_PASSWORD`.

### 4. Pick a notification path

**Option A — node-cron inside the app** (default, recommended)
The scheduler runs automatically when the Nuxt server boots. Nothing more to do.

**Option B — standalone Python scheduler** (recommended; needed for end-of-block prompts)
```bash
cd scripts
pip3 install -r requirements.txt  # apscheduler, requests
export TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... NOTIFY_SHARED_SECRET=... TZ=...
export NOTIFY_URL=http://localhost:3000/api/notifications/due-now  # or your prod URL
python3 scheduler.py
```

The Python scheduler does two jobs: (1) fires the time-based block-start notifications with a rotating quote, and (2) every minute, polls Nuxt's `/api/notifications/due-now` for end-of-block prompts with Done/Partial/Skip buttons. Nuxt is the source of truth for "what's ending right now" — so the prompts respect `/late` overrides and manual reorders that the Python process doesn't know about.

**Option C — plain crontab** (lightest)
```bash
cd scripts
bash cron-setup.sh
```

### 5. Customize your schedule

The default day lives in [`app/server/utils/schedule-config.ts`](app/server/utils/schedule-config.ts). Edit blocks, times, and details there. If you switch to the Python scheduler, mirror the changes in [`scripts/scheduler.py`](scripts/scheduler.py) and [`scripts/cron-setup.sh`](scripts/cron-setup.sh).

The human-readable mirror is [`05-daily-schedule.md`](05-daily-schedule.md). Keep them in sync.

---

## Telegram commands

| Command                   | What it does |
|---------------------------|--------------|
| `/today`                  | Today's full schedule with status |
| `/now`                    | Current block + next block |
| `/expense <amt> <desc>`   | Log an expense |
| `/log <block> <status>`   | Mark a block done / partial / skipped |
| `/stats`                  | Today's progress snapshot |
| `/week`                   | Weekly totals vs targets |
| `/drop`                   | Drop-priority list when you're behind |
| `/mvd`                    | Minimum viable day checklist |
| `/help`                   | List commands |

---

## Deploy

The app is happy on any VPS that can hold a persistent process (Hetzner CX22 is the typical pick — ~$4/mo). [`app/fly.toml`](app/fly.toml) and [`scripts/fly.toml`](scripts/fly.toml) ship as starting points if you want fly.io.

Set the same env vars on the host. Make sure the SQLite volume is mounted persistently — `app/fly.toml` declares a `timebox_data` volume mapped to `/data/timebox.db`.

---

## Project structure

```
timebox/
├── README.md                  — this file
├── 05-daily-schedule.md       — human-readable schedule
├── 13-app-spec.md             — app architecture + data model
├── app/                       — Nuxt 3 web app + bot
│   ├── server/
│   │   ├── bot/               — grammY bot, commands, notifications
│   │   ├── database/          — Drizzle schema + migrations
│   │   ├── api/               — REST endpoints
│   │   └── utils/             — schedule-config, categories, charter
│   ├── pages/                 — dashboard, calendar, day detail, expenses
│   └── components/            — Vue components
└── scripts/                   — alternative schedulers
    ├── telegram-notify.py     — fires one notification for a given slot
    ├── scheduler.py           — APScheduler daemon
    ├── cron-setup.sh          — installs crontab entries
    └── quotes_bank.json       — rotating quotes per slot
```

---

## The thesis

Time-trackers wait. Bots ask. The asking is the discipline.

A dashboard you open is a dashboard you stop opening. A bot that pings is a bot you have to answer. timebox is small, opinionated, and built around the asking surface — not the dashboard.

---

## License

MIT — see [`LICENSE`](LICENSE).
