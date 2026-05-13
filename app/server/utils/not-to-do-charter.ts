// ═══════════════════════════════════════════════════════════════════
// THE NOT-TO-DO CHARTER — example
//
// A list of rules you keep yourself accountable to. Bot serves up one
// rule per day via /charter and the daily briefing.
//
// Customize this with rules specific to YOUR failure modes. The example
// below is a starting point — replace, add, or remove rules to fit
// your own day. The discipline is the act of writing the rule down
// AND seeing it surfaced, not the specific words below.
// ═══════════════════════════════════════════════════════════════════

export interface CharterRule {
  id: number
  category: string
  rule: string
}

export const CHARTER: CharterRule[] = [
  // EXECUTION
  { id: 1, category: 'Execution', rule: "Don't hit snooze. Feet on the floor at wake time." },
  { id: 2, category: 'Execution', rule: "Don't check phone in the first hour. Mornings are for the work, not the feed." },
  { id: 3, category: 'Execution', rule: "Don't redesign the schedule. Run it for 30 days before any change." },
  { id: 4, category: 'Execution', rule: "Don't let blocks spill. The next block loses time, not this one." },
  { id: 5, category: 'Execution', rule: "Don't make scheduling decisions after 22:00. Judgment is cooked by then." },

  // DEEP WORK
  { id: 6, category: 'Deep Work', rule: "Don't open Slack or email during deep work. Batch in the admin block." },
  { id: 7, category: 'Deep Work', rule: "Don't multitask in your hardest block. One task, declared at start." },
  { id: 8, category: 'Deep Work', rule: "Don't switch tasks mid-block. Note the impulse, finish the block, then act." },

  // LEARNING
  { id: 9, category: 'Learning', rule: "Don't study on bed, couch, or kitchen table. Desk only." },
  { id: 10, category: 'Learning', rule: "Don't keep phone in the room during learning blocks." },
  { id: 11, category: 'Learning', rule: "Don't re-read passively. If you haven't written it or said it, you don't know it." },

  // HEALTH
  { id: 12, category: 'Health', rule: "Don't drink caffeine after noon. Half-life is six hours." },
  { id: 13, category: 'Health', rule: "Don't charge phone in the bedroom." },
  { id: 14, category: 'Health', rule: "Don't trade sleep for any block. Below 7 hours, everything degrades." },
  { id: 15, category: 'Health', rule: "Don't eat heavy after 20:30. Sleep degrades." },

  // META
  { id: 16, category: 'Meta', rule: "Don't redesign when you should execute." },
  { id: 17, category: 'Meta', rule: "Don't watch productivity content. Be productive instead." },
  { id: 18, category: 'Meta', rule: "Don't seek novelty when consistency is what's working." },
  { id: 19, category: 'Meta', rule: "Don't trust memory. Numbers get written down." },
  { id: 20, category: 'Meta', rule: "Don't skip the end-of-block check-in. The asking is the discipline." },
]

/**
 * Rule of the day — deterministic based on date.
 */
export function getRuleOfTheDay(date: Date = new Date()): CharterRule {
  const dayOfYear = Math.floor(
    (date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86400000
  )
  return CHARTER[dayOfYear % CHARTER.length]
}

export function formatCharter(): string {
  const byCategory: Record<string, CharterRule[]> = {}
  for (const r of CHARTER) {
    if (!byCategory[r.category]) byCategory[r.category] = []
    byCategory[r.category].push(r)
  }

  let out = '📋 <b>THE NOT-TO-DO CHARTER</b>\n\n'
  for (const [cat, rules] of Object.entries(byCategory)) {
    out += `<b>${cat.toUpperCase()}</b>\n`
    for (const r of rules) {
      out += `${r.id}. ${r.rule}\n`
    }
    out += '\n'
  }
  return out
}
