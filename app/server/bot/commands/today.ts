import type { Context } from 'grammy'
import { getDayType, DAY_TYPE_LABELS } from '~/server/utils/schedule-config'
import { getTodayEffectiveSchedule } from '~/server/utils/late-schedule'
import { TZ } from '~/config/user-config'

function getEndTime(startTime: string, durationMin: number): string {
  const [h, m] = startTime.split(':').map(Number)
  const totalMin = h * 60 + m + durationMin
  return `${String(Math.floor(totalMin / 60) % 24).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`
}

const CAT_EMOJI: Record<string, string> = {
  learning: '📚', work: '💼', workout: '💪', content: '📝',
  family: '❤️', buffer: '⏸', admin: '⚙️', meals: '🍽', sleep: '😴',
}

export async function todayCommand(ctx: Context) {
  const { blocks, isOverride, lateStart } = await getTodayEffectiveSchedule()
  const dayType = getDayType(new Date())

  // Find current block
  const now = new Date()
  const nowLocal = new Date(now.toLocaleString('en-US', { timeZone: TZ }))
  const currentMin = nowLocal.getHours() * 60 + nowLocal.getMinutes()

  // Get logs for today
  const { useDB, schema } = await import('~/server/database')
  const { eq } = await import('drizzle-orm')
  const db = useDB()
  const today = now.toLocaleDateString('en-CA', { timeZone: TZ })
  const logs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, today))
    .all()

  let msg = `<b>📅 ${DAY_TYPE_LABELS[dayType]}</b>  <code>${today}</code>`
  if (isOverride && lateStart) {
    msg += `\n<code>⏰ Late start ${lateStart} — adjusted schedule</code>`
  } else if (isOverride) {
    msg += `\n<code>📝 Manual reorder — adjusted schedule</code>`
  }
  msg += '\n\n'

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    if (block.category === 'sleep') continue
    const endTime = getEndTime(block.startTime, block.durationMin)
    const emoji = CAT_EMOJI[block.category] || '▫️'

    const [bh, bm] = block.startTime.split(':').map(Number)
    const blockStart = bh * 60 + bm
    const blockEnd = blockStart + block.durationMin
    const isCurrent = currentMin >= blockStart && currentMin < blockEnd

    const log = logs.find(l => l.blockStart === block.startTime)

    let status = ''
    if (log?.status === 'done') status = ' ✅'
    else if (log?.status === 'partial') status = ' 🟡'
    else if (log?.status === 'skipped') status = ' ❌'

    const pointer = isCurrent ? '▶ ' : '  '
    const num = String(i + 1).padStart(2)

    msg += `<code>${pointer}${num}. ${block.startTime}-${endTime}</code> ${emoji} ${block.activity}${status}\n`

    if (block.details) {
      msg += `<code>        </code><i>${block.details}</i>\n`
    }
  }

  const nonSleep = blocks.filter(b => b.category !== 'sleep')
  const done = logs.filter(l => l.status === 'done').length
  msg += `\n<code>Progress: ${done}/${nonSleep.length} blocks done</code>`

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
