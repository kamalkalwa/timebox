import type { Context } from 'grammy'
import { useDB, schema } from '~/server/database'
import { eq, desc } from 'drizzle-orm'
import { parseMealInput, todayLocal, nowLocal } from '~/server/utils/health'

const CAT_LABEL = { junk: 'JUNK', outside: 'OUTSIDE', protein: 'PROTEIN', home: 'HOME' } as const

function todayMeals(db: ReturnType<typeof useDB>) {
  return db.select().from(schema.mealLogs).where(eq(schema.mealLogs.date, todayLocal()))
    .orderBy(schema.mealLogs.time).all()
}

/** Shared by /meal and the assistant's log_meal tool — same parse, same insert, same reply. */
export function logMealInput(input: string): string {
  const db = useDB()

  if (input.toLowerCase() === 'undo') {
    const last = db.select().from(schema.mealLogs).where(eq(schema.mealLogs.date, todayLocal()))
      .orderBy(desc(schema.mealLogs.id)).limit(1).all()[0]
    if (!last) return 'Nothing logged today.'
    db.delete(schema.mealLogs).where(eq(schema.mealLogs.id, last.id)).run()
    return `↩️ Removed: ${last.time} · ${CAT_LABEL[last.category as keyof typeof CAT_LABEL]} · ${last.description}`
  }

  const meals = parseMealInput(input)
  for (const m of meals) {
    db.insert(schema.mealLogs)
      .values({ date: todayLocal(), time: m.time || nowLocal(), category: m.category, description: m.description })
      .run()
  }

  const all = todayMeals(db)
  const junk = all.filter((m) => m.category === 'junk').length
  const lines = meals.map((m) => `✅ ${m.time || nowLocal()} · ${CAT_LABEL[m.category]} · ${m.description}`)
  return `${lines.join('\n')}\nMeal${all.length === 1 ? '' : 's'} today: ${all.length}${junk ? ` (${junk} junk)` : ''}`
}

export async function mealCommand(ctx: Context) {
  const input = (ctx.message?.text || '').replace(/^\/meal\b/, '').trim()

  if (!input) {
    await ctx.reply(
      'Usage: /meal <what you ate>\n' +
      'Examples:\n' +
      '/meal oatmeal and two eggs\n' +
      '/meal @9am eggs and toast\n' +
      '/meal eggs; rice and beans; pizza  (whole day, ; separated)\n' +
      '/meal junk: fries  (force category)\n' +
      '/meal undo  ·  /meals for today\'s list',
    )
    return
  }

  await ctx.reply(logMealInput(input))
}

export async function mealsCommand(ctx: Context) {
  const all = todayMeals(useDB())
  if (!all.length) return void (await ctx.reply('No meals logged today. /meal <what you ate>'))
  const junk = all.filter((m) => m.category === 'junk').length
  const lines = all.map((m) => `${m.time} · ${CAT_LABEL[m.category as keyof typeof CAT_LABEL]} · ${m.description}`)
  await ctx.reply(`🥗 Today\n${lines.join('\n')}\n— ${all.length} meal${all.length === 1 ? '' : 's'}${junk ? `, ${junk} junk` : ''}`)
}
