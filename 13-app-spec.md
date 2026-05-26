# timebox — App Specification

## Overview

Nuxt 3 web app + Telegram bot for daily schedule accountability, expense tracking, and block-level progress logging. Single-user. Self-hosted.

The bot is the surface. It asks at every block transition. You answer. The dashboard is for review, not for entry.

## Tech Stack

| Component   | Choice                       | Why |
|-------------|------------------------------|-----|
| Framework   | Nuxt 3 (Vue 3 + Nitro)       | SSR, file-based routing, server API |
| Database    | SQLite via Drizzle ORM       | Single-user. Zero external deps. Sub-ms queries. |
| Telegram    | grammY                       | TypeScript-first, webhook support |
| Scheduling  | node-cron + APScheduler      | Block-transition notifications, daily summaries |
| UI          | Tailwind CSS + Heroicons     | Fast, clean |
| Deploy      | fly.io / Hetzner / any VPS   | Needs persistent cron — serverless won't work |
| Auth        | Single password in `.env`    | Single-user. No OAuth. |
| Timezone    | Set via `TZ` env (default UTC) | All times stored as `HH:MM` strings, not Unix timestamps |

## Architecture

```
app/
├── server/
│   ├── database/
│   │   ├── schema.ts             # Drizzle ORM tables
│   │   ├── migrations/
│   │   ├── seed.ts               # Seed schedule from schedule-config
│   │   └── index.ts              # DB connection
│   ├── api/
│   │   ├── auth/login.post.ts
│   │   ├── schedule/
│   │   │   ├── today.get.ts
│   │   │   ├── [date].get.ts
│   │   │   └── log.post.ts
│   │   ├── expenses/
│   │   │   ├── index.get.ts
│   │   │   ├── index.post.ts
│   │   │   └── summary.get.ts
│   │   ├── metrics/
│   │   │   ├── dashboard.get.ts
│   │   │   ├── weekly.get.ts
│   │   │   └── monthly.get.ts
│   │   └── telegram/
│   │       └── webhook.post.ts
│   ├── bot/
│   │   ├── index.ts              # grammY bot + commands
│   │   ├── commands/             # /today, /now, /expense, /log, /stats, /week, /drop, /mvd
│   │   └── notifications/
│   │       ├── scheduler.ts      # node-cron job manager
│   │       ├── morning-briefing.ts
│   │       ├── transition.ts
│   │       ├── daily-summary.ts
│   │       └── weekly-stats.ts
│   ├── utils/
│   │   ├── schedule-config.ts    # Day templates as TypeScript (single source of truth)
│   │   ├── day-resolver.ts       # Date → day type
│   │   └── categories.ts         # Category enum + colors
│   └── plugins/
│       └── bot.ts                # Start bot + scheduler on server boot
├── pages/
│   ├── index.vue                 # Dashboard
│   ├── login.vue
│   ├── calendar.vue              # Month grid
│   ├── day/[date].vue            # Day detail + block logging
│   ├── expenses.vue
│   └── review/[month].vue        # Monthly review auto-populated
├── components/
│   ├── schedule/ (DayTimeline, TimeBlock, BlockLogger, DayTypeBadge)
│   ├── dashboard/ (TodayProgress, WeeklyTotals, StreakCounter)
│   ├── expenses/ (ExpenseForm, ExpenseList, ExpenseSummary)
│   └── ui/ (AppHeader, AppSidebar, StatCard)
└── composables/ (useAuth, useSchedule, useExpenses, useDashboard)
```

## Data Models

### `schedule_templates`
Seeded from `schedule-config.ts`.

| Column       | Type        | Description |
|--------------|-------------|-------------|
| id           | integer PK  | |
| day_type     | text        | `'weekday'` / `'sunday'` (extend as needed) |
| start_time   | text        | `'HH:MM'` |
| duration_min | integer     | |
| activity     | text        | Block name |
| details      | text?       | Description |
| category     | text        | See `categories.ts` |
| sort_order   | integer     | Display order |

### `block_logs`
Actual vs planned tracking.

| Column      | Type       | Description |
|-------------|------------|-------------|
| id          | integer PK | |
| date        | text       | `'YYYY-MM-DD'` |
| block_start | text       | `'HH:MM'` |
| activity    | text       | |
| category    | text       | |
| status      | text       | `'done'` / `'partial'` / `'skipped'` / `'pending'` |
| planned_min | integer    | |
| actual_min  | integer?   | |
| notes       | text?      | |
| logged_via  | text       | `'web'` / `'telegram'` |

### `expenses`

| Column      | Type       | Description |
|-------------|------------|-------------|
| id          | integer PK | |
| date        | text       | `'YYYY-MM-DD'` |
| amount      | integer    | Stored as smallest currency unit (paise/cents) to avoid float drift |
| category    | text       | food / transport / subscriptions / shopping / bills / other |
| description | text       | |
| logged_via  | text       | `'web'` / `'telegram'` |

### `daily_summaries`
Auto-generated at end of day.

| Column         | Type           | Description |
|----------------|----------------|-------------|
| id             | integer PK     | |
| date           | text (unique)  | |
| learning_hours | real           | |
| work_hours     | real           | |
| workout_min    | integer        | |
| blocks_done    | integer        | |
| blocks_total   | integer        | |
| total_expenses | integer        | smallest currency unit |

### `monthly_metrics`
For the monthly review page.

