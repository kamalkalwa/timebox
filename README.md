# timebox

A self-hosted Telegram bot and Nuxt dashboard for running your day in time blocks. At the start of each block the bot asks what you'll get done; at the end it asks whether you did it, with Done / Partial / Skip buttons. It also logs expenses, meals, workouts and weight. Anything you type that isn't a command goes to Claude, which logs it or answers questions about your data.

Single user, one SQLite file, runs on a $4 VPS or fly.io.

![Dashboard: today's blocks with done, partial and skipped status, the current block, weekly learning hours and month spend](docs/screenshots/dashboard.png)

| A past day | Expenses |
|---|---|
| ![Day view: every block of the day with its status and done/partial/skipped counts](docs/screenshots/day.png) | ![Expense ledger with the month's total by category, entries logged from Telegram and bank SMS](docs/screenshots/expenses.png) |

The screenshots use demo data.

```mermaid
flowchart LR
    TG[Telegram chat] <-->|grammY, long polling| BOT
    SMS[Phone SMS forwarder] -->|POST /api/sms-ingest| API
    PY[Python scheduler] -->|polls /api/notifications/due-now| API
    PY -->|block-start and end-of-block prompts| TG
    subgraph APP[Nuxt app]
        BOT[Bot commands and buttons]
        AI[Claude assistant]
        API[REST API]
        CRON[node-cron: briefing, summaries]
        UI[Dashboard]
    end
    BOT -->|free text| AI
    AI -->|log tools, read-only query_db| DB[(SQLite)]
    BOT --> DB
    API --> DB
    UI --> API
    CRON -->|messages| TG
```

## Features

**Schedule and check-ins**
- Your day lives in `app/server/utils/schedule-config.ts`. The bot pings at each block start, asks for the one deliverable (the declaration), and at block end asks what shipped (the output). Both are saved per block.
- End-of-block prompts with Done / Partial / Skip buttons. One tap logs it.
- `/late 10:00` rebuilds the rest of today for a late start. `/override` inserts an event into today.
- Morning briefing, nightly summary, Monday timetable and Sunday weekly stats.

**Money**
- `/expense 4.50 coffee`, or just type "12 for the taxi".
- Bank SMS auto-logging: a forwarder app on your phone (MacroDroid, SMS Forwarder, Tasker) POSTs each SMS to `/api/sms-ingest`. Debits are parsed, categorized and confirmed in Telegram; OTPs, credits and promos are ignored. The parser targets Indian bank and UPI SMS formats.
- 16 expense categories and monthly caps per category (`/budget`).

**Health**
- `/meal`, `/gym`, `/weight`, `/health`. Meals are categorized from keywords, workouts are parsed from `bench 60x8x3`, and `/health` checks the week against your floors (gym days, junk meals).

**Claude assistant**
- Free text goes to Claude through the Claude Agent SDK, with tools to log meals, workouts and expenses (and fix or delete an expense), plus a read-only `query_db` tool for questions like "how much did I spend on food this month?".
- One message can hold several things: "did bench 3 sets of 8 at 60, had a burger, 12 for the taxi" logs a workout, a meal and an expense.

**Dashboard** (Nuxt 3): today's timeline, calendar, day detail, expense ledger and weekly targets. All `/api` routes are deny-by-default behind a session cookie or the shared secret.

## Stack

grammY (long polling), Nuxt 3, SQLite with Drizzle, node-cron, Claude Agent SDK. An optional Python scheduler (APScheduler) is in `scripts/`.

## Quick start

**1. Create a Telegram bot.** Talk to [@BotFather](https://t.me/BotFather) and run `/newbot`. Send your bot any message, then open `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates`; the numeric `chat.id` is your chat ID.

**2. Configure env.**

```bash
cp app/.env.example app/.env
```

| Variable | |
|---|---|
| `APP_PASSWORD` | dashboard login |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | from step 1 |
| `NOTIFY_SHARED_SECRET` | any long random string; used by the Python scheduler and the SMS forwarder |
| `DB_PATH` | e.g. `./data/timebox.db` |
| `TZ` | e.g. `America/New_York`, `Europe/Berlin`, `UTC` |
| `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` | for the assistant; without one, free text gets a "not configured" reply and the commands still work |
| `ASSISTANT_MODEL` | optional model override |

**3. Run the app.**

```bash
cd app
npm install
npm run dev
```

Open `http://localhost:3000` and log in with `APP_PASSWORD`. The SQLite file and its tables are created on first start, and the bot and the node-cron jobs start with the server.

**4. Run the Python scheduler** (needed for end-of-block prompts).

```bash
cd scripts
pip3 install -r requirements.txt
export TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... NOTIFY_SHARED_SECRET=... TZ=...
export NOTIFY_URL=http://localhost:3000/api/notifications/due-now
python3 scheduler.py
```

It sends the block-start pings with a rotating quote, and every minute it asks Nuxt's `/api/notifications/due-now` which blocks are ending. Nuxt decides, so `/late` and `/override` changes are respected. If you'd rather not run a daemon, `bash scripts/cron-setup.sh` installs plain crontab entries for the block-start pings.

**5. Make it yours.** Edit these four files:
- `app/config/user-config.ts`: app name, timezone, currency, weekly targets, health floors, notification times
- `app/config/life-content.ts`: the not-to-do charter and the `/mvd` and `/drop` lists
- `app/config/keywords.ts`: meal and expense auto-categorization words
- `app/server/utils/schedule-config.ts`: your day blocks (mirror changes in `scripts/scheduler.py` and `scripts/cron-setup.sh` if you use them)

## Telegram commands

| Command | What it does |
|---|---|
| `/today`, `/now`, `/timetable` | today's schedule, current and next block, the week |
| `/late <HH:MM>` | rebuild today for a late start |
| `/override <activity> <HH:MM>-<HH:MM>` | insert an event into today |
| `/log <block#> <status>` | mark a block done / partial / skipped |
| `/expense <amt> <desc>` | log an expense; `/expense today`, `/expense month` to view |
| `/budget` | month spend vs caps; `/budget shopping 300` sets a cap |
| `/meal`, `/meals` | log a meal, today's eating timeline |
| `/gym` | log a workout (`bench 60x8x3`), last session, history |
| `/weight`, `/health` | log weight and see the trend, weekly health floors |
| `/stats`, `/week` | today's progress, weekly totals vs targets |
| `/drop`, `/mvd`, `/charter` | what to cut when behind, minimum viable day, today's charter rule |
| `/help` | everything above, with examples |

## Deploy

Any VPS that can keep a process running works (a Hetzner CX22 is about $4/month). `app/fly.toml` and `scripts/fly.toml` are starting points for fly.io; `app/fly.toml` mounts a `timebox_data` volume for the SQLite file. Set the same env vars on the host.

## Project structure

```
timebox/
├── 05-daily-schedule.md   readable copy of the template day
├── 13-app-spec.md         architecture and data model
├── app/                   Nuxt 3 app + bot
│   ├── config/            user config, charter, keywords
│   ├── server/bot/        grammY bot, commands, callbacks, assistant, notifications
│   ├── server/api/        REST endpoints, SMS ingest, notifications
│   ├── server/database/   Drizzle schema
│   ├── server/utils/      schedule, categories, health, expenses
│   └── pages/             dashboard, calendar, day detail, expenses
└── scripts/               Python scheduler, crontab setup, quotes
```

## License

MIT, see [LICENSE](LICENSE).
