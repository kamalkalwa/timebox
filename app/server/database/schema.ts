import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core'

export const scheduleTemplates = sqliteTable('schedule_templates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dayType: text('day_type').notNull(), // weekday | sunday
  startTime: text('start_time').notNull(), // HH:MM
  durationMin: integer('duration_min').notNull(),
  activity: text('activity').notNull(),
  details: text('details'),
  category: text('category').notNull(),
  sortOrder: integer('sort_order').notNull(),
})

export const blockLogs = sqliteTable('block_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(), // YYYY-MM-DD
  blockStart: text('block_start').notNull(), // HH:MM
  activity: text('activity').notNull(),
  category: text('category').notNull(),
  status: text('status').notNull().default('pending'), // done | partial | skipped | pending
  plannedMin: integer('planned_min').notNull(),
  actualMin: integer('actual_min'),
  notes: text('notes'),
  declaration: text('declaration'), // stated at block start: the session's ONE deliverable
  output: text('output'), // stated at block end: what actually shipped
  loggedVia: text('logged_via').notNull().default('web'), // web | telegram
})

export const budgets = sqliteTable('budgets', {
  category: text('category').primaryKey(), // ExpenseCategory slug
  cap: integer('cap').notNull(), // monthly cap in minor currency units (cents)
})

export const dayPlans = sqliteTable('day_plans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(), // YYYY-MM-DD the plan is FOR
  track: text('track').notNull(), // work | learning | build | general
  priority: text('priority').notNull(),
})

export const mealLogs = sqliteTable('meal_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(), // YYYY-MM-DD
  time: text('time').notNull(), // HH:MM local time (TZ)
  category: text('category').notNull(), // protein | junk | outside | home
  description: text('description').notNull(),
})

export const workoutLogs = sqliteTable('workout_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(), // YYYY-MM-DD
  exercise: text('exercise').notNull(), // normalized lowercase
  weight: integer('weight'), // grams; null = bodyweight
  reps: integer('reps'),
  sets: integer('sets'),
  raw: text('raw').notNull(), // exactly what was typed — never lost to a parse bug
})

export const weightLogs = sqliteTable('weight_logs', {
  date: text('date').primaryKey(), // YYYY-MM-DD — one entry per day
  grams: integer('grams').notNull(),
})

export const expenses = sqliteTable('expenses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(), // YYYY-MM-DD
  amount: integer('amount').notNull(), // minor currency units (cents)
  category: text('category').notNull(),
  description: text('description').notNull(),
  loggedVia: text('logged_via').notNull().default('web'),
})

export const dailySummaries = sqliteTable('daily_summaries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull().unique(),
  learningHours: real('learning_hours').notNull().default(0),
  workHours: real('work_hours').notNull().default(0),
  workoutMin: integer('workout_min').notNull().default(0),
  contentMin: integer('content_min').notNull().default(0),
  blocksDone: integer('blocks_done').notNull().default(0),
  blocksTotal: integer('blocks_total').notNull().default(0),
  totalExpenses: integer('total_expenses').notNull().default(0), // minor currency units (cents)
})

export const scheduleOverrides = sqliteTable('schedule_overrides', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull().unique(), // YYYY-MM-DD
  lateStart: text('late_start').notNull(), // HH:MM — when user woke up
  blocks: text('blocks').notNull(), // JSON array of ScheduleBlock[]
  createdAt: text('created_at').notNull(),
})

export const monthlyMetrics = sqliteTable('monthly_metrics', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  month: text('month').notNull().unique(), // YYYY-MM
  income: integer('income').default(0),
  totalExpenses: integer('expenses').default(0),
  savings: integer('savings').default(0),
  loanPayments: integer('loan_payments').default(0),
  ccBalance: integer('cc_balance').default(0),
  loan: integer('loan').default(0),
  cash: integer('cash').default(0),
  liquidNw: integer('liquid_nw').default(0),
  totalNw: integer('total_nw').default(0),
  appsSent: integer('apps_sent').default(0),
  interviews: integer('interviews').default(0),
  linkedinFollowers: integer('linkedin_followers').default(0),
  newsletterSubs: integer('newsletter_subs').default(0),
  learningHours: real('learning_hours').default(0),
  workoutSessions: integer('workout_sessions').default(0),
})
