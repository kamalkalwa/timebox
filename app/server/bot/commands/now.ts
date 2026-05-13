import type { Context } from 'grammy'
import { getTodayEffectiveSchedule } from '~/server/utils/late-schedule'
import type { ScheduleBlock } from '~/server/utils/schedule-config'

function getEndTime(startTime: string, durationMin: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const totalMin = h * 60 + m + durationMin
  return `${String(Math.floor(totalMin / 60) % 24).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`
}

function timeRemaining(startTime: string, durationMin: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const blockEnd = h * 60 + m + durationMin
  const now = new Date()
  const nowIST = new Date(now.toLocaleString('en-US', { timeZone: process.env.TZ || 'UTC' }))
  const currentMin = nowIST.getHours() * 60 + nowIST.getMinutes()
  const remaining = blockEnd - currentMin
  if (remaining <= 0) return '0m'
  const rh = Math.floor(remaining / 60)
  const rm = remaining % 60
  return rh > 0 ? `${rh}h ${rm}m` : `${rm}m`
}

function miniProgress(startTime: string, durationMin: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const blockStart = h * 60 + m
  const now = new Date()
  const nowIST = new Date(now.toLocaleString('en-US', { timeZone: process.env.TZ || 'UTC' }))
  const currentMin = nowIST.getHours() * 60 + nowIST.getMinutes()
  const elapsed = currentMin - blockStart
  const pct = Math.min(Math.max(elapsed / durationMin, 0), 1)
  const width = 12
  const filled = Math.round(pct * width)
  return '▓'.repeat(filled) + '░'.repeat(width - filled)
}

function findCurrentAndNext(blocks: ScheduleBlock[]): { current: ScheduleBlock | null; next: ScheduleBlock | null } {
  const now = new Date()
  const nowIST = new Date(now.toLocaleString('en-US', { timeZone: process.env.TZ || 'UTC' }))
  const currentMin = nowIST.getHours() * 60 + nowIST.getMinutes()

  for (let i = 0; i < blocks.length; i++) {
    const [h, m] = blocks[i].startTime.split(':').map(Number)
    const blockStart = h * 60 + m
    const blockEnd = blockStart + blocks[i].durationMin

    if (currentMin >= blockStart && currentMin < blockEnd) {
      return { current: blocks[i], next: blocks[i + 1] || null }
    }
  }

  return { current: null, next: null }
}

export async function nowCommand(ctx: Context) {
  const { blocks } = await getTodayEffectiveSchedule()
  const { current, next } = findCurrentAndNext(blocks)

  let msg = ''

  if (current) {
    const endTime = getEndTime(current.startTime, current.durationMin)
    const remaining = timeRemaining(current.startTime, current.durationMin)
    const progress = miniProgress(current.startTime, current.durationMin)

    msg += `<b>▶ ${current.activity}</b>\n`
    msg += `<code>  ${current.startTime} → ${endTime}  (${remaining} left)</code>\n`
    msg += `<code>  ${progress}</code>\n`
    if (current.details) {
      msg += `  <i>${current.details}</i>\n`
    }
  } else {
    msg += '<b>No active block.</b>\n'
  }

  if (next) {
    const nextEnd = getEndTime(next.startTime, next.durationMin)
    msg += `\n<code>⏭ ${next.startTime}-${nextEnd}</code> <b>${next.activity}</b>`
    if (next.details) {
      msg += `\n  <i>${next.details}</i>`
    }
  }

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
