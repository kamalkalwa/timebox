import type { Context } from 'grammy'
import Database from 'better-sqlite3'
import { query, tool, createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { logMealInput } from './commands/meal'
import { logGymInput } from './commands/gym'
import { useDB, schema } from '~/server/database'
import { desc } from 'drizzle-orm'
import { todayLocal, nowLocal } from '~/server/utils/health'
import { EXPENSE_LABELS, type ExpenseCategory } from '~/server/utils/categories'
import {
  logExpense, updateExpense, deleteExpenseById, undoLastExpense, budgetStatusLine,
} from '~/server/utils/expense-log'
import { TZ, CURRENCY, MEAL_FLOORS } from '~/config/user-config'
import { EXPENSE_CATEGORY_GUIDE } from '~/config/keywords'
import { replyLong } from './reply'

const EXPENSE_CATS = Object.keys(EXPENSE_LABELS) as [ExpenseCategory, ...ExpenseCategory[]]
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }] })

// A backdate must be a real calendar day, not in the future, and within the last
// year. The model once wrote 2025 for "yesterday" and nothing caught it.
function dateProblem(date: string): string | null {
  const today = todayLocal()
  const ms = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== date) return `${date} is not a real date`
  if (date > today) return `${date} is in the future (today is ${today})`
  const daysAgo = (Date.parse(`${today}T00:00:00Z`) - ms) / 86_400_000
  if (daysAgo > 366) return `${date} is over a year ago (today is ${today}) — check the year`
  return null
}

// Read-only connection per query: the engine itself rejects writes, and
// prepare() throws on multi-statement input — no string-filter tricks needed.
function runReadonlyQuery(sql: string): string {
  const s = sql.trim().replace(/;\s*$/, '')
  if (!/^(select|with)\b/i.test(s)) return 'Error: only SELECT/WITH queries are allowed.'
  const dbPath = useRuntimeConfig().dbPath as string
  const db = new Database(dbPath, { readonly: true, fileMustExist: true })
  try {
    const rows = db.prepare(s).all()
    if (!rows.length) return '(no rows)'
    const json = JSON.stringify(rows.slice(0, 200))
    return json.length > 6000 ? json.slice(0, 6000) + '…(truncated — narrow the query)' : json
  } catch (err) {
    return `Query error: ${err instanceof Error ? err.message : String(err)}`
  } finally {
    db.close()
  }
}

