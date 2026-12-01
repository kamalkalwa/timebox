import { getDayType, SCHEDULES } from '~/server/utils/schedule-config'
import type { ScheduleBlock } from '~/server/utils/schedule-config'
import { TZ } from '~/config/user-config'

function toMin(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function toTime(min: number): string {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// Windows used to find the two anchors in the template (minutes of day)
const MIDDAY_FROM = 11 * 60
const MIDDAY_TO = 15 * 60
const EVENING_FROM = 17 * 60

/**
 * Generate a new schedule for a late start day.
 *
 * Anchors are read from the template (schedule-config.ts), so editing the
 * template is all it takes — nothing here is tied to specific clock times:
 *   - midday break: the first meals/family block starting between 11:00 and 15:00
 *   - evening:      everything from the first meals/family block starting at or
 *                   after 17:00 (usually dinner) through sleep
 *
 * Structure when starting late:
 *   Workout (home version if missed) → Learning (compressed if missed) → Catch-up work
 *   → midday break (fixed) → afternoon blocks as in the template → FIXED evening
 *
 * A late start after the midday break keeps the remaining template blocks,
 * trimming the one in progress.
 */
export function generateLateSchedule(lateStart: string, date?: Date): ScheduleBlock[] {
  const d = date || new Date()
  const dayType = getDayType(d)
  const originalBlocks = SCHEDULES[dayType]
  const lateMin = toMin(lateStart)

  const isAnchor = (b: ScheduleBlock) => b.category === 'meals' || b.category === 'family'
  const sleepBlock = originalBlocks.find(b => b.category === 'sleep')
  const dayBlocks = originalBlocks.filter(b => b.category !== 'sleep')
  const dayEnd = sleepBlock ? toMin(sleepBlock.startTime) : 24 * 60

  const evening = dayBlocks.find(b => isAnchor(b) && toMin(b.startTime) >= EVENING_FROM)
  const WORK_END = evening ? toMin(evening.startTime) : dayEnd // afternoon hard stop
  const midday = dayBlocks.find(b =>
    isAnchor(b) && toMin(b.startTime) >= MIDDAY_FROM && toMin(b.startTime) < Math.min(MIDDAY_TO, WORK_END))
  const MIDDAY_START = midday ? toMin(midday.startTime) : WORK_END

  const result: ScheduleBlock[] = []
  let cursor = lateMin

  function add(activity: string, durationMin: number, category: string, details?: string, hardStop = WORK_END): boolean {
    if (durationMin <= 0 || cursor + durationMin > hardStop) return false
    result.push({
      startTime: toTime(cursor),
      durationMin,
      activity,
      details,
      category,
    } as ScheduleBlock)
    cursor += durationMin
    return true
  }

  // ── Phase 1: Morning (late start → midday break) ──
  // Workout first (a short home version if the planned one was missed), then
  // learning blocks compressed into what is left, then catch-up work.
  if (cursor < MIDDAY_START) {
    const workout = dayBlocks.find(b =>
      b.category === 'workout' && b.durationMin >= 30 && toMin(b.startTime) < MIDDAY_START)
    if (workout) {
      const missed = toMin(workout.startTime) < lateMin
      if (missed) {
        add('Home workout', 30, 'workout', 'Bodyweight circuit — the planned workout was missed.', MIDDAY_START)
      } else {
        add(workout.activity, workout.durationMin, 'workout', workout.details, MIDDAY_START)
      }
    }

    // Learning blocks — compress aggressively if late
    const learning = dayBlocks.filter(b => b.category === 'learning' && toMin(b.startTime) < MIDDAY_START)
    for (const block of learning) {
      const remaining = MIDDAY_START - cursor
      if (remaining <= 0) break
      const dur = Math.min(block.durationMin, remaining - 60) // leave 60+ for catch-up work
      if (dur >= 45) {
        const label = dur < block.durationMin ? `${block.activity} (compressed)` : block.activity
        add(label, dur, 'learning', block.details, MIDDAY_START)
      }
    }

    // Fill any gap before the midday break with work
    const gap = MIDDAY_START - cursor
    if (gap >= 30) {
      add('Catch-up work', gap, 'work', 'Whatever the morning missed most. Move the rest to the afternoon.', MIDDAY_START)
    } else if (gap > 0) {
      result.push({
        startTime: toTime(cursor),
        durationMin: gap,
        activity: 'Buffer',
        details: 'Settle in before the break.',
        category: 'buffer',
      })
    }
    cursor = MIDDAY_START
  }

  // ── Phase 2–4: midday break, afternoon and evening come straight from the
  // template. Blocks already over are dropped; the one in progress is trimmed. ──
  for (const block of dayBlocks) {
    const start = toMin(block.startTime)
    if (start < MIDDAY_START) continue
    const end = start + block.durationMin
    if (end <= lateMin) continue
    const from = Math.max(start, lateMin)
    result.push({ ...block, startTime: toTime(from), durationMin: end - from })
  }

  if (sleepBlock) {
    result.push({ ...sleepBlock })
  }

  return result
}

/**
 * Get today's effective schedule — override if exists, otherwise default.
 */
export async function getTodayEffectiveSchedule(): Promise<{
  blocks: ScheduleBlock[]
  isOverride: boolean
  lateStart?: string
}> {
  const { useDB, schema } = await import('~/server/database')
  const { eq } = await import('drizzle-orm')
  const db = useDB()

  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
  const override = db.select().from(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, today))
    .get()

  if (override) {
    // Manual reorders store blocks directly; late starts regenerate from current code
    if (override.lateStart === 'manual') {
      return {
        blocks: JSON.parse(override.blocks) as ScheduleBlock[],
        isOverride: true,
      }
    }
    // Validate lateStart is a valid HH:MM time before using it
    if (/^\d{1,2}:\d{2}$/.test(override.lateStart)) {
      const todayDate = new Date(today + 'T00:00:00')
      return {
        blocks: generateLateSchedule(override.lateStart, todayDate),
        isOverride: true,
        lateStart: override.lateStart,
      }
    }
    // Invalid lateStart — fall through to default schedule
  }

  const { getTodaySchedule } = await import('~/server/utils/schedule-config')
  const { blocks } = getTodaySchedule()
  return { blocks, isOverride: false }
}
