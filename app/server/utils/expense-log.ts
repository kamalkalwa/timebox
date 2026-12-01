import { useDB, schema } from '~/server/database'
import { eq, gte, lte, and, sql } from 'drizzle-orm'
import { EXPENSE_LABELS, type ExpenseCategory } from '~/server/utils/categories'
import { TZ, NUM_LOCALE, CURRENCY } from '~/config/user-config'

export function formatMoney(minor: number): string {
  const major = minor / 100
  return major.toLocaleString(NUM_LOCALE, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

// Ledger line format: "1,250 USD | SHOPPING | Running shoes"
export function expenseLine(minor: number, category: ExpenseCategory, description: string): string {
  return `${formatMoney(minor)} ${CURRENCY.code} | ${EXPENSE_LABELS[category]} | ${description}`
}

export function monthSpent(category: ExpenseCategory | null, month: string): number {
  const db = useDB()
  const conds = [gte(schema.expenses.date, `${month}-01`)]
  if (category) conds.push(eq(schema.expenses.category, category))
  const row = db.select({ total: sql<number>`coalesce(sum(${schema.expenses.amount}), 0)` })
    .from(schema.expenses)
    .where(and(...conds))
    .get()
  return row?.total ?? 0
}

export function budgetStatusLine(category: ExpenseCategory): string {
  const db = useDB()
  const month = new Date().toLocaleDateString('en-CA', { timeZone: TZ }).substring(0, 7)
  const spent = monthSpent(category, month)
  const budget = db.select().from(schema.budgets)
    .where(eq(schema.budgets.category, category)).get()

  if (!budget) {
    return `📊 ${EXPENSE_LABELS[category]} this month: ${CURRENCY.symbol}${formatMoney(spent)} (no cap — set with /budget ${category} <amt>)`
  }
  const pct = Math.round((spent / budget.cap) * 100)
  const icon = pct >= 100 ? '🚨' : pct >= 80 ? '⚠️' : '📊'
  return `${icon} ${EXPENSE_LABELS[category]} this month: ${CURRENCY.symbol}${formatMoney(spent)} / ${CURRENCY.symbol}${formatMoney(budget.cap)} (${pct}%)`
}

/** Rows logged on one day, in logging order. */
export function expensesOn(date: string) {
  const db = useDB()
  return db.select().from(schema.expenses)
    .where(eq(schema.expenses.date, date))
    .orderBy(schema.expenses.id)
    .all()
}

/** Every row in a month ('YYYY-MM'), by date then logging order. */
export function expensesInMonth(month: string) {
  const db = useDB()
  return db.select().from(schema.expenses)
    .where(and(gte(schema.expenses.date, `${month}-01`), lte(schema.expenses.date, `${month}-31`)))
    .orderBy(schema.expenses.date, schema.expenses.id)
    .all()
}

/** Delete one expense by id. Returns the receipt line. */
export function deleteExpenseById(id: number): string {
  const db = useDB()
  const row = db.select().from(schema.expenses).where(eq(schema.expenses.id, id)).get()
  if (!row) return `No expense with id ${id}.`
  db.delete(schema.expenses).where(eq(schema.expenses.id, id)).run()
  return `↩️ Removed #${id}: ${expenseLine(row.amount, row.category as ExpenseCategory, row.description)} (${row.date})`
}

/** Delete the most recently logged expense (by insertion order). Shared by /expense undo and the assistant. */
export function undoLastExpense(): string {
  const db = useDB()
  const last = db.select({ id: schema.expenses.id }).from(schema.expenses)
    .orderBy(sql`${schema.expenses.id} desc`).limit(1).get()
  if (!last) return 'No expenses logged yet.'
  return deleteExpenseById(last.id)
}

/** Change any of date / amount / category / description on an existing row. Returns a before → after receipt. */
export function updateExpense(id: number, patch: {
  date?: string
  amountMinor?: number
  category?: ExpenseCategory
  description?: string
}): string {
  const db = useDB()
  const before = db.select().from(schema.expenses).where(eq(schema.expenses.id, id)).get()
  if (!before) return `No expense with id ${id}.`

  const set: Partial<typeof before> = {}
  if (patch.date) set.date = patch.date
  if (patch.amountMinor !== undefined) set.amount = patch.amountMinor
  if (patch.category) set.category = patch.category
  if (patch.description) set.description = patch.description
  if (!Object.keys(set).length) return `Nothing to change on #${id}.`

  db.update(schema.expenses).set(set).where(eq(schema.expenses.id, id)).run()
  const after = { ...before, ...set }
  return `✏️ #${id}: ${expenseLine(before.amount, before.category as ExpenseCategory, before.description)} (${before.date})\n` +
    `   → ${expenseLine(after.amount, after.category as ExpenseCategory, after.description)} (${after.date})`
}

export function logExpense(entry: {
  date?: string
  amountMinor: number
  category: ExpenseCategory
  description: string
  loggedVia: string
}): { line: string; budgetLine: string } {
  const db = useDB()
  const date = entry.date || new Date().toLocaleDateString('en-CA', { timeZone: TZ })
  db.insert(schema.expenses).values({
    date,
    amount: entry.amountMinor,
    category: entry.category,
    description: entry.description,
    loggedVia: entry.loggedVia,
  }).run()
  return {
    line: expenseLine(entry.amountMinor, entry.category, entry.description),
    budgetLine: budgetStatusLine(entry.category),
  }
}
