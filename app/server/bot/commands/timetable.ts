import type { Context } from 'grammy'
import { getDayType, SCHEDULES, DAY_TYPE_LABELS } from '~/server/utils/schedule-config'
import type { ScheduleBlock } from '~/server/utils/schedule-config'

function getEndTime(startTime: string, durationMin: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const totalMin = h * 60 + m + durationMin
  return `${String(Math.floor(totalMin / 60) % 24).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`
}

const CAT_EMOJI: Record<string, string> = {
  learning: '📚', work: '💼', workout: '💪', prep: '🎯', outreach: '📤',
  family: '❤️', buffer: '⏸', admin: '⚙️', meals: '🍽', sleep: '😴',
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function formatDaySchedule(date: Date, blocks: ScheduleBlock[], dayType: string): string {
  const dateStr = date.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
  const dayName = DAY_NAMES[date.getDay()]

  // Group by category for summary
  const catMin: Record<string, number> = {}
  for (const b of blocks) {
    if (b.category !== 'sleep') {
      catMin[b.category] = (catMin[b.category] || 0) + b.durationMin
    }
  }

  let msg = `<b>${dayName} ${dateStr}</b> — ${DAY_TYPE_LABELS[dayType as keyof typeof DAY_TYPE_LABELS]}\n`

  // Compact block list (skip sleep, merge details)
  for (const block of blocks) {
    if (block.category === 'sleep') continue
    const emoji = CAT_EMOJI[block.category] || '▫️'
    const endTime = getEndTime(block.startTime, block.durationMin)
    msg += `<code>${block.startTime}-${endTime}</code> ${emoji} ${block.activity}\n`
  }

  // Category totals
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

export async function timetableCommand(ctx: Context) {
  const now = new Date()
  const dayOfWeek = now.getDay()

  // Find this Monday
  const monday = new Date(now)
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))

  let msg = `<b>📋 WEEKLY TIMETABLE</b>\n\n`

  // Telegram has a 4096 char limit, so we'll send each day compactly
  for (let i = 0; i < 7; i++) {
    const date = new Date(monday)
    date.setDate(monday.getDate() + i)
    const dayType = getDayType(date)
    const blocks = SCHEDULES[dayType]

    const isToday = date.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' }) ===
      now.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

    if (isToday) {
      msg += `▶ `
    }

    msg += formatDaySchedule(date, blocks, dayType)
    msg += '\n'
  }

  // If message is too long, split into two
  if (msg.length > 4000) {
    // Send Mon-Thu first, then Fri-Sun
    let part1 = `<b>📋 WEEKLY TIMETABLE (Mon-Thu)</b>\n\n`
    let part2 = `<b>📋 WEEKLY TIMETABLE (Fri-Sun)</b>\n\n`

    for (let i = 0; i < 7; i++) {
      const date = new Date(monday)
      date.setDate(monday.getDate() + i)
      const dayType = getDayType(date)
      const blocks = SCHEDULES[dayType]

      const isToday = date.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' }) ===
        now.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

      const prefix = isToday ? '▶ ' : ''
      const dayMsg = prefix + formatDaySchedule(date, blocks, dayType) + '\n'

      if (i < 4) {
        part1 += dayMsg
      } else {
        part2 += dayMsg
      }
    }

    await ctx.reply(part1, { parse_mode: 'HTML' })
    await ctx.reply(part2, { parse_mode: 'HTML' })
  } else {
    await ctx.reply(msg, { parse_mode: 'HTML' })
  }
}
