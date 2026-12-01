import type { Context } from 'grammy'
import { useDB, schema } from '~/server/database'
import { gte, eq, desc } from 'drizzle-orm'
import { todayLocal, MEAL_FLOORS, fmtEntry } from '~/server/utils/health'
import { TZ } from '~/config/user-config'

const daysAgoLocal = (n: number) => {
  const d = new Date(Date.now() - n * 86400000)
  return d.toLocaleDateString('en-CA', { timeZone: TZ })
}

export async function healthCommand(ctx: Context) {
  const db = useDB()
  const today = todayLocal()
  const weekStart = daysAgoLocal(6) // rolling 7 days incl today

  const mealsToday = db.select().from(schema.mealLogs).where(eq(schema.mealLogs.date, today))
    .orderBy(schema.mealLogs.time).all()
  const junkToday = mealsToday.filter((m) => m.category === 'junk').length

  const gymToday = db.select().from(schema.workoutLogs).where(eq(schema.workoutLogs.date, today)).all()
  const setsToday = gymToday.reduce((s, r) => s + (r.sets ?? 0), 0)

  const weekMeals = db.select().from(schema.mealLogs).where(gte(schema.mealLogs.date, weekStart)).all()
  const junkWeek = weekMeals.filter((m) => m.category === 'junk').length
  const weekGym = db.select().from(schema.workoutLogs).where(gte(schema.workoutLogs.date, weekStart)).all()
  const gymDays = new Set(weekGym.map((r) => r.date)).size

  const weight = db.select().from(schema.weightLogs).orderBy(desc(schema.weightLogs.date)).limit(1).all()[0]

  const floor = (ok: boolean, near: boolean) => (ok ? (near ? '⚠️' : '✅') : '🚨')
  const gymMark = floor(gymDays >= MEAL_FLOORS.gymPerWeek, gymDays === MEAL_FLOORS.gymPerWeek)
  const junkMark = junkWeek > MEAL_FLOORS.junkPerWeek ? '🚨' : junkWeek === MEAL_FLOORS.junkPerWeek ? '⚠️' : '✅'

  const lines = [
    '🩺 <b>Health</b>',
    '',
    '<b>Today</b>',
    mealsToday.length
      ? mealsToday.map((m) => `${m.time} · ${m.category.toUpperCase()} · ${m.description}`).join('\n')
      : 'No meals logged',
    gymToday.length
      ? `🏋️ ${gymToday.map((r) => `${r.exercise} ${r.reps ? fmtEntry(r) : r.raw}`).join(' · ')} (${setsToday} sets)`
      : '🏋️ No workout logged',
    '',
    '<b>Last 7 days</b>',
    `${gymMark} Workouts: ${gymDays}/${MEAL_FLOORS.gymPerWeek} days`,
    `${junkMark} Junk meals: ${junkWeek}/${MEAL_FLOORS.junkPerWeek} allowed`,
    weight ? `⚖️ Weight: ${(weight.grams / 1000).toFixed(1)} kg (${weight.date})` : '⚖️ No weight logged — /weight 70.5',
  ]
  await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' })
}
