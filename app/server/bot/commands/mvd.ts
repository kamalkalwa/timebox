import type { Context } from 'grammy'

export async function mvdCommand(ctx: Context) {
  const msg = `✅ <b>Minimum Viable Day</b>

Even on your worst day, do these:

☐ Workout (20+ min)
☐ Learning: 2 hours minimum
☐ Work: Show up, standup, 1 deliverable
☐ Log expenses
☐ 5 LinkedIn DMs or comments
☐ Anki review (10 min)
☐ Family dinner (present, no phone)
☐ Sleep by 11 PM

<i>Everything else is bonus. Hit these 8 and the day counts.</i>`

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
