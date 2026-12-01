import type { Context } from 'grammy'
import { useDB, schema } from '~/server/database'
import { eq, ne, desc, and, lt } from 'drizzle-orm'
import { parseGymInput, fmtWeight, fmtEntry, todayLocal } from '~/server/utils/health'

type Row = typeof schema.workoutLogs.$inferSelect

function lastEntryFor(db: ReturnType<typeof useDB>, exercise: string, beforeDate: string): Row | undefined {
  return db.select().from(schema.workoutLogs)
    .where(and(eq(schema.workoutLogs.exercise, exercise), lt(schema.workoutLogs.date, beforeDate)))
    .orderBy(desc(schema.workoutLogs.date), desc(schema.workoutLogs.id)).limit(1).all()[0]
}

function lastSessionDate(db: ReturnType<typeof useDB>, excludeToday = true): string | undefined {
  const q = excludeToday
    ? db.select({ date: schema.workoutLogs.date }).from(schema.workoutLogs).where(ne(schema.workoutLogs.date, todayLocal()))
    : db.select({ date: schema.workoutLogs.date }).from(schema.workoutLogs)
  return q.orderBy(desc(schema.workoutLogs.date)).limit(1).all()[0]?.date
}

function sessionRows(db: ReturnType<typeof useDB>, date: string): Row[] {
  return db.select().from(schema.workoutLogs).where(eq(schema.workoutLogs.date, date))
    .orderBy(schema.workoutLogs.id).all()
}

const compareMark = (cur: { weight: number | null; reps: number | null }, prev?: Row) => {
  if (!prev || prev.weight === null || cur.weight === null) return ''
  if (cur.weight > prev.weight || (cur.weight === prev.weight && (cur.reps ?? 0) > (prev.reps ?? 0))) return ' ↑'
  if (cur.weight < prev.weight) return ' ↓'
  return ' ='
}

/** Shared by /gym and the assistant's log_gym tool — handles undo, same, and entry logging. */
export function logGymInput(input: string): string {
  const db = useDB()
  const today = todayLocal()

  if (input.toLowerCase() === 'undo') {
    const rows = sessionRows(db, today)
    if (!rows.length) return 'Nothing logged today.'
    db.delete(schema.workoutLogs).where(eq(schema.workoutLogs.date, today)).run()
    return `↩️ Removed today's session (${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}).`
  }

  if (input.toLowerCase() === 'same') {
    const date = lastSessionDate(db)
    if (!date) return 'No previous session to repeat.'
    const rows = sessionRows(db, date)
    for (const r of rows) {
      db.insert(schema.workoutLogs)
        .values({ date: today, exercise: r.exercise, weight: r.weight, reps: r.reps, sets: r.sets, raw: r.raw })
        .run()
    }
    return `🏋️ Repeated ${date}:\n${rows.map((r) => `${r.exercise} ${r.reps ? fmtEntry(r) : r.raw}`).join('\n')}`
  }

  const entries = parseGymInput(input)
  const lines: string[] = []
  for (const e of entries) {
    let { weight, reps, sets } = e
    const prev = lastEntryFor(db, e.exercise, today)
    if (e.same || e.delta !== undefined) {
      if (!prev || prev.reps === null) {
        lines.push(`⚠️ ${e.exercise}: no previous entry to base "${e.raw.split(/\s+/).pop()}" on — skipped`)
        continue
      }
      weight = e.delta !== undefined ? (prev.weight ?? 0) + e.delta : prev.weight
      reps = prev.reps
      sets = prev.sets
    }
    db.insert(schema.workoutLogs)
      .values({ date: today, exercise: e.exercise, weight, reps, sets, raw: e.raw })
      .run()
    if (!e.parsed) {
      lines.push(`📝 ${e.exercise || e.raw}: saved as written (couldn't parse numbers)`)
    } else {
      const cur = { weight, reps }
      const prevStr = prev?.reps ? ` (last: ${fmtEntry(prev)}, ${prev.date})` : ''
      lines.push(`${e.exercise} ${fmtEntry({ weight, reps, sets })}${compareMark(cur, prev)}${prevStr}`)
    }
  }
  const total = sessionRows(db, today).reduce((s, r) => s + (r.sets ?? 0), 0)
  return `🏋️ ${lines.join('\n')}\nToday: ${total} sets`
}

export async function gymCommand(ctx: Context) {
  const input = (ctx.message?.text || '').replace(/^\/gym\b/, '').trim()
  const db = useDB()
  const today = todayLocal()

  // /gym — show previous session
  if (!input) {
    const date = lastSessionDate(db, false)
    if (!date) {
      await ctx.reply(
        'No workouts logged yet.\n' +
        'Usage: /gym bench 60x8x3, dips bw x12x3\n' +
        'Shortcuts: /gym same · /gym bench +2.5 · /gym bench (history) · /gym undo',
      )
      return
    }
    const rows = sessionRows(db, date)
    await ctx.reply(`🏋️ ${date}\n${rows.map((r) => `${r.exercise} ${r.reps ? fmtEntry(r) : r.raw}`).join('\n')}`)
    return
  }

  // undo / same — shared logging paths (must run before the history check below,
  // which would otherwise swallow these digit-less inputs)
  if (['undo', 'same'].includes(input.toLowerCase())) {
    await ctx.reply(logGymInput(input))
    return
  }

  // /gym bench — history for one exercise (no digits, single known exercise)
  if (!/\d/.test(input) && !input.includes(',')) {
    const name = input.toLowerCase()
    const hist = db.select().from(schema.workoutLogs).where(eq(schema.workoutLogs.exercise, name))
      .orderBy(desc(schema.workoutLogs.date), desc(schema.workoutLogs.id)).limit(8).all()
    if (hist.length) {
      const best = hist.reduce((a, b) => ((b.weight ?? -1) > (a.weight ?? -1) ? b : a))
      await ctx.reply(
        `📈 ${name}\n${hist.map((r) => `${r.date}  ${r.reps ? fmtEntry(r) : r.raw}`).join('\n')}\n` +
        `Best: ${best.reps ? fmtEntry(best) : best.raw} (${best.date})`,
      )
      return
    }
    // fall through: might be an exercise being logged with a typo — show usage
    await ctx.reply(`No history for "${name}". Log it: /gym ${name} 60x8x3`)
    return
  }

  // Log entries
  await ctx.reply(logGymInput(input))
}
