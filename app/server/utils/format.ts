import { getDayType, SCHEDULES, DAY_TYPE_LABELS } from '~/server/utils/schedule-config'
import type { ScheduleBlock } from '~/server/utils/schedule-config'

export function getEndTime(startTime: string, durationMin: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const totalMin = h * 60 + m + durationMin
  return `${String(Math.floor(totalMin / 60) % 24).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`
}

export const CAT_EMOJI: Record<string, string> = {
  learning: '📚', work: '💼', workout: '💪', prep: '🎯', outreach: '📤',
  personal: '🛠', family: '❤️', buffer: '⏸', admin: '⚙️', meals: '🍽', sleep: '😴',
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function formatDayCompact(date: Date): string {
  const dayType = getDayType(date)
  const blocks = SCHEDULES[dayType]
  const dateStr = date.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
  const dayName = DAY_NAMES[date.getDay()]

  const catMin: Record<string, number> = {}
  for (const b of blocks) {
    if (b.category !== 'sleep') {
      catMin[b.category] = (catMin[b.category] || 0) + b.durationMin
    }
  }

  let msg = `<b>${dayName} ${dateStr}</b> — ${DAY_TYPE_LABELS[dayType]}\n`

  for (const block of blocks) {
    if (block.category === 'sleep') continue
    const emoji = CAT_EMOJI[block.category] || '▫️'
    const endTime = getEndTime(block.startTime, block.durationMin)
    msg += `<code>${block.startTime}-${endTime}</code> ${emoji} ${block.activity}\n`
  }

  const summary = Object.entries(catMin)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([cat, min]) => {
      const h = Math.floor(min / 60)
      const m = min % 60
      return `${cat}: ${h > 0 ? h + 'h' : ''}${m > 0 ? m + 'm' : ''}`
    })
    .join(' · ')

  msg += `<code>${summary}</code>\n`
  return msg
}

export function formatWeekTimetable(): string[] {
  const now = new Date()
  const dayOfWeek = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

  const messages: string[] = []
  let part1 = `<b>📋 WEEKLY TIMETABLE (Mon–Thu)</b>\n\n`
  let part2 = `<b>📋 WEEKLY TIMETABLE (Fri–Sun)</b>\n\n`

  for (let i = 0; i < 7; i++) {
    const date = new Date(monday)
    date.setDate(monday.getDate() + i)
    const dateStr = date.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
    const prefix = dateStr === todayStr ? '▶ ' : ''
    const dayMsg = prefix + formatDayCompact(date) + '\n'

    if (i < 4) {
      part1 += dayMsg
    } else {
      part2 += dayMsg
    }
  }

  messages.push(part1)
  messages.push(part2)
  return messages
}

export function formatDayFull(date: Date): string {
  const dayType = getDayType(date)
  const blocks = SCHEDULES[dayType]
  const dateStr = date.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

  let msg = `<b>📅 ${DAY_TYPE_LABELS[dayType]}</b>  <code>${dateStr}</code>\n\n`

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    if (block.category === 'sleep') continue
    const endTime = getEndTime(block.startTime, block.durationMin)
    const emoji = CAT_EMOJI[block.category] || '▫️'
    const num = String(i + 1).padStart(2)

    msg += `<code>  ${num}. ${block.startTime}-${endTime}</code> ${emoji} ${block.activity}\n`
    if (block.details) {
      msg += `<code>        </code><i>${block.details}</i>\n`
    }
  }

  return msg
}
