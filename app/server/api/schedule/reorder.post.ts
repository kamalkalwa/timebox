import { useDB, schema } from '~/server/database'
import { eq } from 'drizzle-orm'
import { refreshBlockAlerts } from '~/server/bot/notifications/scheduler'
import { TZ } from '~/config/user-config'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { blocks } = body

  if (!Array.isArray(blocks) || blocks.length === 0) {
    throw createError({ statusCode: 400, message: 'blocks array required' })
  }

  const db = useDB()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
  const now = new Date().toISOString()

  // Upsert override for today
  const existing = db.select().from(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, today))
    .get()

  if (existing) {
    db.update(schema.scheduleOverrides)
      .set({ lateStart: 'manual', blocks: JSON.stringify(blocks), createdAt: now })
      .where(eq(schema.scheduleOverrides.date, today))
      .run()
  } else {
    db.insert(schema.scheduleOverrides).values({
      date: today,
      lateStart: 'manual',
      blocks: JSON.stringify(blocks),
      createdAt: now,
    }).run()
  }

  // Refresh bot notifications to match new block order
  refreshBlockAlerts()

  return { ok: true, date: today, blockCount: blocks.length }
})
