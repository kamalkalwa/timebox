import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { mkdirSync } from 'fs'
import { dirname } from 'path'
import * as schema from './schema'

let _db: ReturnType<typeof drizzle> | null = null

export function createTables(sqlite: InstanceType<typeof Database>) {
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
    CREATE TABLE IF NOT EXISTS schedule_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL UNIQUE,
      late_start TEXT NOT NULL,
      blocks TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS budgets (
      category TEXT PRIMARY KEY,
      cap INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS day_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      track TEXT NOT NULL,
      priority TEXT NOT NULL,
      UNIQUE(date, track)
    );
    CREATE TABLE IF NOT EXISTS meal_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workout_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      exercise TEXT NOT NULL,
      weight INTEGER,
      reps INTEGER,
      sets INTEGER,
      raw TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS weight_logs (
      date TEXT PRIMARY KEY,
      grams INTEGER NOT NULL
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
}

// Older databases predate these columns; CREATE TABLE IF NOT EXISTS won't add them.
export function migrate(sqlite: InstanceType<typeof Database>) {
  const cols = (sqlite.prepare('PRAGMA table_info(block_logs)').all() as Array<{ name: string }>)
    .map(c => c.name)
  if (!cols.includes('declaration')) sqlite.exec('ALTER TABLE block_logs ADD COLUMN declaration TEXT')
  if (!cols.includes('output')) sqlite.exec('ALTER TABLE block_logs ADD COLUMN output TEXT')
}

export function useDB() {
  if (!_db) {
    const config = useRuntimeConfig()
    const dbPath = config.dbPath as string
    mkdirSync(dirname(dbPath), { recursive: true })
    const sqlite = new Database(dbPath)
    sqlite.pragma('journal_mode = WAL')
    sqlite.pragma('foreign_keys = ON')
    createTables(sqlite)
    migrate(sqlite)
    _db = drizzle(sqlite, { schema })
  }
  return _db
}

export { schema }
