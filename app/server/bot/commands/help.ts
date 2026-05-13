import type { Context } from 'grammy'

export async function helpCommand(ctx: Context) {
  const msg = `🤖 <b>timebox</b>

<b>Schedule:</b>
/today — Full schedule for today
/now — Current + next block
/timetable — Full week timetable (/tt)
/late &lt;HH:MM&gt; — Adjust today for late start
/override &lt;activity&gt; &lt;HH:MM&gt;-&lt;HH:MM&gt; — Insert event into today

<b>Logging:</b>
/log &lt;block#&gt; &lt;status&gt; — Mark block (done/partial/skipped)
/expense &lt;amt&gt; &lt;desc&gt; — Log expense

<b>Stats:</b>
/stats — Today's progress
/week — Weekly totals vs targets

<b>Mindset:</b>
/drop — What to cut when overwhelmed
/mvd — Minimum viable day checklist
/charter — The 40-rule Not-To-Do Charter + today's rule to defend

<b>Examples:</b>
<code>/expense 500 lunch</code>
<code>/log 3 done</code>
<code>/log 7 partial</code>
<code>/late 10:00</code>`

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
