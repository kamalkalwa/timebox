import type { Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { getTodayEffectiveSchedule } from '~/server/utils/late-schedule'
import { applyEventOverride } from '~/server/utils/event-override'
import type { EventOverrideInput, EventOverrideResult } from '~/server/utils/event-override'
import type { ScheduleBlock } from '~/server/utils/schedule-config'
import { CAT_EMOJI, getEndTime } from '~/server/utils/format'
import { refreshBlockAlerts } from '~/server/bot/notifications/scheduler'
import { TZ } from '~/config/user-config'

// Pending overrides awaiting confirmation, keyed by user ID
const pendingOverrides = new Map<number, {
  blocks: ScheduleBlock[]
  result: EventOverrideResult
  event: EventOverrideInput
}>()

const CATEGORY_ALIASES: Record<string, string> = {
  interview: 'work',
  meeting: 'work',
  call: 'work',
  doctor: 'admin',
  dentist: 'admin',
  appointment: 'admin',
  errand: 'admin',
  gym: 'workout',
  exercise: 'workout',
  study: 'learning',
  class: 'learning',
  lunch: 'meals',
  dinner: 'meals',
  break: 'buffer',
  rest: 'buffer',
  nap: 'buffer',
  family: 'family',
}

function guessCategory(activity: string): string {
  const lower = activity.toLowerCase()
  for (const [keyword, cat] of Object.entries(CATEGORY_ALIASES)) {
    if (lower.includes(keyword)) return cat
  }
  return 'admin'
}

export async function overrideCommand(ctx: Context) {
  const text = ctx.message?.text || ''
  const args = text.replace(/^\/override\s*/i, '').trim()

  if (!args) {
    await ctx.reply(
      `<b>Usage:</b>\n`
      + `<code>/override &lt;activity&gt; &lt;HH:MM&gt;-&lt;HH:MM&gt;</code>\n`
      + `<code>/override &lt;activity&gt; &lt;HH:MM&gt;-&lt;HH:MM&gt; shift &lt;N&gt;m</code>\n\n`
      + `<b>Examples:</b>\n`
      + `<code>/override interview 16:00-16:45</code>\n`
      + `<code>/override dentist 14:00-15:30 shift 30m</code>\n`
      + `<code>/override doctor visit 10:00-11:00</code>`,
      { parse_mode: 'HTML' },
    )
    return
  }

  // Parse: <activity> <HH:MM>-<HH:MM> [shift <N>m [earlier|later]]
  const timeMatch = args.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/)
  if (!timeMatch) {
    await ctx.reply('Could not parse time range. Use format: <code>HH:MM-HH:MM</code>', { parse_mode: 'HTML' })
    return
  }

  const startTime = timeMatch[1]!.padStart(5, '0')
  const endTime = timeMatch[2]!.padStart(5, '0')
  const activity = args.substring(0, timeMatch.index!).trim() || 'Event'

  // Parse optional shift
  const shiftMatch = args.match(/shift\s+(\d+)\s*m(?:in)?(?:\s+(earlier|later))?/i)
  const shiftMin = shiftMatch ? parseInt(shiftMatch[1]!) : undefined
  const shiftDirection = shiftMatch?.at(2) as 'earlier' | 'later' | undefined

  const category = guessCategory(activity)

  // Get current effective schedule
  const { blocks: currentBlocks } = await getTodayEffectiveSchedule()

  const input: EventOverrideInput = {
    activity,
    startTime,
    endTime,
    category: category as any,
    shiftMin,
    shiftDirection,
  }

  const result = applyEventOverride(currentBlocks, input)

  if (result.errors.length > 0) {
    await ctx.reply(`<b>Cannot apply override:</b>\n${result.errors.map(e => `- ${e}`).join('\n')}`, { parse_mode: 'HTML' })
    return
  }

  // Store pending override
  const userId = ctx.from?.id
  if (!userId) return
  pendingOverrides.set(userId, { blocks: result.blocks, result, event: input })

  // Build preview message
  const emoji = CAT_EMOJI[category] || '▫️'
  let msg = `<b>OVERRIDE PREVIEW</b>\n\n`
  msg += `${emoji} <b>${activity}</b>  <code>${startTime}-${endTime}</code>  (${toMin(endTime) - toMin(startTime)}m)\n\n`

  if (result.changes.length > 0) {
    msg += `<b>Changes:</b>\n`
    for (const change of result.changes) {
      switch (change.type) {
        case 'inserted':
          msg += `  + ${change.activity}  <code>${change.after}</code>\n`
          break
        case 'truncated':
          msg += `  ~ ${change.activity}  <code>${change.before}</code> -> <code>${change.after}</code>\n`
          break
        case 'shifted':
          msg += `  > ${change.activity}  <code>${change.before}</code> -> <code>${change.after}</code>\n`
          break
        case 'removed':
          msg += `  - ${change.activity}  <code>${change.before}</code>\n`
          break
        case 'split':
          msg += `  | ${change.activity} remainder  <code>${change.after}</code>\n`
          break
      }
    }
    msg += '\n'
  }

  if (result.warnings.length > 0) {
    msg += result.warnings.map(w => `<i>${w}</i>`).join('\n') + '\n\n'
  }

  // Show resulting schedule (non-sleep blocks)
  msg += `<b>Result:</b>\n`
  const nonSleep = result.blocks.filter(b => b.category !== 'sleep')
  for (const block of nonSleep) {
    const end = getEndTime(block.startTime, block.durationMin)
    const blockEmoji = CAT_EMOJI[block.category] || '▫️'
    const isNew = block.activity === activity && block.startTime === startTime
    const marker = isNew ? '>' : ' '
    msg += `<code>${marker} ${block.startTime}-${end}</code> ${blockEmoji} ${block.activity}\n`
  }

  const keyboard = new InlineKeyboard()
    .text('Confirm', 'override_confirm')
    .text('Cancel', 'override_cancel')

  await ctx.reply(msg, { parse_mode: 'HTML', reply_markup: keyboard })
}