// Built per request so every write's receipt lands in `receipts` — the bot prints
// those itself, so what reached the DB is reported even if the model's turn cap
// or an error cuts the run short.
function buildTools(receipts: string[]) {
  const record = (r: string) => { receipts.push(r); return text(r) }

  return createSdkMcpServer({
    name: 'timebox',
    version: '2.0.0',
    tools: [
      tool(
        'log_meal',
        'Log one or more meals. Input uses /meal syntax: plain description ("oatmeal and two eggs"); ' +
        'multiple meals separated by "; "; optional "@9am" / "@14:30" time prefix; optional category ' +
        'override "junk: fries" (categories: junk, outside, protein, home — auto-detected otherwise); ' +
        '"undo" removes the last meal logged today.',
        { input: z.string().describe('Meal text in /meal syntax') },
        async ({ input }) => record(logMealInput(input)),
      ),
      tool(
        'log_gym',
        'Log workout entries. Input uses /gym syntax: comma-separated entries "bench 60x8x3, incline db 22.5x10x3, ' +
        'dips bw 12x3" where the pattern is weight×reps×sets and "bw" means bodyweight. ' +
        '"bench same" repeats last bench, "bench +2.5" adds 2.5kg to last bench, "same" alone repeats the whole ' +
        'last session, "undo" removes today\'s session. Convert natural phrasing first: "3 sets of 8 at 60" → "60x8x3".',
        { input: z.string().describe('Workout text in /gym syntax') },
        async ({ input }) => record(logGymInput(input)),
      ),
      tool(
        'log_weight',
        'Log body weight in kg (one entry per day, overwrites same-day).',
        { kg: z.number().min(30).max(200) },
        async ({ kg }) => {
          const db = useDB()
          db.insert(schema.weightLogs)
            .values({ date: todayLocal(), grams: Math.round(kg * 1000) })
            .onConflictDoUpdate({ target: schema.weightLogs.date, set: { grams: Math.round(kg * 1000) } })
            .run()
          const prev = db.select().from(schema.weightLogs).orderBy(desc(schema.weightLogs.date)).limit(2).all()[1]
          const trend = prev ? ` (prev ${(prev.grams / 1000).toFixed(1)} on ${prev.date})` : ''
          return record(`⚖️ ${kg} kg logged${trend}`)
        },
      ),
      tool(
        'log_expenses',
        'Log one or more expenses in a single call — put every expense from the message in `items`. ' +
        'You choose each category (guide in the system prompt). Amounts in major currency units (e.g. 12.50). ' +
        'Set date (YYYY-MM-DD) only for past days; omit it for today.',
        {
          items: z.array(z.object({
            amount: z.number().positive(),
            description: z.string().min(1),
            category: z.enum(EXPENSE_CATS),
            date: z.string().regex(DATE_RE).optional().describe('Past day only, YYYY-MM-DD; omit for today'),
            from_bank_sms: z.boolean().optional().describe('true when the item was read from a forwarded bank debit SMS'),
          })).min(1),
        },
        async ({ items }) => {
          // Validate every date before writing anything, so a bad year can't leave a half-logged batch.
          const problems = items.flatMap((it, i) => {
            const p = it.date ? dateProblem(it.date) : null
            return p ? [`item ${i + 1} (${it.description}): ${p}`] : []
          })
          if (problems.length) return text(`Error — nothing was logged. Fix these and resend the whole batch:\n${problems.join('\n')}`)

          const lines: string[] = []
          const touched = new Set<ExpenseCategory>()
          for (const it of items) {
            const { line } = logExpense({
              date: it.date,
              amountMinor: Math.round(it.amount * 100),
              category: it.category,
              description: it.description,
              loggedVia: it.from_bank_sms ? 'sms' : 'telegram',
            })
            lines.push(`✅ ${line}${it.date ? ` (${it.date})` : ''}`)
            touched.add(it.category)
          }
          const budget = [...touched].map(budgetStatusLine)
          return record([...lines, ...budget].join('\n'))
        },
      ),
      tool(
        'update_expense',
        'Fix an existing expense by id — find the id with query_db first. Only the fields you pass change.',
        {
          id: z.number().int().positive(),
          category: z.enum(EXPENSE_CATS).optional(),
          description: z.string().min(1).optional(),
          amount: z.number().positive().optional(),
          date: z.string().regex(DATE_RE).optional(),
        },
        async ({ id, category, description, amount, date }) => {
          if (date) {
            const p = dateProblem(date)
            if (p) return text(`Error: ${p}`)
          }
          return record(updateExpense(id, {
            category,
            description,
            date,
            amountMinor: amount === undefined ? undefined : Math.round(amount * 100),
          }))
        },
      ),
      tool(
        'delete_expense',
        'Delete one expense by id — find the id with query_db first.',
        { id: z.number().int().positive() },
        async ({ id }) => record(deleteExpenseById(id)),
      ),
      tool(
        'undo_expense',
        'Delete the most recently logged expense (regardless of date). Use when the user says undo/remove the last expense.',
        {},
        async () => record(undoLastExpense()),
      ),
      tool(
        'query_db',
        'Run a read-only SQLite SELECT against the tracking database to answer questions or find row ids. ' +
        'Returns rows as JSON (max 200).',
        { sql: z.string().describe('A single SELECT or WITH statement') },
        async ({ sql }) => text(runReadonlyQuery(sql)),
      ),
    ],
  })
}

