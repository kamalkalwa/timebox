import { Bot, Context } from 'grammy'
import { todayCommand } from './commands/today'
import { nowCommand } from './commands/now'
import { expenseCommand } from './commands/expense'
import { logCommand } from './commands/log'
import { statsCommand } from './commands/stats'
import { weekCommand } from './commands/week'
import { dropCommand } from './commands/drop'
import { mvdCommand } from './commands/mvd'
import { helpCommand } from './commands/help'
import { timetableCommand } from './commands/timetable'
import { lateCommand } from './commands/late'
import { overrideCommand, overrideCallbackHandler } from './commands/override'
import { charterCommand } from './commands/charter'
import { endOfBlockCallback, handleNoteReply } from './callbacks/end-of-block'

let bot: Bot | null = null

export function getBot(): Bot | null {
  return bot
}

export function createBot(token: string): Bot {
  if (bot) return bot

  bot = new Bot(token)

  // Register commands
  bot.command('today', todayCommand)
  bot.command('now', nowCommand)
  bot.command('expense', expenseCommand)
  bot.command('log', logCommand)
  bot.command('stats', statsCommand)
  bot.command('week', weekCommand)
  bot.command('drop', dropCommand)
  bot.command('mvd', mvdCommand)
  bot.command('timetable', timetableCommand)
  bot.command('tt', timetableCommand)
  bot.command('late', lateCommand)
  bot.command('override', overrideCommand)
  bot.command('charter', charterCommand)
  bot.command('help', helpCommand)

  // Callback query handlers for inline keyboard confirmations
  bot.callbackQuery('override_confirm', overrideCallbackHandler)
  bot.callbackQuery('override_cancel', overrideCallbackHandler)
  bot.callbackQuery(/^eobp\|/, endOfBlockCallback)
  bot.command('start', helpCommand)

  // Note-reply state takes priority over unknown command handling
  bot.on('message:text', async (ctx) => {
    const handled = await handleNoteReply(ctx)
    if (handled) return
    if (ctx.message.text.startsWith('/')) {
      await ctx.reply('Unknown command. Use /help to see available commands.')
    }
  })

  bot.catch((err) => {
    console.error('Bot error:', err)
  })

  return bot
}

export async function sendMessage(chatId: string, text: string, parseMode: 'HTML' | 'MarkdownV2' = 'HTML') {
  if (!bot) return
  try {
    await bot.api.sendMessage(chatId, text, { parse_mode: parseMode })
  } catch (err) {
    console.error('Failed to send message:', err)
  }
}
