# timebox — a Telegram bot that runs your day

One Telegram chat for everything you track: schedule blocks, expenses, meals, workouts, weight. Slash commands when you know the syntax, a Claude brain when you don't — type "did bench 3 sets of 8 at 60, had a burger, 12 for the taxi" and it logs a workout, a meal, and an expense. Ask "how much did I spend on food this month?" and it answers from your data.

Your instance, your server, your database, your Claude subscription. Nothing touches anyone else's infrastructure.

## What it does

- **Time**: your day is a sequence of blocks (from `server/utils/schedule-config.ts`). The bot prompts a one-line declaration at block start, asks "shipped?" at block end, and sends a nightly receipts table of declared vs done. `/late` rebuilds the rest of the day around your fixed meal/family blocks when you start late.
- **Money**: `/expense 4.50 coffee`, auto-categorized against your keyword list, with monthly caps (`/budget`) and a running ledger. A forwarded bank debit SMS goes to the brain like any other text, and is logged with its source recorded; a phone-side forwarder app can also POST SMS to `/api/sms-ingest`.
- **Health**: `/meal`, `/gym` (with `60x8x3` notation, `same`, `+2.5`), `/weight`. Weekly floors (gym ≥N days, junk ≤N meals) show up in `/health` and the nightly receipt.
- **The brain**: any message that isn't a command goes to Claude with eight tools — log meal / gym / weight, log expenses in batches (Claude picks the category and handles backdating), update or delete an expense by id, undo the last expense, plus a read-only SQL tool over your database for questions. Every write returns a receipt that the bot prints itself, so what reached the database is always shown even if the model stops early. Meal and gym tools call the same parsers the commands use, so data is identical either way. Runs on your Claude subscription via an OAuth token — no API key, no per-token billing.

## Quick start (~15 minutes)

You need: Node 20+, a [fly.io](https://fly.io) account (or any always-on Node host), a Telegram account, and a Claude subscription (for the brain — optional, everything else works without it).

1. **Create your bot**: message [@BotFather](https://t.me/BotFather) → `/newbot` → copy the token.
2. **Get your chat ID**: message [@userinfobot](https://t.me/userinfobot) (or any chat-ID bot) → copy the number. The bot ignores every other chat — this is the security model.
3. **Mint a Claude token** (optional, enables the brain): `claude setup-token` in your terminal → copy the token. This draws from your existing Claude plan; there is nothing to pay beyond it.
4. **Clone, configure, seed**:
   ```sh
   git clone <this repo> && cd <repo>/app
   npm install
   cp .env.example .env   # fill in the values from steps 1-3
   npm run db:seed        # creates tables + loads the example schedule
   npm run dev            # local test: message your bot
   ```
5. **Deploy**:
   ```sh
   fly launch --no-deploy        # creates your app; add a volume for /data
   fly volumes create timebox_data --size 1
   fly secrets set TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... APP_PASSWORD=... NOTIFY_SHARED_SECRET=... CLAUDE_CODE_OAUTH_TOKEN=...
   fly deploy
   ```
   512MB memory is enough, including the Claude brain (`fly scale memory 512`).

## Make it yours

Everything specific to you lives in four files — the shipped content is an example (UTC, USD, generic keywords, a template day); replace it with your life:

| File | What's in it |
|---|---|
| `config/user-config.ts` | app name, timezone, currency, weekly targets, health floors, notification times |
| `config/life-content.ts` | your not-to-do rules (`/charter`), minimum-viable-day checklist (`/mvd`), drop-priority list (`/drop`) |
| `config/keywords.ts` | meal categorization words, expense categorization words |
| `server/utils/schedule-config.ts` | your actual day, block by block (weekday + Sunday variants) |

Keep `TZ` in `config/user-config.ts` and the `TZ` env var (`.env` / `fly.toml`) the same. After editing the schedule, re-run `npm run db:seed`, and update the slot times in `scripts/scheduler.py` to match.

## Notes

- **The web dashboard** (same deployment, protected by `APP_PASSWORD`) shows blocks, expenses, and trends. Set a real password — the fallback is `changeme`.
- **Block-start/block-end prompts** are served by `/api/notifications/due-now` and need an external per-minute poller (fly.io machines can idle). The reference poller is a tiny Python service (`scripts/`) hitting the endpoint with a shared secret (`NOTIFY_SHARED_SECRET`); any cron that can curl once a minute works.
- **The brain without a subscription**: set `ANTHROPIC_API_KEY` instead of `CLAUDE_CODE_OAUTH_TOKEN` to pay per token via the Anthropic console. Model defaults to Sonnet (`ASSISTANT_MODEL` env var overrides).
- **SMS parsing** ships with patterns for common Indian bank / UPI debit formats (`Rs.` / `INR` / `₹`, in `server/bot/callbacks/sms-expense.ts`) — adjust the regexes for your bank, or ignore the feature.
- **Privacy**: free-text messages and the rows the query tool reads are sent to Anthropic's API to generate replies, same as using Claude directly. Slash commands never leave your server.

## Stack

Nuxt 4 + Nitro, grammY (long polling — no webhook, no public bot endpoint), better-sqlite3 + Drizzle on a mounted volume, Claude Agent SDK for the brain, node-cron for scheduled messages. One process, one SQLite file.
