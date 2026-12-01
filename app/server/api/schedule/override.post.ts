import { useDB, schema } from '~/server/database'
import { eq } from 'drizzle-orm'
import { getTodayEffectiveSchedule } from '~/server/utils/late-schedule'
import { applyEventOverride } from '~/server/utils/event-override'
import type { EventOverrideInput } from '~/server/utils/event-override'
import { refreshBlockAlerts } from '~/server/bot/notifications/scheduler'
import { TZ } from '~/config/user-config'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { activity, startTime, endTime, category, shiftMin, shiftDirection } = body

  if (!activity || !startTime || !endTime) {
    throw createError({ statusCode: 400, message: 'activity, startTime, and endTime are required' })
  }

  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    throw createError({ statusCode: 400, message: 'startTime and endTime must be HH:MM format' })
  }

  const validCategories = ['learning', 'work', 'workout', 'content', 'family', 'buffer', 'admin', 'meals']
  if (category && !validCategories.includes(category)) {
    throw createError({ statusCode: 400, message: `category must be one of: ${validCategories.join(', ')}` })
  }

  // Get current effective schedule (respects existing overrides)
  const { blocks: currentBlocks } = await getTodayEffectiveSchedule()

  const input: EventOverrideInput = {
    activity,
    startTime,
    endTime,
    category: category || 'admin',
    shiftMin: shiftMin ?? undefined,
    shiftDirection: shiftDirection ?? undefined,
  }

  const result = applyEventOverride(currentBlocks, input)

  if (result.errors.length > 0) {
    throw createError({ statusCode: 400, message: result.errors.join('; ') })
  }

  // Save to DB (same pattern as reorder.post.ts)
  const db = useDB()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
  const now = new Date().toISOString()

  const existing = db.select().from(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, today))
    .get()

  if (existing) {
    db.update(schema.scheduleOverrides)
      .set({ lateStart: 'manual', blocks: JSON.stringify(result.blocks), createdAt: now })
      .where(eq(schema.scheduleOverrides.date, today))
      .run()
  } else {
    db.insert(schema.scheduleOverrides).values({
      date: today,
      lateStart: 'manual',
      blocks: JSON.stringify(result.blocks),
      createdAt: now,
    }).run()
  }

  refreshBlockAlerts()

  return {
    ok: true,
    date: today,
    blocks: result.blocks,
    changes: result.changes,
    warnings: result.warnings,
  }
})
