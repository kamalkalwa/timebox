import type { Context } from 'grammy'
import { getTodaySchedule } from '~/server/utils/schedule-config'
import { calculateXP, getLifetimeXP, maybeGetCelebration, getLevel } from '~/server/utils/gamification'
import { TZ } from '~/config/user-config'

export async function logCommand(ctx: Context) {
  const text = ctx.message?.text || ''
  const parts = text.replace('/log', '').trim().split(/\s+/)

  if (parts.length < 2) {
    await ctx.reply(
      'Usage: /log <block#> <status>\n' +
      'Status: done, partial, skipped\n\n' +
      '<code>/log 3 done</code>\n' +
      '<code>/log 7 partial</code>\n\n' +
      'Use /today to see block numbers.',
      { parse_mode: 'HTML' }
    )
    return
  }

  const blockIndex = parseInt(parts[0]) - 1
  const status = parts[1].toLowerCase()

  if (!['done', 'partial', 'skipped'].includes(status)) {
    await ctx.reply('Status must be: done, partial, or skipped')
    return
  }

  const { blocks } = getTodaySchedule()

  if (blockIndex < 0 || blockIndex >= blocks.length) {
    await ctx.reply(`Invalid block. Use 1-${blocks.length}. See /today.`)
    return
  }

  const block = blocks[blockIndex]
  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })

  const { useDB, schema } = await import('~/server/database')
  const { eq, and } = await import('drizzle-orm')
  const db = useDB()

  const existing = db.select().from(schema.blockLogs)
    .where(and(
      eq(schema.blockLogs.date, today),
      eq(schema.blockLogs.blockStart, block.startTime),
    ))
    .get()

  if (existing) {
    db.update(schema.blockLogs)
      .set({ status, loggedVia: 'telegram' })
      .where(eq(schema.blockLogs.id, existing.id))
      .run()
  } else {
    db.insert(schema.blockLogs).values({
      date: today,
      blockStart: block.startTime,
      activity: block.activity,
      category: block.category,
      status,
      plannedMin: block.durationMin,
      loggedVia: 'telegram',
    }).run()
  }

  // Count today's progress
  const todayLogs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, today))
    .all()
  const doneCount = todayLogs.filter(l => l.status === 'done').length

  // XP
  const xpEarned = calculateXP(block.category, status)
  const lifetimeXP = await getLifetimeXP()
  const level = getLevel(lifetimeXP)

  const emoji = status === 'done' ? '✅' : status === 'partial' ? '🟡' : '❌'

  let msg = `${emoji} <b>${block.activity}</b> — ${status}\n`
  msg += `<code>${block.startTime} · ${block.durationMin}m · +${xpEarned} XP</code>\n`
  msg += `<code>${doneCount}/${blocks.length} blocks today</code>`

  // Variable celebration (1 in 5 chance for done blocks)
  if (status === 'done') {
    const celebration = maybeGetCelebration(lifetimeXP)
    if (celebration) {
      msg += `\n\n<i>${celebration}</i>`
    }
  }

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
