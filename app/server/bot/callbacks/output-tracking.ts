import type { Context } from 'grammy'
import { useDB, schema } from '~/server/database'
import { eq, and } from 'drizzle-orm'
import { parsePlanReply, stripLeadingSymbols, escapeHtml } from '~/server/utils/output-tracking'
import { TZ } from '~/config/user-config'

function todayDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ })
}

async function upsertBlockField(
  activity: string,
  field: 'declaration' | 'output',
  value: string,
): Promise<string | null> {
  const { getTodayEffectiveSchedule } = await import('~/server/utils/late-schedule')
  const { blocks } = await getTodayEffectiveSchedule()
  const block = blocks.find(b => b.activity === activity)
  if (!block) return null

  const db = useDB()
  const date = todayDate()
  const existing = db.select().from(schema.blockLogs)
    .where(and(
      eq(schema.blockLogs.date, date),
      eq(schema.blockLogs.blockStart, block.startTime),
    )).get()

  if (existing) {
    db.update(schema.blockLogs)
      .set({ [field]: value, loggedVia: 'telegram' })
      .where(eq(schema.blockLogs.id, existing.id))
      .run()
  } else {
    db.insert(schema.blockLogs).values({
      date,
      blockStart: block.startTime,
      activity: block.activity,
      category: block.category,
      status: 'pending',
      plannedMin: block.durationMin,
      [field]: value,
      loggedVia: 'telegram',
    }).run()
  }
  return block.activity
}

function savePlan(forDate: string, text: string): number {
  const db = useDB()
  const entries = parsePlanReply(text)
  for (const e of entries) {
    db.insert(schema.dayPlans)
      .values({ date: forDate, track: e.track, priority: e.priority })
      .onConflictDoUpdate({
        target: [schema.dayPlans.date, schema.dayPlans.track],
        set: { priority: e.priority },
      })
      .run()
  }
  return entries.length
}

/**
 * Route a text reply based on the message it replies to. Markers:
 *   "DECLARE — <activity>"          -> save declaration for that block
 *   "PLAN — <YYYY-MM-DD>"           -> save per-track priorities for that date
 *   "<activity> — shipped?/done?"   -> save output (the done facts) for that block
 * Returns true if the reply was consumed.
 */
export async function handleTrackedReply(ctx: Context): Promise<boolean> {
  const text = ctx.message?.text
  const repliedTo = ctx.message?.reply_to_message?.text
  if (!text || text.startsWith('/') || !repliedTo) return false

  const firstLine = stripLeadingSymbols(repliedTo.split('\n')[0] ?? '')

  const declareMatch = firstLine.match(/^DECLARE — (.+)$/)
  if (declareMatch) {
    const activity = await upsertBlockField(declareMatch[1]!.trim(), 'declaration', text.trim())
    if (!activity) {
      await ctx.reply('⚠️ Could not match that declaration to a block in today\'s schedule.')
      return true
    }
    await ctx.reply(`🎯 Declared for <b>${escapeHtml(activity)}</b>. Ship it.`, { parse_mode: 'HTML' })
    return true
  }

  const planMatch = firstLine.match(/^PLAN — (\d{4}-\d{2}-\d{2})/)
  if (planMatch) {
    const n = savePlan(planMatch[1]!, text)
    await ctx.reply(`🗓 Plan saved for <b>${planMatch[1]}</b> — ${n} track${n === 1 ? '' : 's'}.`, { parse_mode: 'HTML' })
    return true
  }

  const endMatch = firstLine.match(/^(.+) — (?:shipped|done)\?$/)
  if (endMatch) {
    const activity = await upsertBlockField(endMatch[1]!.trim(), 'output', text.trim())
    if (!activity) return false
    await ctx.reply(`📦 Output logged for <b>${escapeHtml(activity)}</b>.`, { parse_mode: 'HTML' })
    return true
  }

  return false
}
