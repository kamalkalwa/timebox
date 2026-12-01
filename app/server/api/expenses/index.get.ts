import { useDB, schema } from '~/server/database'
import { eq, desc, and, gte, lte } from 'drizzle-orm'
import { TZ } from '~/config/user-config'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const db = useDB()

  let q = db.select().from(schema.expenses).orderBy(desc(schema.expenses.date), desc(schema.expenses.id))

  if (query.date) {
    return q.where(eq(schema.expenses.date, query.date as string)).all()
  }

  if (query.from && query.to) {
    return q.where(and(
      gte(schema.expenses.date, query.from as string),
      lte(schema.expenses.date, query.to as string),
    )).all()
  }

  if (query.month) {
    const month = query.month as string // YYYY-MM
    return q.where(and(
      gte(schema.expenses.date, `${month}-01`),
      lte(schema.expenses.date, `${month}-31`),
    )).all()
  }

  // Default: last 30 days
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const from = thirtyDaysAgo.toLocaleDateString('en-CA', { timeZone: TZ })

  return q.where(gte(schema.expenses.date, from)).all()
})
