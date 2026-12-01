// Charter logic — the rules themselves live in config/life-content.ts.
import { CHARTER, type CharterRule } from '~/config/life-content'

export { CHARTER }
export type { CharterRule }

/**
 * Rule of the day — deterministic based on date.
 * Rotation is even across the year.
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
