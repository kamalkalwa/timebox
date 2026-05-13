import type { Context } from 'grammy'
import { categorizeExpense } from '~/server/utils/categories'

export async function expenseCommand(ctx: Context) {
  const text = ctx.message?.text || ''
  const parts = text.replace('/expense', '').trim().split(/\s+/)

  if (parts.length < 2) {
    await ctx.reply('Usage: /expense <amount> <description>\nExample: /expense 5 coffee')
    return
  }

  const amount = parseFloat(parts[0])
  if (isNaN(amount) || amount <= 0) {
    await ctx.reply('Invalid amount. Use: /expense 5 coffee')
    return
  }

  const description = parts.slice(1).join(' ')
  const category = categorizeExpense(description)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

  // Import dynamically to avoid circular deps
  const { useDB, schema } = await import('~/server/database')
  const db = useDB()

  db.insert(schema.expenses).values({
    date: today,
    amount: Math.round(amount * 100), // store in smallest currency unit
    category,
    description,
    loggedVia: 'telegram',
  }).run()

  await ctx.reply(
    `✅ Logged: ${amount} — ${description}\n📂 Category: ${category}\n📅 ${today}`,
    { parse_mode: 'HTML' }
  )
}
