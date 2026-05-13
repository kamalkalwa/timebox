import { getDayType, SCHEDULES } from '~/server/utils/schedule-config'
import type { ScheduleBlock } from '~/server/utils/schedule-config'

const TZ = process.env.TZ || 'UTC'

function toMin(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function toTime(min: number): string {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Generate a new schedule for a late start day (the default schedule).
 *
 * Structure when starting late:
 *   Learning (compressed if missed) → Distribution → Work 1 → Lunch (14:00) → Deep work → Break → Wrap work → Walk/stretch → Collaboration block → FIXED evening
 *
 * Evening is FIXED (): dinner 19:30, evening walk 19:45, Personal block 20:00, reading 22:00, wind-down 22:10, sleep 23:00.
 */
export function generateLateSchedule(lateStart: string, date?: Date): ScheduleBlock[] {
  const d = date || new Date()
  const dayType = getDayType(d)
  const originalBlocks = SCHEDULES[dayType]
  const lateMin = toMin(lateStart)

  const BREAK_START = 16 * 60 // 16:00 mid-afternoon break between Deep work and Wrap work
  const BREAK_DUR = 10
  const LUNCH_START = 14 * 60 // 14:00 lunch — fixed
  const LUNCH_DUR = 30
  const WORK_END = 19 * 60 + 30 // 19:30 — afternoon work hard stop, dinner follows

  const sleepBlock = originalBlocks.find(b => b.category === 'sleep')

  // Split into missed vs future
  const missed: ScheduleBlock[] = []
  const future: ScheduleBlock[] = []
  for (const block of originalBlocks) {
    if (block.category === 'sleep') continue
    if (toMin(block.startTime) < lateMin) missed.push(block)
    else future.push(block)
  }

  const allLearning = [
    ...missed.filter(b => b.category === 'learning'),
    ...future.filter(b => b.category === 'learning'),
  ]
  const futureWork = future.filter(b => b.category === 'work')
  const distributionMissed = missed.find(b => b.category === 'outreach')

  // Workout handling
  const missedGym = missed.find(b => b.category === 'workout' && b.durationMin >= 30)
  const futureWorkout = future.find(b => b.category === 'workout')
  let workoutBlock: ScheduleBlock | null = null
  if (futureWorkout) {
    workoutBlock = { ...futureWorkout }
  } else if (missedGym) {
    workoutBlock = {
      startTime: '',
      durationMin: 30,
      activity: 'Home workout',
      details: 'Pushups, squats, core — gym missed',
      category: 'workout',
    }
  }

  const result: ScheduleBlock[] = []
  let cursor = lateMin

  function add(activity: string, durationMin: number, category: string, details?: string, hardStop = WORK_END): boolean {
    if (cursor + durationMin > hardStop) return false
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

  // ── Phase 1: Pre-lunch (until 14:00) ──
  // Fit Learning chunks (compressed if started after 9:00) + Distribution + workout if missed
  if (workoutBlock && !futureWorkout) {
    add(workoutBlock.activity, workoutBlock.durationMin, 'workout', workoutBlock.details, LUNCH_START)
  }

  // Fit Learning chunks — compress aggressively if late
  for (const block of allLearning) {
    const remaining = LUNCH_START - cursor
    if (remaining <= 0) break
    const dur = Math.min(block.durationMin, remaining - 60) // leave 60+ for distribution
    if (dur >= 45) {
      add(block.activity + ' (compressed)', dur, 'learning', block.details, LUNCH_START)
    }
  }

  // Distribution — always fit, compress only if absolutely necessary
  const distributionRemaining = LUNCH_START - cursor
  if (distributionRemaining >= 30) {
    const distDur = Math.min(60, distributionRemaining)
    add('Distribution (compressed)', distDur, 'outreach', distributionMissed?.details || 'Newsletter publish + social + 10 outreach. Compressed if needed.', LUNCH_START)
  }

  // Fill any gap before lunch with Work 1
  const preLunchGap = LUNCH_START - cursor
  if (preLunchGap >= 30) {
    add('Work 1 (compressed)', preLunchGap, 'work', '60 min execution. Move task to lunch if not done.', LUNCH_START)
  } else if (preLunchGap > 0) {
    result.push({
      startTime: toTime(cursor),
      durationMin: preLunchGap,
      activity: 'Buffer',
      details: 'Settle in before lunch.',
      category: 'buffer',
    })
    cursor = LUNCH_START
  } else {
    cursor = LUNCH_START
  }

  // ── Phase 2: Lunch (always 14:00–14:30) ──
  result.push({
    startTime: toTime(LUNCH_START),
    durationMin: LUNCH_DUR,
    activity: 'Lunch',
    details: 'Her time. No phone. No work talk.',
    category: 'family',
  })
  cursor = LUNCH_START + LUNCH_DUR

  // ── Phase 3: Afternoon work (14:30 → 19:30) ──
  // Deep work (90) → Break (10) → Wrap work (80) → Walk/stretch (5) → Collaboration block (115)
  // Fall back proportionally if not enough time
  const afternoonAvailable = WORK_END - cursor

  if (afternoonAvailable >= 300) {
    add('Deep work', 90, 'work', '90 min deep. Hardest task of the day.')
    result.push({
      startTime: toTime(cursor),
      durationMin: BREAK_DUR,
      activity: 'Break',
      details: 'Stand, water, walk 10 min.',
      category: 'buffer',
    })
    cursor += BREAK_DUR
    add('Wrap work', 80, 'work', '80 min. Wrap afternoon deliverables.')
    add('Walk / stretch', 5, 'workout', '5 min walk or body stretching. Reset before US overlap.')
    add('Collaboration block', 115, 'work', '1h55 US collab. Sync, deploys, meetings.')
  } else {
    // Not enough afternoon time — single combined work block
    add('Work (compressed)', afternoonAvailable, 'work', 'Afternoon work compressed. Prioritize ruthlessly.')
  }

  // ── Phase 4: FIXED EVENING () — never moves ──
  result.push(
    { startTime: '19:30', durationMin: 15, activity: 'Dinner', details: 'Light. 15 min. Walk follows.', category: 'meals' },
    { startTime: '19:45', durationMin: 15, activity: 'Evening walk', details: 'Post-dinner post-dinner walk. Movement + digestion + decompression.', category: 'family' },
    { startTime: '20:00', durationMin: 120, activity: 'Personal block', details: 'Side project + content generation. Personal compounding work.', category: 'personal' },
    { startTime: '22:00', durationMin: 10, activity: 'Reading', details: '5–10 pages.', category: 'personal' },
    { startTime: '22:10', durationMin: 50, activity: 'Wind-down', details: 'Bedroom. No work. No phone.', category: 'family' },
  )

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
