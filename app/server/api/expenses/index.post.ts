import { useDB, schema } from '~/server/database'
import { categorizeExpense } from '~/server/utils/categories'
import { TZ } from '~/config/user-config'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { amount, description, category, date, loggedVia } = body

  if (!amount || !description) {
    throw createError({ statusCode: 400, message: 'amount and description are required' })
  }

  const db = useDB()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })

  const result = db.insert(schema.expenses).values({
    date: date || today,
    amount: Math.round(Number(amount) * 100), // store in minor currency units (cents)
    category: category || categorizeExpense(description),
    description,
    loggedVia: loggedVia || 'web',
  }).returning().get()

  return result
})
