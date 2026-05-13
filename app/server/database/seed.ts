import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { scheduleTemplates } from './schema'
import { SCHEDULES } from '../utils/schedule-config'
import type { DayType } from '../utils/schedule-config'

const dbPath = process.env.DB_PATH || './data/wealth.db'

// Ensure data directory exists
import { mkdirSync } from 'fs'
import { dirname } from 'path'
mkdirSync(dirname(dbPath), { recursive: true })

const sqlite = new Database(dbPath)
sqlite.pragma('journal_mode = WAL')

// Create tables
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS schedule_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day_type TEXT NOT NULL,
    start_time TEXT NOT NULL,
    duration_min INTEGER NOT NULL,
    activity TEXT NOT NULL,
    details TEXT,
    category TEXT NOT NULL,
    sort_order INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS block_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    block_start TEXT NOT NULL,
    activity TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    planned_min INTEGER NOT NULL,
    actual_min INTEGER,
    notes TEXT,
    logged_via TEXT NOT NULL DEFAULT 'web'
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    amount INTEGER NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    logged_via TEXT NOT NULL DEFAULT 'web'
  );

  CREATE TABLE IF NOT EXISTS daily_summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,
    learning_hours REAL NOT NULL DEFAULT 0,
    work_hours REAL NOT NULL DEFAULT 0,
    workout_min INTEGER NOT NULL DEFAULT 0,
    content_min INTEGER NOT NULL DEFAULT 0,
    blocks_done INTEGER NOT NULL DEFAULT 0,
    blocks_total INTEGER NOT NULL DEFAULT 0,
    total_expenses INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS monthly_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month TEXT NOT NULL UNIQUE,
    income INTEGER DEFAULT 0,
    expenses INTEGER DEFAULT 0,
    savings INTEGER DEFAULT 0,
    loan_payments INTEGER DEFAULT 0,
    cc_balance INTEGER DEFAULT 0,
    loan INTEGER DEFAULT 0,
    cash INTEGER DEFAULT 0,
    liquid_nw INTEGER DEFAULT 0,
    total_nw INTEGER DEFAULT 0,
    apps_sent INTEGER DEFAULT 0,
    interviews INTEGER DEFAULT 0,
    linkedin_followers INTEGER DEFAULT 0,
    newsletter_subs INTEGER DEFAULT 0,
    learning_hours REAL DEFAULT 0,
    workout_sessions INTEGER DEFAULT 0
  );
`)

const db = drizzle(sqlite)

// Clear existing templates
sqlite.exec('DELETE FROM schedule_templates')

// Seed schedule templates
const dayTypes: DayType[] = ['weekday', 'sunday']

for (const dayType of dayTypes) {
  const blocks = SCHEDULES[dayType]
  blocks.forEach((block, index) => {
    db.insert(scheduleTemplates).values({
      dayType,
      startTime: block.startTime,
      durationMin: block.durationMin,
      activity: block.activity,
      details: block.details || null,
      category: block.category,
      sortOrder: index,
    }).run()
  })
}

console.log('Database seeded successfully!')
console.log(`Seeded ${dayTypes.length} day types with schedule templates.`)
sqlite.close()
