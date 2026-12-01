import type { Context } from 'grammy'
import { getTodaySchedule } from '~/server/utils/schedule-config'
import { DAY_TYPE_LABELS } from '~/server/utils/schedule-config'
import { getRollingConsistency, getTodayXP, getLifetimeXP, getLevel } from '~/server/utils/gamification'
import { TZ, NUM_LOCALE, CURRENCY } from '~/config/user-config'

function progressBar(done: number, total: number, width = 12): string {
  if (total === 0) return '░'.repeat(width) + ' 0%'
  const pct = Math.min(done / total, 1)
  const filled = Math.round(pct * width)
  const empty = width - filled
  return '█'.repeat(filled) + '░'.repeat(empty) + ` ${Math.round(pct * 100)}%`
}

export async function statsCommand(ctx: Context) {
  const { useDB, schema } = await import('~/server/database')
  const { eq } = await import('drizzle-orm')
  const db = useDB()

  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
  const { dayType, blocks } = getTodaySchedule()

  const logs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, today))
    .all()

  const done = logs.filter(l => l.status === 'done').length
  const partial = logs.filter(l => l.status === 'partial').length
  const skipped = logs.filter(l => l.status === 'skipped').length
  const pending = blocks.length - done - partial - skipped
  const total = blocks.length

  // Category breakdown
  const catMin: Record<string, number> = {}
  for (const log of logs.filter(l => l.status === 'done' || l.status === 'partial')) {
    const min = log.actualMin || log.plannedMin
    catMin[log.category] = (catMin[log.category] || 0) + min
  }

  // Expenses
  const expenses = db.select().from(schema.expenses)
    .where(eq(schema.expenses.date, today))
    .all()
  const totalExp = expenses.reduce((s, e) => s + e.amount, 0) / 100

  // Gamification
  const consistency = await getRollingConsistency(14)
  const todayXP = await getTodayXP()
  const lifetimeXP = await getLifetimeXP()
  const level = getLevel(lifetimeXP)

  let msg = `<b>📊 ${DAY_TYPE_LABELS[dayType]}</b>  <code>${today}</code>\n\n`

  // Progress
  msg += `<code>${progressBar(done, total)}</code>\n`
  msg += `<code>✅ ${done}  🟡 ${partial}  ❌ ${skipped}  ⏳ ${pending}  / ${total}</code>\n\n`

  // Time table
  if (Object.keys(catMin).length > 0) {
    msg += `<b>━━━ Time ━━━</b>\n<code>`
    const sorted = Object.entries(catMin).sort((a, b) => b[1] - a[1])
    for (const [cat, min] of sorted) {
      const hrs = Math.floor(min / 60)
      const mins = min % 60
      const timeStr = hrs > 0 ? `${hrs}h ${String(mins).padStart(2)}m` : `   ${String(mins).padStart(2)}m`
      msg += `  ${cat.padEnd(8)} ${timeStr}\n`
    }
    msg += `</code>\n`
  }

  // Money
  msg += `<b>━━━ Money ━━━</b>\n`
  msg += `<code>  💰 ${CURRENCY.symbol}${totalExp.toLocaleString(NUM_LOCALE)}`
  if (expenses.length > 0) {
    msg += ` (${expenses.length} items)`
  }
  msg += `</code>\n`

  // Gamification
  msg += `\n<code>⚡ +${todayXP} XP today · ${lifetimeXP} total\n`
  msg += `🎯 ${consistency.score}/${consistency.total} day consistency\n`
  msg += `🏷 Lv${level.level} ${level.name}</code>`

  if (level.nextAt > lifetimeXP) {
    msg += `\n<code>   ${level.nextAt - lifetimeXP} XP to next level</code>`
  }

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
