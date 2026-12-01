import type { Context } from 'grammy'
import { getWeeklyChain, getRollingConsistency, getLifetimeXP, getLevel } from '~/server/utils/gamification'
import { TZ, NUM_LOCALE, CURRENCY, WEEKLY_TARGETS } from '~/config/user-config'

function progressBar(current: number, target: number, width = 10): string {
  const pct = Math.min(current / target, 1)
  const filled = Math.round(pct * width)
  const empty = width - filled
  return '█'.repeat(filled) + '░'.repeat(empty) + ` ${Math.round(pct * 100)}%`
}

export async function weekCommand(ctx: Context) {
  const { useDB, schema } = await import('~/server/database')
  const { gte } = await import('drizzle-orm')
  const db = useDB()

  const now = new Date()
  const dayOfWeek = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))
  const mondayStr = monday.toLocaleDateString('en-CA', { timeZone: TZ })
  const daysIn = Math.min(7, Math.floor((now.getTime() - monday.getTime()) / 86400000) + 1)

  const logs = db.select().from(schema.blockLogs)
    .where(gte(schema.blockLogs.date, mondayStr))
    .all()

  const doneLogs = logs.filter(l => l.status === 'done' || l.status === 'partial')

  // Category totals
  const catMin: Record<string, number> = {}
  for (const log of doneLogs) {
    const min = log.actualMin || log.plannedMin
    catMin[log.category] = (catMin[log.category] || 0) + min
  }

  // Workout sessions
  const workoutDays = new Set(
    doneLogs.filter(l => l.category === 'workout').map(l => l.date)
  ).size

  // Expenses
  const expenses = db.select().from(schema.expenses)
    .where(gte(schema.expenses.date, mondayStr))
    .all()
  const totalExp = expenses.reduce((s, e) => s + e.amount, 0) / 100

  // Gamification data
  const consistency = await getRollingConsistency(14)
  const lifetimeXP = await getLifetimeXP()
  const level = getLevel(lifetimeXP)

  // Chain visualizations
  const chains = await Promise.all([
    getWeeklyChain('learning'),
    getWeeklyChain('workout'),
    getWeeklyChain('work'),
    getWeeklyChain('content'),
  ])

  const targets = [
    { key: 'learning', label: 'Learning', targetH: WEEKLY_TARGETS.learningHours, emoji: '📚' },
    { key: 'work', label: 'Work', targetH: WEEKLY_TARGETS.workHours, emoji: '💼' },
    { key: 'workout', label: 'Gym', targetH: WEEKLY_TARGETS.gymDays, emoji: '💪', isCount: true, count: workoutDays },
    { key: 'content', label: 'Content', targetH: WEEKLY_TARGETS.contentHours, emoji: '📝' },
  ]

  let msg = `<b>📊 WEEKLY SCORECARD</b>\n`
  msg += `<code>Week ${mondayStr} · Day ${daysIn}/7</code>\n\n`

  // Progress bars
  for (const t of targets) {
    if (t.isCount) {
      msg += `${t.emoji} <b>${t.label}</b>  <code>${t.count}/${t.targetH}</code>\n`
      msg += `<code>  ${progressBar(t.count!, t.targetH)}</code>\n`
    } else {
      const hrs = (catMin[t.key] || 0) / 60
      msg += `${t.emoji} <b>${t.label}</b>  <code>${hrs.toFixed(1)}h/${t.targetH}h</code>\n`
      msg += `<code>  ${progressBar(hrs, t.targetH)}</code>\n`
    }
  }

  // Chain visualization
  msg += `\n<b>━━━ Chains ━━━</b>\n`
  msg += `<code>`
  const chainLabels = ['Learn  ', 'Gym    ', 'Work   ', 'Content']
  for (let i = 0; i < chains.length; i++) {
    const dayLine = chains[i].split('\n')[1] // just the ✓/✗ line
    msg += `${chainLabels[i]} ${dayLine}\n`
  }
  msg += `        Mo Tu We Th Fr Sa Su</code>\n`

  // Blocks + money
  const totalDone = doneLogs.length
  const totalSkipped = logs.filter(l => l.status === 'skipped').length

  msg += `\n<code>📦 Blocks: ${totalDone} done · ${totalSkipped} skipped\n`
  msg += `💰 Spent:  ${CURRENCY.symbol}${totalExp.toLocaleString(NUM_LOCALE)}</code>\n`

  // Gamification footer
  msg += `\n<code>🎯 Consistency: ${consistency.score}/${consistency.total} days\n`
  msg += `⚡ XP: ${lifetimeXP} · Lv${level.level} ${level.name}</code>`

  // Pace warnings
  const learningHrs = (catMin['learning'] || 0) / 60
  const learningPace = daysIn > 0 ? (learningHrs / daysIn) * 7 : 0
  if (daysIn >= 3 && learningPace < WEEKLY_TARGETS.learningHours * 0.9) {
    msg += `\n\n⚠️ <i>Learning pace: ${learningPace.toFixed(0)}h/week projected. Below target.</i>`
  }

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