function systemPrompt(): string {
  const now = new Date()
  const date = now.toLocaleDateString('en-CA', { timeZone: TZ })
  const weekday = now.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long' })
  const guide = Object.entries(EXPENSE_CATEGORY_GUIDE).map(([k, v]) => `- ${k}: ${v}`).join('\n')
  return `You are the assistant inside a personal Telegram tracking bot. The owner free-types messages; you either LOG what they tell you using the log tools, or ANSWER questions using query_db. Never ask clarifying questions — make the best interpretation, act, and show what you did (everything is fixable with update_expense / delete_expense).

Now: ${weekday} ${date}, ${nowLocal()} (timezone ${TZ}).

LOGGING: one message may contain several things (a meal + a workout + expenses) — call one tool per kind. Put ALL expenses from the message into a single log_expenses call. Translate natural phrasing into each tool's canonical syntax before calling. "Undo"-type requests map to the matching tool's undo input. A list of amounts with descriptions is a list of expenses — log them as expenses only, not also as meals, unless the owner clearly describes what they ate.

BANK SMS: a forwarded bank/card debit alert (e.g. "Rs.250 debited from A/c XX0000 ... to VPA merchant@upi") is one expense — amount, merchant as the description, from_bank_sms true, categorized by what the merchant sells. OTPs, credits, refunds and balance alerts: log nothing and say so in one line.

EXPENSE CATEGORIES — you decide, pick the closest:
${guide}
Judge by what was bought, not by words in the description: "taxi to hotel" is local_transport, "hotel booking" is hotel.

DATES: today is ${date}. A day given without a year ("September 6", "14 aug", "yesterday") is the most recent past occurrence — the current year unless that would be in the future. Pass it as date on that item; omit date for today. The tool rejects future dates and dates over a year old.

FIXES: to change or remove a logged expense, first find its id with query_db (match on date, amount, description), then call update_expense or delete_expense with that id.

QUESTIONS: use query_db. Schema (SQLite):
- meal_logs(id, date 'YYYY-MM-DD', time 'HH:MM', category: junk|outside|protein|home, description)
- workout_logs(id, date, exercise lowercase text, weight INTEGER grams (NULL = bodyweight), reps, sets, raw)
- weight_logs(date PK, grams)
- expenses(id, date, amount INTEGER minor units, category, description, logged_via)
- budgets(category PK, cap minor units) — monthly caps
- block_logs(id, date, block_start 'HH:MM', activity, category, status: done|partial|skipped|pending, declaration, output, notes) — daily schedule tracking
- day_plans(id, date, track: work|learning|build|general, priority)
Units: amounts are stored in minor currency units (divide by 100 for ${CURRENCY.symbol}), weights in grams (divide by 1000 for kg). Weekly floors: gym ≥${MEAL_FLOORS.gymPerWeek} days, junk meals ≤${MEAL_FLOORS.junkPerWeek}.

REPLY STYLE: plain text only — no markdown, no asterisks, no headers. The bot prints every tool receipt itself, so after logging or fixing do NOT repeat what was logged; reply with at most one short line (a total, or an assumption you made), or nothing. For questions, lead with the number/answer; keep it under 10 lines.`
}

/** Free-text fall-through: send the message to Claude with the logging/query tools. */
export async function handleAssistant(ctx: Context): Promise<void> {
  const userText = ctx.message?.text?.trim()
  if (!userText) return

  if (!process.env.CLAUDE_CODE_OAUTH_TOKEN && !process.env.ANTHROPIC_API_KEY) {
    await ctx.reply('🧠 Assistant not configured (no Claude token). Use /meal, /gym, /expense, /weight — see /help.')
    return
  }

  // Telegram "typing…" lasts ~5s per send; refresh while Claude works.
  const chatId = ctx.chat!.id
  await ctx.api.sendChatAction(chatId, 'typing').catch(() => {})
  const typing = setInterval(() => {
    ctx.api.sendChatAction(chatId, 'typing').catch(() => {})
  }, 5000)

  const receipts: string[] = []
  try {
    let modelText = ''
    let finished = false
    for await (const message of query({
      prompt: userText,
      options: {
        model: process.env.ASSISTANT_MODEL || 'claude-sonnet-5',
        systemPrompt: systemPrompt(),
        mcpServers: { timebox: buildTools(receipts) },
        allowedTools: ['mcp__timebox__*'],
        tools: [], // no built-in tools — file/bash/web access stays off
        maxTurns: 30,
      },
    })) {
      if (message.type === 'result') {
        if (message.subtype === 'success') {
          finished = true
          modelText = message.result.trim()
        } else {
          console.error('assistant stopped early:', message.subtype)
        }
      }
    }

    const parts = [...receipts]
    if (modelText) parts.push(modelText)
    if (!finished) {
      parts.push(receipts.length
        ? '⚠️ Stopped before finishing — everything above is logged. Resend only what is missing.'
        : '🧠 No response — try /help commands.')
    }
    await replyLong(ctx, parts.join('\n').trim() || '🧠 No response — try /help commands.')
  } catch (err) {
    console.error('assistant error:', err)
    const logged = receipts.length ? `${receipts.join('\n')}\n` : ''
    await replyLong(ctx, `${logged}🧠 Assistant offline — log directly: /meal, /gym, /expense, /weight (see /help).`)
  } finally {
    clearInterval(typing)
  }
}