export async function overrideCallbackHandler(ctx: Context) {
  const data = ctx.callbackQuery?.data
  const userId = ctx.from?.id
  if (!userId || !data) return

  await ctx.answerCallbackQuery()

  const pending = pendingOverrides.get(userId)
  if (!pending) {
    await ctx.editMessageText('Override expired. Run /override again.')
    return
  }

  if (data === 'override_cancel') {
    pendingOverrides.delete(userId)
    await ctx.editMessageText('Override cancelled.')
    return
  }

  if (data === 'override_confirm') {
    // Save to DB
    const { useDB, schema } = await import('~/server/database')
    const { eq } = await import('drizzle-orm')
    const db = useDB()

    const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
    const now = new Date().toISOString()

    const existing = db.select().from(schema.scheduleOverrides)
      .where(eq(schema.scheduleOverrides.date, today))
      .get()

    const overrideData = {
      date: today,
      lateStart: 'manual' as const,
      blocks: JSON.stringify(pending.blocks),
      createdAt: now,
    }

    if (existing) {
      db.update(schema.scheduleOverrides).set(overrideData)
        .where(eq(schema.scheduleOverrides.id, existing.id)).run()
    } else {
      db.insert(schema.scheduleOverrides).values(overrideData).run()
    }

    refreshBlockAlerts()
    pendingOverrides.delete(userId)

    const emoji = CAT_EMOJI[pending.event.category] || '▫️'
    await ctx.editMessageText(
      `${emoji} <b>${pending.event.activity}</b> added to today's schedule.\n`
      + `<code>${pending.event.startTime}-${pending.event.endTime}</code>\n\n`
      + `Use /today to see the updated schedule.`,
      { parse_mode: 'HTML' },
    )
  }
}

function toMin(time: string): number {
  const parts = time.split(':').map(Number)
  return parts[0]! * 60 + parts[1]!
}
