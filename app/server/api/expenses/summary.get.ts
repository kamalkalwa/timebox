import { useDB, schema } from '~/server/database'
import { sql, gte, lte, and } from 'drizzle-orm'
import { TZ } from '~/config/user-config'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const db = useDB()

  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
  const month = (query.month as string) || today.substring(0, 7)

  const expenses = db.select().from(schema.expenses)
    .where(and(
      gte(schema.expenses.date, `${month}-01`),
      lte(schema.expenses.date, `${month}-31`),
    ))
    .all()

  // Group by category
  const byCategory: Record<string, number> = {}
  let total = 0

  for (const exp of expenses) {
    byCategory[exp.category] = (byCategory[exp.category] || 0) + exp.amount
    total += exp.amount
  }

  // Group by date
  const byDate: Record<string, number> = {}
  for (const exp of expenses) {
    byDate[exp.date] = (byDate[exp.date] || 0) + exp.amount
  }

  return {
    month,
    total,
    totalDisplay: total / 100,
    byCategory: Object.entries(byCategory).map(([category, amount]) => ({
      category,
      amount,
      display: amount / 100,
    })).sort((a, b) => b.amount - a.amount),
    byDate: Object.entries(byDate).map(([date, amount]) => ({
      date,
      amount,
      display: amount / 100,
    })).sort((a, b) => a.date.localeCompare(b.date)),
    count: expenses.length,
  }
})
