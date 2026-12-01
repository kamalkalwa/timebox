import { getTodaySchedule } from '~/server/utils/schedule-config'
import { useDB, schema } from '~/server/database'
import { eq } from 'drizzle-orm'
import { TZ } from '~/config/user-config'

export default defineEventHandler(async () => {
  const db = useDB()
  const now = new Date()
  const today = now.toLocaleDateString('en-CA', { timeZone: TZ })
  const nowLocal = new Date(now.toLocaleString('en-US', { timeZone: TZ }))
  const currentMin = nowLocal.getHours() * 60 + nowLocal.getMinutes()

  // Check for manual reorder override
  const override = db.select().from(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, today))
    .get()

  let blocks: any[]
  let dayType: string
  let isOverride = false

  if (override && override.lateStart === 'manual') {
    // Manual drag-and-drop reorder — use saved blocks
    const saved = JSON.parse(override.blocks)
    const original = getTodaySchedule()
    dayType = original.dayType
    // Merge details from original schedule if missing in saved override
    blocks = saved.map((b: any) => {
      if (!b.details) {
        const orig = original.blocks.find((o: any) => o.activity === b.activity)
        if (orig) b.details = orig.details
      }
      return b
    })
    isOverride = true
  } else {
    // Default or late-start: show full original schedule (skipped blocks visible)
    const schedule = getTodaySchedule()
    blocks = schedule.blocks
    dayType = schedule.dayType
  }

  // Merge with block logs
  const logs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, today))
    .all()

  let current: any = null
  let next: any = null

  const blocksWithStatus = blocks.map((block: any, i: number) => {
    const log = logs.find((l: any) => l.blockStart === block.startTime)
    const [h, m] = block.startTime.split(':').map(Number)
    const blockStart = h * 60 + m
    const isCurrent = currentMin >= blockStart && currentMin < blockStart + block.durationMin

    if (isCurrent) {
      current = block
      next = blocks[i + 1] || null
    }

    return {
      ...block,
      status: log?.status || 'pending',
      actualMin: log?.actualMin || null,
      notes: log?.notes || null,
      isCurrent,
    }
  })

  return {
    date: today,
    dayType,
    blocks: blocksWithStatus,
    current,
    next,
    isOverride,
  }
})
