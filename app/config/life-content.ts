// ═══════════════════════════════════════════════════════════════════
// LIFE CONTENT — your personal operating rules.
// The content below is an example. Replace all three exports with your
// own material (or empty them — /charter, /mvd, /drop degrade gracefully
// on empty content).
// ═══════════════════════════════════════════════════════════════════

export interface CharterRule {
  id: number
  category: string
  rule: string
}

// The Not-To-Do Charter: rules you keep yourself accountable to. The bot
// serves one rule per day via /charter and the morning briefing. Write rules
// for YOUR failure modes — the discipline is writing the rule down and
// seeing it surfaced, not the specific words below.
export const CHARTER: CharterRule[] = [
  // EXECUTION
  { id: 1, category: 'Execution', rule: "Don't hit snooze. Feet on the floor at wake time." },
  { id: 2, category: 'Execution', rule: "Don't check phone in the first hour. Mornings are for the work, not the feed." },
  { id: 3, category: 'Execution', rule: "Don't redesign the schedule. Run it for 30 days before any change." },
  { id: 4, category: 'Execution', rule: "Don't let blocks spill. The next block loses time, not this one." },
  { id: 5, category: 'Execution', rule: "Don't make scheduling decisions after 22:00. Judgment is cooked by then." },

  // DEEP WORK
  { id: 6, category: 'Deep Work', rule: "Don't open chat or email during deep work. Batch them in the admin block." },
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

  // MONEY
  { id: 16, category: 'Money', rule: "Don't buy anything non-essential the same day you want it. 24h rule." },
  { id: 17, category: 'Money', rule: "Don't skip the weekly numbers review — spend vs caps, savings, net worth." },

  // META
  { id: 18, category: 'Meta', rule: "Don't redesign when you should execute." },
  { id: 19, category: 'Meta', rule: "Don't seek novelty when consistency is what's working." },
  { id: 20, category: 'Meta', rule: "Don't trust memory. Numbers get written down." },
]

// /mvd — the bare-minimum day checklist (HTML, sent as-is)
export const MVD_MESSAGE = `✅ <b>Minimum Viable Day</b>

Even on your worst day, do these:

☐ Workout (20+ min)
☐ Learning: 1 hour minimum
☐ Work: show up, 1 deliverable
☐ Log expenses
☐ 10 minutes on your side project
☐ Time with family or friends (present, no phone)
☐ Sleep by 11 PM

<i>Everything else is bonus. Hit these 7 and the day counts.</i>`

// /drop — what to cut when overwhelmed (HTML, sent as-is)
export const DROP_MESSAGE = `🔻 <b>Drop Priority (if overwhelmed)</b>

<b>Drop LAST (protect these):</b>
1. Sleep — non-negotiable
2. Workout — daily energy
3. Learning blocks — long-term goal
4. Family time — relationships

<b>Drop FIRST (sacrifice these):</b>
1. Social media
2. Optional meetings
3. Buffer blocks (compress)
4. Non-critical admin

<b>MVD = Minimum Viable Day:</b>
Use /mvd to see the bare minimum checklist.`
