export type ActivityCategory =
  | 'work'
  | 'learning'
  | 'workout'
  | 'personal'
  | 'family'
  | 'admin'
  | 'meals'
  | 'buffer'
  | 'sleep'

export const CATEGORY_COLORS: Record<ActivityCategory, string> = {
  work: '#0891B2',
  learning: '#4F46E5',
  workout: '#059669',
  personal: '#7C3AED',
  family: '#EC4899',
  admin: '#8B5CF6',
  meals: '#F59E0B',
  buffer: '#6B7280',
  sleep: '#1F2937',
}

export const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  work: 'Work',
  learning: 'Learning',
  workout: 'Workout',
  personal: 'Personal/Build',
  family: 'Family',
  admin: 'Admin',
  meals: 'Meals',
  buffer: 'Buffer',
  sleep: 'Sleep',
}

export type ExpenseCategory =
  | 'food'
  | 'coffee'
  | 'shopping'
  | 'personal'
  | 'sim_phone'
  | 'subscription'
  | 'local_transport'
  | 'hotel'
  | 'flight'
  | 'attraction'
  | 'entertainment'
  | 'medical'
  | 'visa'
  | 'loan'
  | 'investment'
  | 'misc'

// Display labels used in ledger lines: "1,250 USD | SHOPPING | Running shoes"
export const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  food: 'FOOD',
  coffee: 'COFFEE',
  shopping: 'SHOPPING',
  personal: 'PERSONAL',
  sim_phone: 'SIM/PHONE',
  subscription: 'SUBSCRIPTION',
  local_transport: 'LOCAL TRANSPORT',
  hotel: 'HOTEL',
  flight: 'FLIGHT',
  attraction: 'ATTRACTION',
  entertainment: 'ENTERTAINMENT',
  medical: 'MEDICAL',
  visa: 'VISA',
  loan: 'LOAN',
  investment: 'INVESTMENT',
  misc: 'MISC',
}

// Keyword lists live in config/keywords.ts (fork-editable); re-exported here
// so existing importers keep working.
import { EXPENSE_KEYWORDS } from '~/config/keywords'
export { EXPENSE_KEYWORDS }

export function categorizeExpense(description: string): ExpenseCategory {
  const lower = ` ${description.toLowerCase()} `
  for (const [category, keywords] of Object.entries(EXPENSE_KEYWORDS)) {
    if (keywords.some(kw => lower.includes(kw))) {
      return category as ExpenseCategory
    }
  }
  return 'misc'
}

// Resolve user input like "sim/phone", "LOCAL TRANSPORT", "local_transport" to a slug
export function resolveExpenseCategory(input: string): ExpenseCategory | null {
  const norm = input.trim().toLowerCase().replace(/[\s/-]+/g, '_')
  const slugs = Object.keys(EXPENSE_LABELS) as ExpenseCategory[]
  return slugs.find(s => s === norm) ?? null
}
