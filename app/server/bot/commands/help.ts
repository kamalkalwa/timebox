import type { Context } from 'grammy'
import { APP_NAME } from '~/config/user-config'

export async function helpCommand(ctx: Context) {
  const msg = `🤖 <b>${APP_NAME} Bot</b>

<b>Just type naturally</b> — anything that isn't a command goes to Claude:
<i>"did bench 3 sets of 8 at 60, had a burger, 12 for the taxi"</i> → logged
<i>"how much did I spend on food this month?"</i> → answered

<b>Schedule:</b>
/today — Full schedule for today
/now — Current + next block
/timetable — Full week timetable (/tt)
/late &lt;HH:MM&gt; — Adjust today for late start
/override &lt;activity&gt; &lt;HH:MM&gt;-&lt;HH:MM&gt; — Insert event into today

<b>Logging:</b>
/log &lt;block#&gt; &lt;status&gt; — Mark block (done/partial/skipped)
/expense &lt;amt&gt; &lt;desc&gt; — Log expense
/expense today | 6 sep | month — View expenses by day
/budget — Month spend vs caps (/budget shopping 300 sets cap)

<b>Health:</b>
/meal &lt;what you ate&gt; — Log a meal (auto time + category)
/meals — Today's eating timeline
/gym &lt;entries&gt; — Log workout (weight×reps×sets)
/gym — Show last session (/gym bench = history, /gym same = repeat)
/weight 70.5 — Log weight (/weight = trend)
/health — Today + weekly floors

<b>Health examples:</b>
<code>/meal oatmeal and two eggs</code>
<code>/meal @9am eggs and toast</code>
<code>/meal eggs; rice and beans; pizza</code>
<code>/meal junk: fries</code>
<code>/meal undo</code>
<code>/gym bench 60x8x3, incline db 22.5x10x3, dips bw x12x3</code>
<code>/gym bench +2.5, ohp same</code>
<code>/gym undo</code>

<b>Stats:</b>
/stats — Today's progress
/week — Weekly totals vs targets

<b>Mindset:</b>
/drop — What to cut when overwhelmed
/mvd — Minimum viable day checklist
/charter — The Not-To-Do Charter + today's rule to defend

<b>Examples:</b>
<code>/expense 4.50 coffee</code>
<code>/log 3 done</code>
<code>/log 7 partial</code>
<code>/late 10:00</code>`

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
