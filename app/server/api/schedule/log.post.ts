import { useDB, schema } from '~/server/database'
import { eq, and } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { date, blockStart, status, actualMin, notes, loggedVia, activity, category, plannedMin } = body

  if (!date || !blockStart || !status) {
    throw createError({ statusCode: 400, message: 'date, blockStart, and status are required' })
  }

  if (!['done', 'partial', 'skipped', 'pending'].includes(status)) {
    throw createError({ statusCode: 400, message: 'status must be done, partial, skipped, or pending' })
  }

  const db = useDB()

  // Check if log already exists
  const existing = db.select().from(schema.blockLogs)
    .where(and(
      eq(schema.blockLogs.date, date),
      eq(schema.blockLogs.blockStart, blockStart),
    ))
    .get()

  if (existing) {
    db.update(schema.blockLogs)
      .set({ status, actualMin: actualMin || null, notes: notes || null, loggedVia: loggedVia || 'web' })
      .where(eq(schema.blockLogs.id, existing.id))
      .run()
  } else {
    // Need to find the planned block to get activity, category, plannedMin
    // Check override first (manual reorder may have shifted times)
    const override = db.select().from(schema.scheduleOverrides)
      .where(eq(schema.scheduleOverrides.date, date))
      .get()

    let block: any = null
    if (override?.blocks) {
      const overrideBlocks = JSON.parse(override.blocks)
      block = overrideBlocks.find((b: any) => b.startTime === blockStart)
      // Fallback: match by activity name (handles shifted block times from event overrides)
      if (!block && activity) {
        block = overrideBlocks.find((b: any) => b.activity.toLowerCase() === activity.toLowerCase())
      }
    }

    if (!block) {
      const { getDayType, SCHEDULES } = await import('~/server/utils/schedule-config')
      const dateObj = new Date(date + 'T12:00:00') // local noon: correct weekday in any TZ
      const dayType = getDayType(dateObj)
      block = SCHEDULES[dayType].find((b: any) => b.startTime === blockStart)
      // Fallback: match by activity name
      if (!block && activity) {
        block = SCHEDULES[dayType].find((b: any) => b.activity.toLowerCase() === activity.toLowerCase())
      }
    }

    if (!block && status === 'pending') {
      // Nothing to undo — no log exists and no block found
      return { ok: true }
    }

    // Use block info from DB/schedule, or fall back to request body
    const blockActivity = block?.activity || activity || 'Unknown'
    const blockCategory = block?.category || category || 'buffer'
    const blockPlannedMin = block?.durationMin || plannedMin || 0

    db.insert(schema.blockLogs).values({
      date,
      blockStart,
      activity: blockActivity,
      category: blockCategory,
      status,
      plannedMin: blockPlannedMin,
      actualMin: actualMin || null,
      notes: notes || null,
      loggedVia: loggedVia || 'web',
    }).run()
  }

  return { ok: true }
})
