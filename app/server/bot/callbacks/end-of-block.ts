import type { Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { useDB, schema } from '~/server/database'
import { eq, and } from 'drizzle-orm'
import type { ScheduleBlock } from '~/server/utils/schedule-config'
import { getEndTime, CAT_EMOJI } from '~/server/utils/format'
import { isDeclarationBlock, escapeHtml } from '~/server/utils/output-tracking'
import { TZ } from '~/config/user-config'

const NOTE_TIMEOUT_MS = 5 * 60 * 1000

const noteWaitMap = new Map<string, { blockStart: string; activity: string; expiresAt: number }>()

function todayDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ })
}

function statusKeyboard(time: string): InlineKeyboard {
  return new InlineKeyboard()
    .text('✅ Done', `eobp|${time}|done`)
    .text('🟡 Partial', `eobp|${time}|partial`)
    .text('❌ Skip', `eobp|${time}|skip`)
}

function postActionKeyboard(time: string): InlineKeyboard {
  return new InlineKeyboard()
    .text('📝 Note', `eobp|${time}|note`)
    .text('↩️ Undo', `eobp|${time}|undo`)
}

function statusEmoji(status: string): string {
  if (status === 'done') return '✅'
  if (status === 'partial') return '🟡'
  if (status === 'skipped') return '❌'
  return '⏳'
}

function promptText(block: ScheduleBlock, declaration?: string | null): string {
  const emoji = CAT_EMOJI[block.category] || '▫️'
  const endTime = getEndTime(block.startTime, block.durationMin)
  const declared = isDeclarationBlock(block)
  let msg = `${emoji} <b>${block.activity} — ${declared ? 'shipped?' : 'done?'}</b>\n`
  msg += `<code>${block.startTime} → ${endTime}  (${block.durationMin}m)</code>`
  if (declared) {
    msg += declaration
      ? `\n🎯 <i>Declared:</i> ${escapeHtml(declaration)}`
      : '\n🎯 <i>No declaration was made.</i>'
  } else if (block.details) {
    msg += `\n<i>${block.details}</i>`
  }
  return msg
}

function getTodayLog(blockStart: string) {
  const db = useDB()
  return db.select().from(schema.blockLogs)
    .where(and(
      eq(schema.blockLogs.date, todayDate()),
      eq(schema.blockLogs.blockStart, blockStart),
    )).get()
}

export async function sendEndOfBlockPrompt(chatId: string, block: ScheduleBlock) {
  const db = useDB()
  const existing = db.select().from(schema.blockLogs)
    .where(and(
      eq(schema.blockLogs.date, todayDate()),
      eq(schema.blockLogs.blockStart, block.startTime),
    )).get()
  if (existing && existing.status !== 'pending') return

  const { getBot } = await import('~/server/bot')
  const bot = getBot()
  if (!bot) return
  try {
    await bot.api.sendMessage(chatId, promptText(block), {
      parse_mode: 'HTML',
      reply_markup: statusKeyboard(block.startTime),
    })
  } catch (err) {
    console.error('Failed to send end-of-block prompt:', err)
  }
}

async function logStatus(blockStart: string, status: 'done' | 'partial' | 'skipped' | 'pending') {
  const db = useDB()
  const date = todayDate()

  const existing = db.select().from(schema.blockLogs)
    .where(and(
      eq(schema.blockLogs.date, date),
      eq(schema.blockLogs.blockStart, blockStart),
    )).get()

  if (existing) {
    db.update(schema.blockLogs)
      .set({ status, loggedVia: 'telegram' })
      .where(eq(schema.blockLogs.id, existing.id))
      .run()
    return true
  }

  const { getTodayEffectiveSchedule } = await import('~/server/utils/late-schedule')
  const { blocks } = await getTodayEffectiveSchedule()
  const block = blocks.find(b => b.startTime === blockStart)
  if (!block) return false

  db.insert(schema.blockLogs).values({
    date,
    blockStart,
    activity: block.activity,
    category: block.category,
    status,
    plannedMin: block.durationMin,
    loggedVia: 'telegram',
  }).run()
  return true
}

export async function endOfBlockCallback(ctx: Context) {
  const data = ctx.callbackQuery?.data
  if (!data || !data.startsWith('eobp|')) return

  const parts = data.split('|')
  if (parts.length < 3) {
    await ctx.answerCallbackQuery()
    return
  }
  const blockStart = parts[1]
  const action = parts[2]
  const chatId = String(ctx.chat?.id ?? '')

  const { getTodayEffectiveSchedule } = await import('~/server/utils/late-schedule')
  const { blocks } = await getTodayEffectiveSchedule()
  const block = blocks.find(b => b.startTime === blockStart)

  if (action === 'done' || action === 'partial' || action === 'skip') {
    const status = (action === 'skip' ? 'skipped' : action) as 'done' | 'partial' | 'skipped'
    await logStatus(blockStart, status)
    await ctx.answerCallbackQuery({ text: `${statusEmoji(status)} ${status}` })

    const body = block ? promptText(block, getTodayLog(blockStart)?.declaration) : (ctx.callbackQuery?.message?.text || '')
    const header = `${statusEmoji(status)} <b>Logged: ${status}</b>`
    try {
      await ctx.editMessageText(`${header}\n\n${body}`, {
        parse_mode: 'HTML',
        reply_markup: postActionKeyboard(blockStart),
      })
    } catch {}
    return
  }

  if (action === 'undo') {
    await logStatus(blockStart, 'pending')
    await ctx.answerCallbackQuery({ text: '↩️ Undone' })
    if (block) {
      try {
        await ctx.editMessageText(promptText(block, getTodayLog(blockStart)?.declaration), {
          parse_mode: 'HTML',
          reply_markup: statusKeyboard(blockStart),
        })
      } catch {}
    }
    return
  }

  if (action === 'note') {
    const activity = block?.activity || 'block'
    noteWaitMap.set(chatId, {
      blockStart,
      activity,
      expiresAt: Date.now() + NOTE_TIMEOUT_MS,
    })
    await ctx.answerCallbackQuery({ text: '📝 Reply with note' })
    const { sendMessage } = await import('~/server/bot')
    await sendMessage(chatId, `📝 Reply with a note for <b>${activity}</b> (within 5 min).`)
    return
  }

  await ctx.answerCallbackQuery()
}

export async function handleNoteReply(ctx: Context): Promise<boolean> {
  const chatId = String(ctx.chat?.id ?? '')
  const state = noteWaitMap.get(chatId)
  if (!state) return false
  if (Date.now() > state.expiresAt) {
    noteWaitMap.delete(chatId)
    return false
  }
  const text = ctx.message?.text
  if (!text || text.startsWith('/')) return false

  const db = useDB()
  const existing = db.select().from(schema.blockLogs)
    .where(and(
      eq(schema.blockLogs.date, todayDate()),
      eq(schema.blockLogs.blockStart, state.blockStart),
    )).get()

  if (existing) {
    db.update(schema.blockLogs)
      .set({ notes: text })
      .where(eq(schema.blockLogs.id, existing.id))
      .run()
  }

  noteWaitMap.delete(chatId)
  await ctx.reply(`📝 Note saved for <b>${state.activity}</b>.`, { parse_mode: 'HTML' })
  return true
}
