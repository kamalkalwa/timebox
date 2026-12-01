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
import { handleTrackedReply } from './callbacks/output-tracking'
import { handleAssistant } from './assistant'
import { budgetCommand } from './commands/budget'
import { mealCommand, mealsCommand } from './commands/meal'
import { gymCommand } from './commands/gym'
import { weightCommand } from './commands/weight'
import { healthCommand } from './commands/health'

let bot: Bot | null = null

export function getBot(): Bot | null {
  return bot
}

export function createBot(token: string): Bot {
  if (bot) return bot

  bot = new Bot(token)

  // Single-owner bot: silently drop updates from any other chat.
  // String() both sides — ctx.chat.id is a number, the env var a string.
  let dropLogAt = 0
  bot.use((ctx, next) => {
    const allowed = String(useRuntimeConfig().telegramChatId || '')
    const from = String(ctx.chat?.id ?? ctx.from?.id ?? '')
    if (allowed && from === allowed) return next()
    if (Date.now() > dropLogAt) {
      dropLogAt = Date.now() + 60_000
      console.warn(`bot: dropped update from unauthorized chat ${from || '<none>'}`)
    }
  })

  // Register commands
  bot.command('today', todayCommand)
  bot.command('now', nowCommand)
  bot.command('expense', expenseCommand)
  bot.command('budget', budgetCommand)
  bot.command('meal', mealCommand)
  bot.command('meals', mealsCommand)
  bot.command('gym', gymCommand)
  bot.command('weight', weightCommand)
  bot.command('health', healthCommand)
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

  // Reply routing: structured replies (declarations / plans / outputs) first,
  // then note-reply state, then unknown-command fallback, then free text → assistant.
  // No regex gate in front of the assistant: a pasted bank SMS is free text too,
  // and the model reads it better than a debit-keyword heuristic did.
  bot.on('message:text', async (ctx) => {
    if (await handleTrackedReply(ctx)) return
    const handled = await handleNoteReply(ctx)
    if (handled) return
    if (ctx.message.text.startsWith('/')) {
      await ctx.reply('Unknown command. Use /help to see available commands.')
      return
    }
    await handleAssistant(ctx)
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
