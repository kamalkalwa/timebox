import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { scheduleTemplates } from './schema'
import { SCHEDULES } from '../utils/schedule-config'
import type { DayType } from '../utils/schedule-config'

const dbPath = process.env.DB_PATH || './data/timebox.db'

// Ensure data directory exists
import { mkdirSync } from 'fs'
import { dirname } from 'path'
mkdirSync(dirname(dbPath), { recursive: true })

const sqlite = new Database(dbPath)
sqlite.pragma('journal_mode = WAL')

// Single source of truth for DDL — the same createTables/migrate the server
// runs at boot (this file previously had its own drifted copy of the schema).
import { createTables, migrate } from './index'
createTables(sqlite)
migrate(sqlite)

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
