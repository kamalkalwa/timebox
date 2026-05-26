import { useDB, schema } from '~/server/database'
import { eq, and } from 'drizzle-orm'
import { CAT_EMOJI, getEndTime } from '~/server/utils/format'

const TZ = process.env.TZ || 'UTC'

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

  const db = useDB()
  type Msg = {
    chat_id: string
    text: string
    parse_mode: 'HTML'
    reply_markup?: { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> }
  }
  const messages: Msg[] = []

  for (const block of blocks) {
    if (block.category === 'sleep') continue

    const [h, m] = block.startTime.split(':').map(Number)
    const blockMin = (h ?? 0) * 60 + (m ?? 0)
    const endMin = blockMin + block.durationMin
    if (endMin !== currentMin) continue

    const existing = db.select().from(schema.blockLogs)
      .where(and(
        eq(schema.blockLogs.date, today),
        eq(schema.blockLogs.blockStart, block.startTime),
      )).get()
    if (existing && existing.status !== 'pending') continue

    const emoji = CAT_EMOJI[block.category] || '▫️'
    const endTime = getEndTime(block.startTime, block.durationMin)
    let text = `${emoji} <b>${block.activity} — done?</b>\n`
    text += `<code>${block.startTime} → ${endTime}  (${block.durationMin}m)</code>`
    if (block.details) text += `\n<i>${block.details}</i>`

    messages.push({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [[
          { text: '✅ Done', callback_data: `eobp|${block.startTime}|done` },
          { text: '🟡 Partial', callback_data: `eobp|${block.startTime}|partial` },
          { text: '❌ Skip', callback_data: `eobp|${block.startTime}|skip` },
        ]],
      },
    })
  }

  return { minute: currentMin, date: today, messages }
})
