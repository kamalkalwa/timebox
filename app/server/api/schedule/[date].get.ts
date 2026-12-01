import { getDayType, SCHEDULES } from '~/server/utils/schedule-config'
import { useDB, schema } from '~/server/database'
import { eq } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  const date = getRouterParam(event, 'date')
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw createError({ statusCode: 400, message: 'Invalid date format. Use YYYY-MM-DD.' })
  }

  const dateObj = new Date(date + 'T12:00:00') // local noon: correct weekday in any TZ
  const dayType = getDayType(dateObj)
  const blocks = SCHEDULES[dayType]
  const db = useDB()

  const logs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, date))
    .all()

  const blocksWithStatus = blocks.map(block => {
    const log = logs.find(l => l.blockStart === block.startTime)
    return {
      ...block,
      status: log?.status || 'pending',
      actualMin: log?.actualMin || null,
      notes: log?.notes || null,
    }
  })

  return {
    date,
    dayType,
    blocks: blocksWithStatus,
  }
})
