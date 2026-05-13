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
  loggedVia: text('logged_via').notNull().default('web'), // web | telegram
})

export const expenses = sqliteTable('expenses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  date: text('date').notNull(), // YYYY-MM-DD
  amount: integer('amount').notNull(), // stored as smallest currency unit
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
  totalExpenses: integer('total_expenses').notNull().default(0), // stored as smallest currency unit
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
