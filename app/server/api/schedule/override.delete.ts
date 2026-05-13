import { useDB, schema } from '~/server/database'
import { eq } from 'drizzle-orm'
import { refreshBlockAlerts } from '~/server/bot/notifications/scheduler'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const date = (query.date as string) || new Date().toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

  const db = useDB()
  const existing = db.select().from(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, date))
    .get()

  if (!existing) {
    return { ok: true, message: 'No override to clear', date }
  }

  db.delete(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, date))
    .run()

  refreshBlockAlerts()

  return { ok: true, message: 'Override cleared — using default schedule', date }
})
