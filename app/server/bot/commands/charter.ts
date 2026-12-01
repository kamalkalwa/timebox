import type { Context } from 'grammy'
import { CHARTER, getRuleOfTheDay } from '~/server/utils/not-to-do-charter'

export async function charterCommand(ctx: Context) {
  const today = getRuleOfTheDay(new Date())

  // Group by category
  const byCategory: Record<string, typeof CHARTER> = {}
  for (const r of CHARTER) {
    if (!byCategory[r.category]) byCategory[r.category] = []
    byCategory[r.category].push(r)
  }

  let msg = `<b>📋 THE NOT-TO-DO CHARTER</b>\n`
  msg += `<i>Pre-mortem made actionable. ${CHARTER.length} rules built from real failure modes.</i>\n\n`
  msg += `<b>⚡ Today's rule to defend (#${today.id})</b>\n`
  msg += `<i>${today.rule}</i>\n\n`
  msg += `─────────────\n\n`

  for (const [cat, rules] of Object.entries(byCategory)) {
    msg += `<b>${cat.toUpperCase()}</b>\n`
    for (const r of rules) {
      msg += `<code>${String(r.id).padStart(2)}.</code> ${r.rule}\n`
    }
    msg += '\n'
  }

  // Telegram has a 4096 char limit
  if (msg.length > 4000) {
    const mid = Math.floor(msg.length / 2)
    const splitAt = msg.indexOf('\n\n', mid)
    const part1 = msg.slice(0, splitAt)
    const part2 = msg.slice(splitAt + 2)
    await ctx.reply(part1, { parse_mode: 'HTML' })
    await ctx.reply(part2, { parse_mode: 'HTML' })
  } else {
    await ctx.reply(msg, { parse_mode: 'HTML' })
  }
}
