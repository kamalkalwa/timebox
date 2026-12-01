import { parseBankSms } from '~/server/bot/callbacks/sms-expense'
import { categorizeExpense } from '~/server/utils/categories'

/**
 * Webhook for phone-side SMS forwarder apps (MacroDroid, SMS Forwarder, Tasker).
 * The app POSTs each incoming bank SMS here; debits are parsed and logged, and a
 * confirmation lands in the Telegram chat. Non-debit SMS (OTPs, credits, promos)
 * are ignored, so the forwarder can safely send everything.
 *
 * Body: { text: string, dryRun?: boolean }
 * Auth: x-notify-secret header (same shared secret as /api/notifications/due-now)
 */
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const provided = getHeader(event, 'x-notify-secret')
  if (!config.notifySharedSecret || provided !== config.notifySharedSecret) {
    throw createError({ statusCode: 401, message: 'unauthorized' })
  }

  const body = await readBody<{ text?: string; dryRun?: boolean }>(event)
  const text = body?.text?.trim()
  if (!text) {
    throw createError({ statusCode: 400, message: 'text required' })
  }

  const parsed = parseBankSms(text)
  if (!parsed) {
    return { logged: false, reason: 'not a debit SMS (OTP/credit/promo ignored)' }
  }

  const category = categorizeExpense(`${text} ${parsed.merchant}`)
  if (body?.dryRun) {
    return { logged: false, dryRun: true, amountMinor: parsed.amountMinor, category, merchant: parsed.merchant }
  }

  const { logExpense } = await import('~/server/utils/expense-log')
  const { line, budgetLine } = logExpense({
    amountMinor: parsed.amountMinor,
    category,
    description: parsed.merchant === 'unknown' ? 'Bank SMS (unrecognized merchant)' : parsed.merchant,
    loggedVia: 'sms',
  })

  const chatId = config.telegramChatId
  if (chatId) {
    const { sendMessage } = await import('~/server/bot')
    const { escapeHtml } = await import('~/server/utils/output-tracking')
    await sendMessage(String(chatId), `🏦 Auto-logged from SMS:\n${escapeHtml(line)}\n${escapeHtml(budgetLine)}`)
  }

  return { logged: true, line }
})
