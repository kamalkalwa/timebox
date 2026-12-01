// ═══════════════════════════════════════════════════════════════════
// KEYWORDS — auto-categorization word lists for meals and expenses.
// These are short examples. Swap in the words that appear in YOUR meals
// and bank feed (local dishes, merchants, apps you pay through).
// ═══════════════════════════════════════════════════════════════════
import type { MealCategory } from '~/server/utils/health'
import type { ExpenseCategory } from '~/server/utils/categories'

// Ordered: first match wins — junk beats protein ("chocolate protein bar" is junk)
export const MEAL_KEYWORDS: Array<[MealCategory, string[]]> = [
  ['junk', ['pizza', 'burger', 'fries', 'chips', 'soda', 'cola', 'chocolate', 'ice cream', 'cake', 'pastry', 'donut', 'cookie', 'candy', 'instant noodle']],
  ['outside', ['restaurant', 'takeout', 'take-out', 'delivery', 'ordered', 'order in', 'cafe', 'diner', 'food truck']],
  ['protein', ['egg', 'chicken', 'fish', 'tuna', 'beef', 'turkey', 'tofu', 'paneer', 'lentil', 'beans', 'whey', 'protein', 'yogurt', 'greek', 'cottage cheese', 'milk']],
]

// Order matters: earlier categories win on keyword collision (coffee before food,
// loan/investment before misc). Descriptions are matched with a space on each
// side, so a leading space (' bus') makes a keyword match at word start only.
export const EXPENSE_KEYWORDS: Record<ExpenseCategory, string[]> = {
  loan: [' emi', 'loan', 'installment', 'mortgage'],
  investment: ['mutual fund', 'index fund', ' etf', 'stocks', 'brokerage', 'retirement', 'savings deposit'],
  visa: ['visa', 'passport'],
  medical: ['medicine', 'medical', 'hospital', 'physio', 'pharmacy', 'doctor', 'dentist', 'therapy'],
  flight: ['flight', 'airline', 'airways', 'airfare'],
  hotel: ['hotel', 'resort', 'hostel', 'airbnb'],
  attraction: ['museum', 'tour', 'admission', 'entry ticket'],
  coffee: ['coffee', 'cafe', 'café', 'cappuccino', 'latte', 'smoothie', 'juice'],
  food: ['lunch', 'dinner', 'breakfast', 'snack', 'restaurant', 'takeout', 'delivery', 'pizza', 'burger', ' tea', 'milk', 'bakery', 'protein', 'whey', 'supplement'],
  shopping: ['amazon', 'grocery', 'groceries', 'supermarket', 'clothes', 'clothing', 'shirt', 't-shirt', 'shoes', 'sneakers', 'electronics', 'furniture', 'kitchen'],
  personal: ['haircut', 'salon', 'barber', ' spa ', 'grooming', 'gym'],
  sim_phone: ['recharge', 'sim card', 'wifi', 'broadband', 'internet bill', 'mobile bill', 'phone bill'],
  subscription: ['netflix', 'spotify', 'youtube', 'prime', 'chatgpt', 'claude', 'cursor', 'github', 'notion', 'subscription', 'icloud', 'domain'],
  local_transport: ['uber', 'lyft', 'taxi', ' cab', ' bus', ' train', 'metro', 'subway', 'fuel', 'petrol', 'gas station', 'parking', 'toll'],
  entertainment: ['movie', 'cinema', 'concert', 'theatre', 'theater', ' show'],
  misc: ['insurance', 'tax', 'fee'],
}

// One line per expense category, shown to Claude when it categorizes free-text
// expenses. The assistant picks the category itself — the keyword lists above are
// only used by /expense and the bank-SMS path, which have no model in the loop.
export const EXPENSE_CATEGORY_GUIDE: Record<ExpenseCategory, string> = {
  food: 'meals, snacks, restaurants, food delivery, tea, milk, and protein powder / shakes / supplements',
  coffee: 'coffee, cafés, juices, smoothies',
  shopping: 'groceries, clothes, footwear, gadgets, household items, gifts, online orders — but protein and supplements are food, not shopping',
  personal: 'haircut, salon, grooming, gym membership',
  sim_phone: 'mobile, wifi and broadband bills, recharges',
  subscription: 'software and media subscriptions, domains',
  local_transport: 'taxis, rideshares, buses, trains, fuel, parking, tolls, vehicle service and repair — a ride TO a hotel or restaurant is transport, not the destination',
  hotel: 'hotel, resort and short-stay bookings',
  flight: 'airfare',
  attraction: 'entry tickets and fees for sights, monuments, museums, tours',
  entertainment: 'movies, concerts, events',
  medical: 'doctors, medicines, hospital, physio',
  visa: 'visa and passport fees',
  loan: 'loan installments and EMIs',
  investment: 'investments, mutual funds, retirement accounts, deposits, property',
  misc: 'taxes, professional fees, insurance, anything that fits nowhere else',
}