| Column                                                | Type    | Description |
|-------------------------------------------------------|---------|-------------|
| id                                                    | integer PK | |
| month                                                 | text    | `'YYYY-MM'` |
| income / expenses / savings / net_worth               | integer | smallest currency unit |
| learning_hours                                        | real    | |
| workout_sessions                                      | integer | |

## Category Colors

| Category | Color    | Hex     |
|----------|----------|---------|
| work     | Cyan     | #0891B2 |
| learning | Indigo   | #4F46E5 |
| workout  | Emerald  | #059669 |
| personal | Amber    | #D97706 |
| family   | Pink     | #EC4899 |
| buffer   | Gray     | #6B7280 |
| admin    | Violet   | #8B5CF6 |
| meals    | Yellow   | #F59E0B |
| sleep    | Dark     | #1F2937 |

## Telegram Bot

### Commands

| Command                       | Example                | Action |
|-------------------------------|------------------------|--------|
| `/today`                      | `/today`               | Today's full schedule with status |
| `/now`                        | `/now`                 | Current block + next block |
| `/expense <amt> <desc>`       | `/expense 500 lunch`   | Log expense, auto-categorize by keywords |
| `/log <block> <status>`       | `/log deep_work done`  | Mark block done/partial/skipped |
| `/stats`                      | `/stats`               | Today's progress snapshot |
| `/week`                       | `/week`                | Weekly totals vs targets |
| `/drop`                       | `/drop`                | Show drop priority list |
| `/mvd`                        | `/mvd`                 | Minimum viable day checklist |
| `/help`                       | `/help`                | List commands |

### Automated Notifications

| Trigger             | Day      | What |
|---------------------|----------|------|
| Morning             | Daily    | Morning briefing — today's blocks, first declared task |
| Each block start    | Weekdays | Transition alert — block name, duration, the asked task |
| **Each block end**  | Daily    | **End-of-block prompt — "X done?" with Done / Partial / Skip buttons** |
| Lunch               | Weekdays | Expense reminder |
| Night               | Daily    | Daily summary — blocks done, hours, expenses, streak |
| Sunday evening      | Sunday   | Weekly stats — full breakdown |

### End-of-block prompt architecture

The end-of-block prompt is the load-bearing accountability mechanic. It fires at the actual end-time of each block (not a fixed cron), so it respects `/late` start adjustments and manual reorders.

Flow:

1. `scripts/scheduler.py` polls `GET /api/notifications/due-now` every minute (at `:15` seconds past, so Nuxt sees the just-completed minute).
2. Nuxt computes the current minute in `TZ`, walks today's effective schedule (post-`/late` and post-override), and returns any blocks whose `endTime == currentMinute` AND whose log status is still `pending`.
3. Each returned message is a fully-formed Telegram `sendMessage` payload with an `inline_keyboard` carrying three buttons: `Done`, `Partial`, `Skip`.
4. Python forwards each payload to `https://api.telegram.org/bot<TOKEN>/sendMessage`.
5. Button taps come back as Telegram `callback_query` updates, handled by the grammY bot, which writes to `block_logs`.

Auth: requests to `/api/notifications/due-now` require the header `x-notify-secret: $NOTIFY_SHARED_SECRET`. Set the same value in `app/.env` (`NOTIFY_SHARED_SECRET=…`) and as an env var for the Python scheduler process.

### Notification scheduler logic
- At midnight: determine tomorrow's day type
- Generate cron entries for each block transition
- Clear and recreate jobs daily
- Use `node-cron` with `TZ` from env (default UTC)

## Pages

### Dashboard (`index.vue`)
- Stat cards: blocks done today, learning hours this week, expenses this month, streak
- Today's timeline with current block highlighted
- Weekly totals (actual vs target)
- Quick actions: log expense, mark block done

### Calendar (`calendar.vue`)
- Month grid view
- Each day: day-type badge, completion %, learning hours
- Click → day detail

### Day Detail (`day/[date].vue`)
- Vertical timeline of all blocks
- Color-coded by category
- Click block → log modal (done/partial/skipped, actual minutes, notes)
- Summary bar: planned vs actual by category

### Expenses (`expenses.vue`)
- Add expense form (amount, category, description)
- Filterable list
- Monthly category breakdown chart

### Monthly Review (`review/[month].vue`)
- Auto-populated from `block_logs` + `expenses` + `monthly_metrics`
- Editable fields for manual entries
- Save to `monthly_metrics`

## Build Sequence (MVP)

### Phase 1 — Skeleton + schedule display
1. Initialize Nuxt 3 app
2. Install: `drizzle-orm`, `better-sqlite3`, `grammy`, `node-cron`, `@nuxtjs/tailwindcss`
3. DB schema + migration
4. `schedule-config.ts` — transcribe day types
5. Dashboard page showing today's schedule (read-only)
6. Single-password auth

### Phase 2 — Logging + Telegram bot core
1. `BlockLogger` component
2. Log API endpoint
3. Telegram bot: `/today`, `/now`, `/log`, `/help`
4. Webhook endpoint
5. Polling for dev, webhook for prod

### Phase 3 — Expenses + notifications
1. Expense table + API
2. `/expense` Telegram command
3. Web expense form + list
4. Morning briefing + daily summary
5. Block transition notifications

### Phase 4 — Dashboard + calendar
1. Dashboard with real aggregated data
2. Calendar month view
3. Weekly stats Telegram (Sunday)
4. Streak tracking

### Phase 5 — Monthly review + polish
1. Monthly review auto-populated
2. Actual vs target comparison charts
3. Drop-priority reminders on skipped blocks
