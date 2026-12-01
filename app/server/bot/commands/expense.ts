import type { Context } from 'grammy'
import { categorizeExpense, resolveExpenseCategory } from '~/server/utils/categories'
import type { ExpenseCategory } from '~/server/utils/categories'
import { todayLocal } from '~/server/utils/health'
import { CURRENCY } from '~/config/user-config'
import { replyLong } from '../reply'

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// Exact names only ("sep", "sept", "september") so "/expense 30 marker" still logs a marker.
const MONTH_NAMES: Record<string, number> = { sept: 8 }
;['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
  .forEach((name, i) => { MONTH_NAMES[name] = i; MONTH_NAMES[name.slice(0, 3)] = i })

const USAGE =
  'Log: /expense <amount> <description>\n' +
  '  /expense 4.50 coffee\n' +
  '  /expense 25 shopping: pillow covers — explicit category\n' +
  '  /expense undo — remove the last logged expense\n' +
  'View: /expense today · yesterday · 6 sep · 2026-09-06\n' +
  '  /expense month — this month, every entry under its day\n' +
  '  /expense month aug — another month'

const pad2 = (n: number) => String(n).padStart(2, '0')

function shiftDay(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function monthIndex(s: string): number {
  if (/^\d{1,2}$/.test(s)) return Number(s) >= 1 && Number(s) <= 12 ? Number(s) - 1 : -1
  return MONTH_NAMES[s] ?? -1
}

/** "today" | "yesterday" | YYYY-MM-DD | "6 sep [2026]" | "sep 6 [2026]" → YYYY-MM-DD; null if it isn't a day. */
function parseDayArg(input: string, today: string): string | null {
  const s = input.toLowerCase().trim()
  if (s === 'today') return today
  if (s === 'yesterday') return shiftDay(today, -1)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const m = s.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/) || s.match(/^([a-z]+)\s+(\d{1,2})(?:\s+(\d{4}))?$/)
  if (!m) return null
  const dayFirst = /^\d/.test(m[1]!)
  const day = Number(dayFirst ? m[1] : m[2])
  const mon = monthIndex(dayFirst ? m[2]! : m[1]!)
  if (mon < 0 || day < 1 || day > 31) return null
  const year = m[3] ? Number(m[3]) : Number(today.slice(0, 4))
  const date = `${year}-${pad2(mon + 1)}-${pad2(day)}`
  // "6 sep" typed in January means last September, not a future date.
  return !m[3] && date > today ? `${year - 1}-${pad2(mon + 1)}-${pad2(day)}` : date
}

/** "" | "aug" | "august" | "8" | "aug 2025" | "2026-08" → YYYY-MM; null if unparseable. */
function parseMonthArg(input: string, today: string): string | null {
  const s = input.toLowerCase().trim()
  if (!s) return today.slice(0, 7)
  if (/^\d{4}-\d{2}$/.test(s)) return s
  const m = s.match(/^([a-z]+|\d{1,2})(?:\s+(\d{4}))?$/)
  if (!m) return null
  const mon = monthIndex(m[1]!)
  if (mon < 0) return null
  const year = m[2] ? Number(m[2]) : Number(today.slice(0, 4))
  const month = `${year}-${pad2(mon + 1)}`
  return !m[2] && month > today.slice(0, 7) ? `${year - 1}-${pad2(mon + 1)}` : month
}

const weekday = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })

function prettyDay(date: string): string {
  const [y, m, d] = date.split('-')
  return `${weekday(date)} ${Number(d)} ${MONTH_LABELS[Number(m) - 1]} ${y}`
}

async function showDay(ctx: Context, date: string) {
  const { expensesOn, expenseLine, formatMoney } = await import('~/server/utils/expense-log')
  const rows = expensesOn(date)
  if (!rows.length) {
    await ctx.reply(`📅 ${prettyDay(date)} — no expenses logged.`)
    return
  }
  const total = rows.reduce((sum, r) => sum + r.amount, 0)
  const lines = rows.map(r => `${expenseLine(r.amount, r.category as ExpenseCategory, r.description)} (#${r.id})`)
  await ctx.reply(
    `📅 ${prettyDay(date)} — ${rows.length} expense${rows.length === 1 ? '' : 's'}, ${CURRENCY.symbol}${formatMoney(total)}\n` +
    lines.join('\n'),
  )
}

async function showMonth(ctx: Context, month: string) {
  const { expensesInMonth, expenseLine, formatMoney } = await import('~/server/utils/expense-log')
  const [y, m] = month.split('-')
  const label = `${MONTH_LABELS[Number(m) - 1]} ${y}`
  const rows = expensesInMonth(month)
  if (!rows.length) {
    await ctx.reply(`📆 ${label} — no expenses logged.`)
    return
  }

  const byDay = new Map<string, typeof rows>()
  for (const r of rows) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r])

  const total = rows.reduce((sum, r) => sum + r.amount, 0)
  const header = `📆 ${label} — ${CURRENCY.symbol}${formatMoney(total)} · ${rows.length} expenses · ${byDay.size} days`
  const blocks = [...byDay].map(([date, dayRows]) => {
    const dayTotal = dayRows.reduce((sum, r) => sum + r.amount, 0)
    return [
      `📅 ${prettyDay(date)} — ${CURRENCY.symbol}${formatMoney(dayTotal)} (${dayRows.length})`,
      ...dayRows.map(r => `${expenseLine(r.amount, r.category as ExpenseCategory, r.description)} (#${r.id})`),
    ].join('\n')
  })
  await replyLong(ctx, [header, ...blocks].join('\n\n'))
}

export async function expenseCommand(ctx: Context) {
  const text = ctx.message?.text || ''
  const input = text.replace('/expense', '').trim()
  const lower = input.toLowerCase()
  const today = todayLocal()

  if (lower === 'undo') {
    const { undoLastExpense } = await import('~/server/utils/expense-log')
    await ctx.reply(undoLastExpense())
    return
  }

  if (lower === 'month' || lower.startsWith('month ')) {
    const month = parseMonthArg(input.slice(5), today)
    await (month ? showMonth(ctx, month) : ctx.reply('Which month? /expense month, /expense month aug, /expense month 2026-08'))
    return
  }

  const day = parseDayArg(input, today)
  if (day) {
    await showDay(ctx, day)
    return
  }

  const parts = input.split(/\s+/)

  if (parts.length < 2) {
    await ctx.reply(USAGE)
    return
  }

  const amount = parseFloat(parts[0]!.replace(/,/g, ''))
  if (isNaN(amount) || amount <= 0) {
    await ctx.reply('Invalid amount. Use: /expense 4.50 coffee')
    return
  }

  let description = parts.slice(1).join(' ')
  // Explicit category prefix: "/expense 25 shopping: pillow covers"
  let category: ExpenseCategory | null = null
  const catMatch = description.match(/^([\w/ -]+?):\s*(.+)$/)
  if (catMatch) {
    const resolved = resolveExpenseCategory(catMatch[1]!)
    if (resolved) {
      category = resolved
      description = catMatch[2]!
    }
  }
  if (!category) category = categorizeExpense(description)

  const { logExpense } = await import('~/server/utils/expense-log')
  const { line, budgetLine } = logExpense({
    amountMinor: Math.round(amount * 100),
    category,
    description,
    loggedVia: 'telegram',
  })

  await ctx.reply(`✅ ${line}\n${budgetLine}`)
}
