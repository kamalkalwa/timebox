import { useDB, schema } from '~/server/database'
import { eq, and, gte } from 'drizzle-orm'
import { CAT_EMOJI, getEndTime } from '~/server/utils/format'
import { isDeclarationBlock, trackOf, escapeHtml } from '~/server/utils/output-tracking'
import type { ScheduleBlock } from '~/server/utils/schedule-config'

import { TZ, NOTIFY_TIMES } from '~/config/user-config'

const MORNING_READ_MIN = NOTIFY_TIMES.morningReadMin
const RECEIPTS_MIN = NOTIFY_TIMES.receiptsMin

type Msg = {
  chat_id: string
  text: string
  parse_mode: 'HTML'
  reply_markup?:
    | { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> }
    | { force_reply: true; input_field_placeholder?: string }
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const provided = getHeader(event, 'x-notify-secret')
  if (!config.notifySharedSecret || provided !== config.notifySharedSecret) {
    throw createError({ statusCode: 401, message: 'unauthorized' })
  }

  const chatId = config.telegramChatId
  if (!chatId) {
    throw createError({ statusCode: 500, message: 'TELEGRAM_CHAT_ID not set' })
  }

  const { getTodayEffectiveSchedule } = await import('~/server/utils/late-schedule')
  const { blocks } = await getTodayEffectiveSchedule()

  const now = new Date()
  const nowLocal = new Date(now.toLocaleString('en-US', { timeZone: TZ }))
  const currentMin = nowLocal.getHours() * 60 + nowLocal.getMinutes()
  const today = nowLocal.toLocaleDateString('en-CA', { timeZone: TZ })
  const tomorrowLocal = new Date(nowLocal.getTime() + 24 * 60 * 60 * 1000)
  const tomorrow = tomorrowLocal.toLocaleDateString('en-CA')

  const db = useDB()
  const messages: Msg[] = []

  const getLog = (blockStart: string) =>
    db.select().from(schema.blockLogs)
      .where(and(
        eq(schema.blockLogs.date, today),
        eq(schema.blockLogs.blockStart, blockStart),
      )).get()

  const getPlans = (date: string) =>
    db.select().from(schema.dayPlans).where(eq(schema.dayPlans.date, date)).all()

  // ── Morning read (NOTIFY_TIMES.morningReadMin): today's plan, or the fallback ask ─────────────────
  if (currentMin === MORNING_READ_MIN) {
    const plans = getPlans(today)
    if (plans.length > 0) {
      let text = `🗓 <b>TODAY — ${today}</b>\n`
      for (const p of plans) {
        text += `\n• <b>${p.track}</b>: ${escapeHtml(p.priority)}`
      }
      text += '\n\nDeclarations at each block start. Ship against these.'
      messages.push({ chat_id: chatId, text, parse_mode: 'HTML' })
    } else {
      messages.push({
        chat_id: chatId,
        text:
          `🗓 <b>PLAN — ${today}</b>\n` +
          'No plan from last night. Reply with today\'s ONE priority per track:\n' +
          '<code>work: …\nlearning: …\nbuild: …</code>',
        parse_mode: 'HTML',
        reply_markup: { force_reply: true, input_field_placeholder: 'work: … / learning: … / build: …' },
      })
    }
    // Sunday: weekly weigh-in nudge (only if no weight logged in the last 7 days)
    const isSunday = new Date().toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' }) === 'Sun'
    if (isSunday) {
      const weekAgo = new Date(Date.now() - 7 * 86400000).toLocaleDateString('en-CA', { timeZone: TZ })
      const recent = db.select().from(schema.weightLogs).where(gte(schema.weightLogs.date, weekAgo)).all()
      if (recent.length === 0) {
        messages.push({
          chat_id: chatId,
          text: '⚖️ Weekly weigh-in — reply with <code>/weight 70.5</code>',
          parse_mode: 'HTML',
        })
      }
    }
  }

  // ── Night receipts (NOTIFY_TIMES.receiptsMin): declared → done table + tomorrow's plan ask ─────
  if (currentMin === RECEIPTS_MIN) {
    const declBlocks = blocks.filter(isDeclarationBlock)
    let text = `🌙 <b>RECEIPTS — ${today}</b>\n`
    for (const block of declBlocks) {
      const log = getLog(block.startTime)
      const st = log?.status === 'done' ? '✅' : log?.status === 'partial' ? '🟡' : log?.status === 'skipped' ? '❌' : '⏳'
      text += `\n${st} <b>${block.activity}</b> <code>${block.startTime}</code>`
      text += `\n   🎯 ${log?.declaration ? escapeHtml(log.declaration) : '<i>no declaration</i>'}`
      const out = log?.output || log?.notes
      text += `\n   📦 ${out ? escapeHtml(out) : '<i>no output logged</i>'}`
    }
    // Health line: meals + workout logged today
    {
      const meals = db.select().from(schema.mealLogs).where(eq(schema.mealLogs.date, today)).all()
      const junk = meals.filter((m) => m.category === 'junk').length
      const sets = db.select().from(schema.workoutLogs).where(eq(schema.workoutLogs.date, today)).all()
        .reduce((s, r) => s + (r.sets ?? 0), 0)
      text += `\n\n🥗 ${meals.length} meal${meals.length === 1 ? '' : 's'}${junk ? ` (${junk} junk)` : ''}`
      text += sets ? ` · 🏋️ ${sets} sets` : ' · 🏋️ no workout logged'
    }
    messages.push({ chat_id: chatId, text, parse_mode: 'HTML' })
    messages.push({
      chat_id: chatId,
      text:
        `🗓 <b>PLAN — ${tomorrow}</b>\n` +
        'Tomorrow\'s ONE priority per track:\n' +
        '<code>work: …\nlearning: …\nbuild: …</code>',
      parse_mode: 'HTML',
      reply_markup: { force_reply: true, input_field_placeholder: 'work: … / learning: … / build: …' },
    })
  }

  // ── Per-block: start declarations + end-of-block prompts ────────────────────
  for (const block of blocks) {
    if (block.category === 'sleep') continue
    // Family blocks get no prompts at all — presence isn't output, and several
    // of them (wind-down, family time) are explicitly phone-free.
    if (block.category === 'family') continue

    const [h, m] = block.startTime.split(':').map(Number)
    const blockMin = (h ?? 0) * 60 + (m ?? 0)
    const endMin = blockMin + block.durationMin
    const endTime = getEndTime(block.startTime, block.durationMin)
    const emoji = CAT_EMOJI[block.category] || '▫️'

    // Block start: ask for the session declaration (fresh-typed — that's the focus mechanism)
    if (blockMin === currentMin && isDeclarationBlock(block)) {
      const log = getLog(block.startTime)
      if (!log?.declaration) {
        const track = trackOf(block)
        const plans = getPlans(today)
        const anchor = plans.find(p => p.track === track) || plans.find(p => p.track === 'general')
        let text = `📝 <b>DECLARE — ${block.activity}</b>\n`
        text += `<code>${block.startTime} → ${endTime}  (${block.durationMin}m)</code>\n`
        text += anchor
          ? `Priority (${anchor.track}): <i>${escapeHtml(anchor.priority)}</i>\n`
          : `Priority (${track}): <i>none set</i>\n`
        text += `\nReply with one line: what exists at ${endTime} that doesn't now?`
        messages.push({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          reply_markup: { force_reply: true, input_field_placeholder: 'This session\'s ONE deliverable' },
        })
      }
    }

    // Block end: prompt (declaration blocks get the echo + "shipped?")
    if (endMin === currentMin) {
      const existing = getLog(block.startTime)
      if (existing && existing.status !== 'pending') continue

      const declared = isDeclarationBlock(block)
      const question = declared ? 'shipped?' : 'done?'
      let text = `${emoji} <b>${block.activity} — ${question}</b>\n`
      text += `<code>${block.startTime} → ${endTime}  (${block.durationMin}m)</code>`
      if (declared) {
        text += existing?.declaration
          ? `\n🎯 <i>Declared:</i> ${escapeHtml(existing.declaration)}`
          : '\n🎯 <i>No declaration was made.</i>'
        text += '\n<i>Reply with what shipped (one line), or just tap.</i>'
      } else if (block.details) {
        text += `\n<i>${block.details}</i>`
      }

      messages.push({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[
            { text: declared ? '✅ Shipped' : '✅ Done', callback_data: `eobp|${block.startTime}|done` },
            { text: '🟡 Partial', callback_data: `eobp|${block.startTime}|partial` },
            { text: '❌ Skip', callback_data: `eobp|${block.startTime}|skip` },
          ]],
        },
      })
    }
  }

  return { minute: currentMin, date: today, messages }
})
