import { TZ, MEAL_FLOORS } from '~/config/user-config'
import { MEAL_KEYWORDS } from '~/config/keywords'

export { MEAL_FLOORS }

export const todayLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })
export const nowLocal = () =>
  new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })

// ---------- meals ----------

export type MealCategory = 'junk' | 'outside' | 'protein' | 'home'

export function categorizeMeal(text: string): MealCategory {
  const lower = text.toLowerCase()
  for (const [cat, words] of MEAL_KEYWORDS) {
    if (words.some((w) => lower.includes(w))) return cat
  }
  return 'home'
}

const MEAL_CATS: MealCategory[] = ['junk', 'outside', 'protein', 'home']

/** One `/meal` message → one or more meals ("; " separated), each with optional
 *  `@time` and optional `category:` override. Raw description always preserved. */
export function parseMealInput(input: string): Array<{ time: string | null; category: MealCategory; description: string }> {
  return input
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      let time: string | null = null
      part = part
        .replace(/@\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i, (_, h, m, ap) => {
          let hh = parseInt(h, 10)
          if (ap?.toLowerCase() === 'pm' && hh < 12) hh += 12
          if (ap?.toLowerCase() === 'am' && hh === 12) hh = 0
          time = `${String(hh).padStart(2, '0')}:${m || '00'}`
          return ''
        })
        .trim()
      let category: MealCategory | null = null
      const catMatch = part.match(/^(\w+)\s*:\s*(.+)$/)
      if (catMatch && MEAL_CATS.includes(catMatch[1]!.toLowerCase() as MealCategory)) {
        category = catMatch[1]!.toLowerCase() as MealCategory
        part = catMatch[2]!.trim()
      }
      part = part.replace(/\s+/g, ' ')
      return { time, category: category ?? categorizeMeal(part), description: part }
    })
}

// ---------- workouts ----------

export type GymEntry = {
  exercise: string
  raw: string
  // parsed values; all null when unparseable (raw still stored)
  weight: number | null // grams; null with parsed=true means bodyweight
  reps: number | null
  sets: number | null
  parsed: boolean
  // relative forms resolved by the command layer against history:
  same?: boolean // "bench same"
  delta?: number // grams, from "bench +2.5" / "bench -5"
}

const NUM = /^\d+(?:\.\d+)?(?:kg)?$/i

/** Parse one comma-separated entry. Accepted shapes (case-insensitive, x or ×):
 *  "bench 60x8x3"   weight×reps×sets
 *  "bench 60 8x3"   / "bench 60kg 3x8"  — pair read as reps≥sets either way
 *  "dips bw x12x3"  / "dips bw 12x3"    — bodyweight
 *  "bench same"     / "bench +2.5"      — resolved from last session
 */
export function parseGymEntry(entry: string): GymEntry {
  const raw = entry.trim()
  const tokens = raw.split(/\s+/)
  const nameTokens: string[] = []
  let i = 0
  while (i < tokens.length) {
    const t = tokens[i]!.toLowerCase()
    if (NUM.test(t) || /[x×]/.test(t) || t === 'bw' || t === 'same' || /^[+-]\d+(\.\d+)?$/.test(t)) break
    nameTokens.push(t)
    i++
  }
  const exercise = nameTokens.join(' ')
  const rest = tokens.slice(i).join(' ').toLowerCase().replace(/×/g, 'x')
  const out: GymEntry = { exercise, raw, weight: null, reps: null, sets: null, parsed: false }
  if (!exercise) return out

  if (rest === 'same') return { ...out, parsed: true, same: true }
  const deltaMatch = rest.match(/^([+-]\d+(?:\.\d+)?)$/)
  if (deltaMatch) return { ...out, parsed: true, delta: Math.round(parseFloat(deltaMatch[1]!) * 1000) }

  const pair = (a: number, b: number) => (a >= b ? { reps: a, sets: b } : { reps: b, sets: a })

  let m = rest.match(/^(\d+(?:\.\d+)?)(?:kg)?\s*x\s*(\d+)\s*x\s*(\d+)$/) // 60x8x3 — written order
  if (m) return { ...out, parsed: true, weight: Math.round(parseFloat(m[1]!) * 1000), reps: +m[2]!, sets: +m[3]! }

  m = rest.match(/^(\d+(?:\.\d+)?)(?:kg)?\s+(\d+)\s*x\s*(\d+)$/) // 60 8x3 / 60kg 3x8
  if (m) return { ...out, parsed: true, weight: Math.round(parseFloat(m[1]!) * 1000), ...pair(+m[2]!, +m[3]!) }

  m = rest.match(/^bw\s*x?\s*(\d+)\s*x\s*(\d+)$/) // bw x12x3 / bw 12x3
  if (m) return { ...out, parsed: true, weight: null, ...pair(+m[1]!, +m[2]!) }

  m = rest.match(/^(\d+)\s*x\s*(\d+)$/) // 12x3 with no weight → bodyweight
  if (m) return { ...out, parsed: true, weight: null, ...pair(+m[1]!, +m[2]!) }

  return out // unparseable — stored raw, never lost
}

export const parseGymInput = (input: string): GymEntry[] =>
  input.split(',').map((e) => e.trim()).filter(Boolean).map(parseGymEntry)

export const fmtWeight = (grams: number | null) =>
  grams === null ? 'bw' : String(grams / 1000).replace(/\.0+$/, '')

export const fmtEntry = (e: { weight: number | null; reps: number | null; sets: number | null }) =>
  `${fmtWeight(e.weight)}×${e.reps}×${e.sets}`
