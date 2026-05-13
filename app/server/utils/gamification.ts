// XP values per category (per completed block)
// Tune these to reflect what you care most about finishing.
const XP_PER_BLOCK: Record<string, number> = {
  work: 10,
  learning: 15,    // bias toward what compounds
  workout: 20,     // hard to do, high reward
  personal: 12,
  family: 5,
  admin: 5,
  meals: 2,
  buffer: 2,
  sleep: 0,
}

// Partial completion gets 60% XP
const PARTIAL_MULTIPLIER = 0.6

export function calculateXP(category: string, status: string): number {
  if (status === 'done') return XP_PER_BLOCK[category] || 5
  if (status === 'partial') return Math.round((XP_PER_BLOCK[category] || 5) * PARTIAL_MULTIPLIER)
  return 0
}

// Rolling consistency: days with at least 1 done block in last N days
export async function getRollingConsistency(days = 14): Promise<{ score: number; total: number; dates: Record<string, boolean> }> {
  const { useDB, schema } = await import('~/server/database')
  const { gte, eq } = await import('drizzle-orm')
  const db = useDB()

  const dates: Record<string, boolean> = {}
  const now = new Date()

  for (let i = 0; i < days; i++) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const dateStr = d.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
    dates[dateStr] = false
  }

  const startDate = Object.keys(dates).sort()[0]
  const logs = db.select().from(schema.blockLogs)
    .where(gte(schema.blockLogs.date, startDate))
    .all()

  for (const log of logs) {
    if ((log.status === 'done' || log.status === 'partial') && dates[log.date] !== undefined) {
      dates[log.date] = true
    }
  }

  const score = Object.values(dates).filter(Boolean).length
  return { score, total: days, dates }
}

// Lifetime XP from all block logs
export async function getLifetimeXP(): Promise<number> {
  const { useDB, schema } = await import('~/server/database')
  const db = useDB()

  const logs = db.select().from(schema.blockLogs).all()
  let xp = 0
  for (const log of logs) {
    xp += calculateXP(log.category, log.status)
  }
  return xp
}

// Today's XP
export async function getTodayXP(): Promise<number> {
  const { useDB, schema } = await import('~/server/database')
  const { eq } = await import('drizzle-orm')
  const db = useDB()

  const today = new Date().toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
  const logs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, today))
    .all()

  let xp = 0
  for (const log of logs) {
    xp += calculateXP(log.category, log.status)
  }
  return xp
}

// Weekly chain visualization
export async function getWeeklyChain(category?: string): Promise<string> {
  const { useDB, schema } = await import('~/server/database')
  const { gte, eq, and } = await import('drizzle-orm')
  const db = useDB()

  const now = new Date()
  const dayOfWeek = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))

  const dayLabels = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
  const chain: string[] = []

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    const dateStr = d.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })
    const today = now.toLocaleDateString('en-CA', { timeZone: process.env.TZ || 'UTC' })

    if (dateStr > today) {
      chain.push('·')
      continue
    }

    let logs
    if (category) {
      logs = db.select().from(schema.blockLogs)
        .where(and(
          eq(schema.blockLogs.date, dateStr),
          eq(schema.blockLogs.category, category),
          eq(schema.blockLogs.status, 'done'),
        )).all()
    } else {
      logs = db.select().from(schema.blockLogs)
        .where(and(
          eq(schema.blockLogs.date, dateStr),
          eq(schema.blockLogs.status, 'done'),
        )).all()
    }

    chain.push(logs.length > 0 ? '✓' : '✗')
  }

  return dayLabels.map((l, i) => `${l}`).join(' ') + '\n' + chain.join(' ')
}

// Variable celebration messages (1 in 5 chance)
const CELEBRATIONS = [
  (xp: number) => `The work is adding up. ${xp} XP lifetime.`,
  (xp: number) => `Consistent. Keep building.`,
  (xp: number) => `Your future self is going to thank you for this month.`,
  (xp: number) => `Every block done is a deposit. You can't lose what you've already banked.`,
  (xp: number) => `Most people plan. You execute.`,
]

export function maybeGetCelebration(lifetimeXP: number): string | null {
  if (Math.random() > 0.2) return null // 80% of the time, no celebration
  const msg = CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)]
  return msg(lifetimeXP)
}

// Level based on lifetime XP
export function getLevel(xp: number): { name: string; level: number; nextAt: number } {
  const levels = [
    { threshold: 0, name: 'Foundation' },
    { threshold: 500, name: 'Momentum' },
    { threshold: 1500, name: 'Discipline' },
    { threshold: 3000, name: 'Machine' },
    { threshold: 5000, name: 'Relentless' },
    { threshold: 8000, name: 'Elite' },
    { threshold: 12000, name: 'Master' },
  ]

  let current = levels[0]
  let next = levels[1]
  for (let i = levels.length - 1; i >= 0; i--) {
    if (xp >= levels[i].threshold) {
      current = levels[i]
      next = levels[i + 1] || levels[i]
      break
    }
  }

  return { name: current.name, level: levels.indexOf(current) + 1, nextAt: next.threshold }
}
