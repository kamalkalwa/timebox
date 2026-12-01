import type { Context } from 'grammy'
import { useDB, schema } from '~/server/database'
import { EXPENSE_LABELS, resolveExpenseCategory } from '~/server/utils/categories'
import type { ExpenseCategory } from '~/server/utils/categories'
import { formatMoney, monthSpent } from '~/server/utils/expense-log'
import { eq } from 'drizzle-orm'
import { TZ, CURRENCY } from '~/config/user-config'

// /budget                     -> month-to-date spend vs caps, all categories
// /budget shopping 300        -> set monthly cap (major currency units)
// /budget shopping 0          -> remove cap
export async function budgetCommand(ctx: Context) {
  const text = ctx.message?.text || ''
  const args = text.replace('/budget', '').trim()
  const db = useDB()

  if (args) {
    const parts = args.split(/\s+/)
    const amountStr = parts[parts.length - 1]!.replace(/,/g, '')
    const amount = parseFloat(amountStr)
    const catInput = parts.slice(0, -1).join(' ')
    const category = resolveExpenseCategory(catInput)

    if (!category || isNaN(amount) || amount < 0) {
      const cats = (Object.keys(EXPENSE_LABELS) as ExpenseCategory[]).join(', ')
      await ctx.reply(`Usage: /budget <category> <monthly cap ${CURRENCY.symbol}>\nCategories: ${cats}`)
      return
    }

    if (amount === 0) {
      db.delete(schema.budgets).where(eq(schema.budgets.category, category)).run()
      await ctx.reply(`🗑 Cap removed for ${EXPENSE_LABELS[category]}.`)
      return
    }

    const cap = Math.round(amount * 100)
    db.insert(schema.budgets).values({ category, cap })
      .onConflictDoUpdate({ target: schema.budgets.category, set: { cap } })
      .run()
    await ctx.reply(`✅ ${EXPENSE_LABELS[category]} cap: ${CURRENCY.symbol}${formatMoney(cap)}/month`)
    return
  }

  const month = new Date().toLocaleDateString('en-CA', { timeZone: TZ }).substring(0, 7)
  const caps = new Map(db.select().from(schema.budgets).all().map(b => [b.category, b.cap]))

  const rows = (Object.keys(EXPENSE_LABELS) as ExpenseCategory[])
    .map(cat => ({ cat, spent: monthSpent(cat, month), cap: caps.get(cat) }))
    .filter(r => r.spent > 0 || r.cap)
    .sort((a, b) => b.spent - a.spent)

  let msg = `💰 <b>BUDGET — ${month}</b>\n`
  let totalSpent = 0
  let totalCap = 0
  for (const r of rows) {
    totalSpent += r.spent
    if (r.cap) {
      totalCap += r.cap
      const pct = Math.round((r.spent / r.cap) * 100)
      const icon = pct >= 100 ? '🚨' : pct >= 80 ? '⚠️' : '✅'
      msg += `\n${icon} ${EXPENSE_LABELS[r.cat]}: ${CURRENCY.symbol}${formatMoney(r.spent)} / ${CURRENCY.symbol}${formatMoney(r.cap)} (${pct}%)`
    } else {
      msg += `\n▫️ ${EXPENSE_LABELS[r.cat]}: ${CURRENCY.symbol}${formatMoney(r.spent)} (no cap)`
    }
  }
  if (rows.length === 0) msg += '\nNo spend and no caps yet this month.'
  msg += `\n\n<b>Total: ${CURRENCY.symbol}${formatMoney(totalSpent)}${totalCap ? ` / ${CURRENCY.symbol}${formatMoney(totalCap)}` : ''}</b>`
  msg += '\nSet caps: <code>/budget shopping 300</code>'

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
