// ═══════════════════════════════════════════════════════════════════
// USER CONFIG — everything specific to the owner lives under config/.
// Forking this app? Your edit list:
//   1. this file            — app name, timezone, currency, targets, floors
//   2. config/life-content.ts — your charter / minimum-day / drop lists
//   3. config/keywords.ts     — meal + expense auto-categorization words
//   4. server/utils/schedule-config.ts — your actual day blocks
// The values below are examples. Replace them with your own.
// ═══════════════════════════════════════════════════════════════════

export const APP_NAME = 'timebox'

// IANA timezone your day runs in, e.g. 'America/New_York' or 'Europe/Berlin'.
// Keep it in sync with the TZ env var of the server (fly.toml / .env).
export const TZ = 'UTC'
export const NUM_LOCALE = 'en-US' // money/number formatting locale
export const CURRENCY = { code: 'USD', symbol: '$' } as const

// Weekly health floors the /health command holds you to
export const MEAL_FLOORS = { gymPerWeek: 4, junkPerWeek: 3 }

// Weekly targets — single source of truth for /week, the Sunday report
// and the dashboard.
export const WEEKLY_TARGETS = {
  learningHours: 20, // deep-study track (template: 3h × 6 weekdays + 2h Sunday)
  workHours: 29, // template: ~4h50 × 6 weekdays
  gymDays: 6,
  contentHours: 5, // content/distribution block-time
  buildHours: 12, // side-project time (Sunday report; stored in dailySummaries.contentMin)
}

// Minutes-of-day for the two poll-driven notifications (api/notifications/due-now)
export const NOTIFY_TIMES = {
  morningReadMin: 8 * 60 + 58, // 08:58 — just before the first declaration block
  receiptsMin: 22 * 60 + 5, // 22:05 — night review, before the phone-free wind-down
}
