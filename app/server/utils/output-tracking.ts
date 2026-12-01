import type { ScheduleBlock } from '~/server/utils/schedule-config'

// Declaration blocks: every work + learning block, plus long personal blocks
// (personal project / backlog). Excludes family/meals/buffer/workout/admin
// (checklist, not output) and short personal blocks (Reading).
export function isDeclarationBlock(block: ScheduleBlock): boolean {
  if (block.category === 'work' || block.category === 'learning') return true
  if (block.category === 'personal' && block.durationMin >= 60) return true
  return false
}

export function trackOf(block: ScheduleBlock): string {
  if (block.category === 'learning') return 'learning'
  if (block.category === 'personal') return 'build'
  return 'work'
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Parse a plan reply: lines like "work: ship the export feature" / "learning: 20 practice problems".
// Anything that doesn't match a track prefix falls back to a single 'general' entry.
export function parsePlanReply(text: string): Array<{ track: string; priority: string }> {
  const entries: Array<{ track: string; priority: string }> = []
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(work|learning|build)\s*[:\-—]\s*(.+)$/i)
    if (m) entries.push({ track: m[1]!.toLowerCase(), priority: m[2]!.trim() })
  }
  if (entries.length === 0 && text.trim()) {
    entries.push({ track: 'general', priority: text.trim() })
  }
  return entries
}

// Strip leading emoji/symbols from a Telegram plain-text line, e.g.
// "📝 DECLARE — Work — Deep block" -> "DECLARE — Work — Deep block"
export function stripLeadingSymbols(s: string): string {
  return s.replace(/^[^\p{L}\p{N}]+/u, '')
}
