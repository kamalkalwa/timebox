export default defineNuxtConfig({
  compatibilityDate: '2025-05-15',
  modules: ['@nuxtjs/tailwindcss'],
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    appPassword: process.env.APP_PASSWORD || 'changeme',
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
    telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
    notifySharedSecret: process.env.NOTIFY_SHARED_SECRET || '',
    dbPath: process.env.DB_PATH || './data/timebox.db',
  },
  nitro: {
    plugins: ['~/server/plugins/bot.ts'],
    externals: {
      inline: [],
    },
    noExternals: false,
    rollupConfig: {
      // agent-sdk must stay unbundled: it spawns its own bundled CLI at runtime
      external: ['node-cron', 'better-sqlite3', '@anthropic-ai/claude-agent-sdk'],
    },
  },
})
