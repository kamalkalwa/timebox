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
  personal: 'Personal',
  family: 'Family',
  admin: 'Admin',
  meals: 'Meals',
  buffer: 'Buffer',
  sleep: 'Sleep',
}

export type ExpenseCategory =
  | 'food'
  | 'transport'
  | 'subscriptions'
  | 'shopping'
  | 'bills'
  | 'investments'
  | 'other'

export const EXPENSE_KEYWORDS: Record<ExpenseCategory, string[]> = {
  food: ['coffee', 'lunch', 'dinner', 'breakfast', 'snack', 'restaurant', 'tea', 'cafe'],
  transport: ['uber', 'taxi', 'fuel', 'metro', 'bus', 'parking', 'fare'],
  subscriptions: ['netflix', 'spotify', 'youtube', 'prime', 'chatgpt', 'cursor', 'github', 'notion'],
  shopping: ['amazon', 'clothes', 'shoes', 'electronics', 'phone'],
  bills: ['electricity', 'water', 'gas', 'wifi', 'internet', 'mobile', 'rent'],
  investments: ['mutual fund', 'investment', 'stocks', 'etf', 'index fund'],
  other: [],
}

export function categorizeExpense(description: string): ExpenseCategory {
  const lower = description.toLowerCase()
  for (const [category, keywords] of Object.entries(EXPENSE_KEYWORDS)) {
    if (keywords.some(kw => lower.includes(kw))) {
      return category as ExpenseCategory
    }
  }
  return 'other'
}
