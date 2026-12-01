import type { Context } from 'grammy'
import { useDB, schema } from '~/server/database'
import { desc } from 'drizzle-orm'
import { todayLocal } from '~/server/utils/health'

export async function weightCommand(ctx: Context) {
  const input = (ctx.message?.text || '').replace(/^\/weight\b/, '').trim()
  const db = useDB()

  if (input) {
    const kg = parseFloat(input.replace(/kg$/i, ''))
    if (isNaN(kg) || kg < 30 || kg > 200) {
      await ctx.reply('Usage: /weight 70.5')
      return
    }
    db.insert(schema.weightLogs)
      .values({ date: todayLocal(), grams: Math.round(kg * 1000) })
      .onConflictDoUpdate({ target: schema.weightLogs.date, set: { grams: Math.round(kg * 1000) } })
      .run()
  }

  const rows = db.select().from(schema.weightLogs).orderBy(desc(schema.weightLogs.date)).limit(8).all()
  if (!rows.length) return void (await ctx.reply('No weight logged yet. /weight 70.5'))

  const kgOf = (g: number) => (g / 1000).toFixed(1)
  const latest = rows[0]!
  let trend = ''
  if (rows.length > 1) {
    const prev = rows[1]!
    const days = Math.max(1, (Date.parse(latest.date) - Date.parse(prev.date)) / 86400000)
    const deltaWk = ((latest.grams - prev.grams) / 1000 / days) * 7
    trend = ` (${deltaWk >= 0 ? '+' : ''}${deltaWk.toFixed(1)} kg/wk)`
  }
  await ctx.reply(
    `⚖️ ${kgOf(latest.grams)} kg${trend}\n` +
    rows.map((r) => `${r.date}  ${kgOf(r.grams)}`).join('\n'),
  )
}
