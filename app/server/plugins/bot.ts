import { createBot } from '~/server/bot'
import { startScheduler } from '~/server/bot/notifications/scheduler'

export default defineNitroPlugin(async () => {
  const config = useRuntimeConfig()

  if (!config.telegramBotToken) {
    console.warn('TELEGRAM_BOT_TOKEN not set — bot disabled')
    return
  }

  const bot = createBot(config.telegramBotToken)

  // Start polling (both dev and prod for now)
  bot.start({
    onStart: () => console.log('Bot started (polling mode)'),
  })

  // Start notification scheduler
  if (config.telegramChatId) {
    startScheduler(config.telegramChatId)
  } else {
    console.warn('TELEGRAM_CHAT_ID not set — notifications disabled')
  }
})
