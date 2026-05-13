import type { Context } from 'grammy'

export async function dropCommand(ctx: Context) {
  const msg = `🔻 <b>Drop Priority (if overwhelmed)</b>

<b>Drop LAST (protect these):</b>
1. Sleep (8h) — non-negotiable
2. Workout — daily energy
3. Learning blocks — career goal
4. Family time — relationships

<b>Drop FIRST (sacrifice these):</b>
1. Reddit/Twitter comments
2. Medium article
3. Extra LinkedIn DMs beyond 5
4. Buffer blocks (compress)
5. Non-critical work tasks (if AI handles them)

<b>MVD = Minimum Viable Day:</b>
Use /mvd to see the bare minimum checklist.`

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
