import type { ActivityCategory } from './categories'

export interface ScheduleBlock {
  startTime: string
  durationMin: number
  activity: string
  details?: string
  category: ActivityCategory
}

export type DayType = 'weekday' | 'sunday'

export const DAY_TYPE_LABELS: Record<DayType, string> = {
  weekday: 'The Day',
  sunday: 'Sunday Reset',
}

// ═══════════════════════════════════════════════════════════════════
// WEEKDAY (Mon–Sat, identical)
//
// This is a template. Edit the blocks below to match your day.
// The bot does not care what each block is — it cares that you declared
// what you'd do AND it asks at block end whether you finished.
//
// Category drives behavior:
//   work / learning           → declaration at start + "shipped?" at end
//   personal (60+ min)        → same, tracked as the "build" track
//   family                    → no prompts at all (phone-free time)
//   meals / family            → fixed anchors that /late never moves
// ═══════════════════════════════════════════════════════════════════
const WEEKDAY: ScheduleBlock[] = [
  { startTime: '07:00', durationMin: 30, activity: 'Wake + morning routine', details: 'No phone. Water. Get ready.', category: 'buffer' },
  { startTime: '07:30', durationMin: 60, activity: 'Workout', details: 'Gym / run / yoga. Move the body before the mind.', category: 'workout' },
  { startTime: '08:30', durationMin: 30, activity: 'Breakfast + shower', category: 'meals' },
  { startTime: '09:00', durationMin: 90, activity: 'Learning — Block 1', details: 'Default: new content (study / read / take notes). Phone in another room.', category: 'learning' },
  { startTime: '10:30', durationMin: 90, activity: 'Learning — Block 2', details: 'Default: practice (problems / answer writing / retrieval).', category: 'learning' },
  { startTime: '12:00', durationMin: 60, activity: 'Admin + Communication', details: 'Chat, email, batched admin. Async catch-up.', category: 'admin' },
  { startTime: '13:00', durationMin: 60, activity: 'Lunch + walk', details: 'Eat. Walk. No screens.', category: 'meals' },
  { startTime: '14:00', durationMin: 90, activity: 'Work — Deep block', details: 'Hardest task of the day. Declare deliverable at start.', category: 'work' },
  { startTime: '15:30', durationMin: 10, activity: 'Break', details: 'Stand, water, walk. No phone.', category: 'buffer' },
  { startTime: '15:40', durationMin: 80, activity: 'Work — Wrap block', details: 'Finish afternoon deliverables. Get to clean handoff state.', category: 'work' },
  { startTime: '17:00', durationMin: 120, activity: 'Work — Collaboration block', details: 'Meetings, code reviews, pair programming, syncs.', category: 'work' },
  { startTime: '19:00', durationMin: 60, activity: 'Dinner', category: 'meals' },
  { startTime: '20:00', durationMin: 120, activity: 'Personal project / Build', details: 'Side project, content, or skill-building. Independent compounding work.', category: 'personal' },
  { startTime: '22:00', durationMin: 30, activity: 'Reading', details: 'Book or article. No screens preferred.', category: 'personal' },
  { startTime: '22:30', durationMin: 30, activity: 'Family / Personal', details: 'Wind down. No work. Phone away.', category: 'family' },
  { startTime: '23:00', durationMin: 480, activity: 'Sleep', category: 'sleep' },
]

// ═══════════════════════════════════════════════════════════════════
// SUNDAY (The Reset)
// Lighter day. Review the week, plan the next one, time with family.
// ═══════════════════════════════════════════════════════════════════
const SUNDAY: ScheduleBlock[] = [
  { startTime: '08:00', durationMin: 60, activity: 'Wake + slow start', details: 'Later wake. No alarm.', category: 'buffer' },
  { startTime: '09:00', durationMin: 60, activity: 'Light workout', details: 'Yoga, walk, or stretching. Recovery, not intensity.', category: 'workout' },
  { startTime: '10:00', durationMin: 60, activity: 'Weekly review', details: 'Numbers (hours per track, spend vs caps, workout days), charter rules broken. Pick next week\'s ONE priority per track.', category: 'admin' },
  { startTime: '11:00', durationMin: 120, activity: 'Learning — Deep session', details: 'Longer block. Pick weakest area from review.', category: 'learning' },
  { startTime: '13:00', durationMin: 60, activity: 'Lunch', details: 'Long, relaxed. No screens.', category: 'meals' },
  { startTime: '14:00', durationMin: 120, activity: 'Personal project / Backlog', details: 'Week\'s leftover priorities. Side project deep dive.', category: 'personal' },
  { startTime: '16:00', durationMin: 90, activity: 'Week prep', details: 'Pre-write content for the week. Plan Monday. Clear admin.', category: 'admin' },
  { startTime: '17:30', durationMin: 300, activity: 'Family time', details: 'Phone away. Be present.', category: 'family' },
  { startTime: '22:30', durationMin: 30, activity: 'Wind down', category: 'personal' },
  { startTime: '23:00', durationMin: 480, activity: 'Sleep', category: 'sleep' },
]

export const SCHEDULES: Record<DayType, ScheduleBlock[]> = {
  weekday: WEEKDAY,
  sunday: SUNDAY,
}

export function getDayType(date: Date): DayType {
  const day = date.getDay() // 0=Sun, 1=Mon, ..., 6=Sat
  return day === 0 ? 'sunday' : 'weekday'
}

export function getTodaySchedule(): { dayType: DayType; blocks: ScheduleBlock[] } {
  const now = new Date()
  const dayType = getDayType(now)
  return { dayType, blocks: SCHEDULES[dayType] }
}

export function getCurrentBlock(): { current: ScheduleBlock | null; next: ScheduleBlock | null } {
  const { blocks } = getTodaySchedule()
  const now = new Date()
  const currentMinutes = now.getHours() * 60 + now.getMinutes()

  let current: ScheduleBlock | null = null
  let next: ScheduleBlock | null = null

  for (let i = 0; i < blocks.length; i++) {
    const [h, m] = blocks[i].startTime.split(':').map(Number)
    const blockStart = h * 60 + m
    const blockEnd = blockStart + blocks[i].durationMin

    if (currentMinutes >= blockStart && currentMinutes < blockEnd) {
      current = blocks[i]
      next = blocks[i + 1] || null
      break
    }
  }

  return { current, next }
}
