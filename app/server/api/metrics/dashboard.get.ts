import { useDB, schema } from '~/server/database'
import { eq, gte, and, sql } from 'drizzle-orm'
import { getTodaySchedule, getCurrentBlock } from '~/server/utils/schedule-config'

export default defineEventHandler(async () => {
  const db = useDB()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
  const { dayType } = getTodaySchedule()
  const { current, next } = getCurrentBlock()

  // Today's block logs
  const todayLogs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, today))
    .all()

  const blocksDone = todayLogs.filter(l => l.status === 'done').length
  const blocksPartial = todayLogs.filter(l => l.status === 'partial').length

  // This week's Learning hours (Mon-Sun)
  const now = new Date()
  const dayOfWeek = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))
  const mondayStr = monday.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

  const weekLogs = db.select().from(schema.blockLogs)
    .where(and(
      gte(schema.blockLogs.date, mondayStr),
      eq(schema.blockLogs.category, 'learning'),
      eq(schema.blockLogs.status, 'done'),
    ))
    .all()

  const learningMinThisWeek = weekLogs.reduce((sum, l) => sum + (l.actualMin || l.plannedMin), 0)

  // This month's expenses
  const month = today.substring(0, 7)
  const monthExpenses = db.select({
    total: sql<number>`sum(${schema.expenses.amount})`,
  }).from(schema.expenses)
    .where(gte(schema.expenses.date, `${month}-01`))
    .get()

  // Streak: consecutive days with at least 1 block done
  let streak = 0
  const checkDate = new Date(now)
  while (true) {
    const dateStr = checkDate.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
    const dayLogs = db.select().from(schema.blockLogs)
      .where(and(
        eq(schema.blockLogs.date, dateStr),
        eq(schema.blockLogs.status, 'done'),
      ))
      .all()

    if (dayLogs.length === 0 && dateStr !== today) break
    if (dayLogs.length > 0) streak++
    checkDate.setDate(checkDate.getDate() - 1)
    if (streak > 365) break // safety
  }

  return {
    today: {
      date: today,
      dayType,
      blocksDone,
      blocksPartial,
      blocksTotal: getTodaySchedule().blocks.length,
      current,
      next,
    },
    learningHoursThisWeek: Math.round(learningMinThisWeek / 60 * 10) / 10,
    expensesThisMonth: (monthExpenses?.total || 0) / 100,
    streak,
  }
})
