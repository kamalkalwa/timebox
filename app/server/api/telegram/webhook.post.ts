import { getBot } from '~/server/bot'
import { webhookCallback } from 'grammy'

export default defineEventHandler(async (event) => {
  const bot = getBot()
  if (!bot) {
    throw createError({ statusCode: 500, message: 'Bot not initialized' })
  }

  const handler = webhookCallback(bot, 'h3')
  return handler(event)
})
