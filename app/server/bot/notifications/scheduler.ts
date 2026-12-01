import cron from 'node-cron'
import { sendMessage } from '~/server/bot'
import { getDayType, SCHEDULES, DAY_TYPE_LABELS } from '~/server/utils/schedule-config'
import type { ScheduleBlock } from '~/server/utils/schedule-config'
import { CAT_EMOJI, getEndTime, formatWeekTimetable, formatDayFull } from '~/server/utils/format'
import { getRuleOfTheDay } from '~/server/utils/not-to-do-charter'
import { TZ, NUM_LOCALE, CURRENCY, WEEKLY_TARGETS } from '~/config/user-config'

const jobs: cron.ScheduledTask[] = []
const blockAlertJobs: cron.ScheduledTask[] = []
let activeChatId: string | null = null

function progressBar(done: number, total: number, width = 10): string {
  if (total === 0) return '░'.repeat(width)
  const pct = Math.min(done / total, 1)
  const filled = Math.round(pct * width)
  return '█'.repeat(filled) + '░'.repeat(width - filled) + ` ${Math.round(pct * 100)}%`
}

export function startScheduler(chatId: string) {
  activeChatId = chatId
  clearJobs()

  const cronOpts = { timezone: TZ, recoverMissedExecutions: true } as any

  // ── Monday morning: full week timetable (6:15 AM) ──
  jobs.push(cron.schedule('15 6 * * 1', () => sendWeeklyTimetable(chatId), cronOpts))

  // ── Daily morning briefing with full schedule (6:30 AM) ──
  jobs.push(cron.schedule('30 6 * * *', () => sendMorningBriefing(chatId), cronOpts))

  // ── Daily summary (10:30 PM) ──
  jobs.push(cron.schedule('30 22 * * *', () => sendDailySummary(chatId), cronOpts))

  // ── Weekly stats review (Sunday 8:30 PM) ──
  jobs.push(cron.schedule('30 20 * * 0', () => sendWeeklyStats(chatId), cronOpts))

  // ── Block transitions + 5-min pre-alerts for ALL blocks ──
  scheduleBlockAlerts(chatId)

  // ── Reschedule block alerts at midnight ──
  jobs.push(cron.schedule('0 0 * * *', () => {
    scheduleBlockAlerts(chatId)
  }, cronOpts))

  console.log(`Scheduler started with ${jobs.length} jobs for chat ${chatId}`)
}

function clearJobs() {
  for (const job of jobs) job.stop()
  jobs.length = 0
}

async function scheduleBlockAlerts(chatId: string) {
  // Clear old block alert jobs before rescheduling
  for (const job of blockAlertJobs) job.stop()
  blockAlertJobs.length = 0

  // Use override schedule if /late was used today
  let blocks: ScheduleBlock[]
  try {
    const { getTodayEffectiveSchedule } = await import('~/server/utils/late-schedule')
    const effective = await getTodayEffectiveSchedule()
    blocks = effective.blocks
  } catch {
    const dayType = getDayType(new Date())
    blocks = SCHEDULES[dayType]
  }

  const now = new Date()
  const nowLocal = new Date(now.toLocaleString('en-US', { timeZone: TZ }))
  const currentMin = nowLocal.getHours() * 60 + nowLocal.getMinutes()

  for (const block of blocks) {
    if (block.category === 'sleep') continue

    const [h, m] = block.startTime.split(':').map(Number)
    const blockMin = h * 60 + m

    // ── 5 minutes BEFORE every block ──
    const alertMin = blockMin - 5
    if (alertMin > currentMin && alertMin >= 0) {
      const alertH = Math.floor(alertMin / 60)
      const alertM = alertMin % 60
      const emoji = CAT_EMOJI[block.category] || '▫️'

      const job = cron.schedule(`${alertM} ${alertH} * * *`, () => {
        let msg = `${emoji} <b>${block.activity} in 5 min</b>\n`
        msg += `<code>${block.startTime} → ${getEndTime(block.startTime, block.durationMin)}  (${block.durationMin}m)</code>`
        if (block.details) {
          msg += `\n<i>${block.details}</i>`
        }
        if (block.category === 'learning') {
          msg += `\n\n📵 Phone off. Deep work.`
        }
        sendMessage(chatId, msg)
      }, { timezone: TZ, recoverMissedExecutions: true } as any)
      blockAlertJobs.push(job)
    }

    // End-of-block prompts are owned by the Python service (scripts/scheduler.py),
    // which polls /api/notifications/due-now. The Node cron here misses executions
    // on Fly, and double-firing produced duplicate prompts.
  }
}

/** Re-schedule block alerts after /late override or manual reorder */
export function refreshBlockAlerts(chatId?: string) {
  const id = chatId || activeChatId
  if (id) scheduleBlockAlerts(id)
}

// ── Monday morning: send full week timetable ──
function sendWeeklyTimetable(chatId: string) {
  const parts = formatWeekTimetable()
  for (const part of parts) {
    sendMessage(chatId, part)
  }
}

// ── Daily morning: full day schedule + stats ──
async function sendMorningBriefing(chatId: string) {
  const dayType = getDayType(new Date())
  const blocks = SCHEDULES[dayType]
  const learningMin = blocks.filter(b => b.category === 'learning').reduce((s, b) => s + b.durationMin, 0)
  const workMin = blocks.filter(b => b.category === 'work').reduce((s, b) => s + b.durationMin, 0)
  const personalMin = blocks.filter(b => b.category === 'personal').reduce((s, b) => s + b.durationMin, 0)
  const workoutBlock = blocks.find(b => b.category === 'workout')

  // Get streak
  const { useDB, schema } = await import('~/server/database')
  const { eq, and } = await import('drizzle-orm')
  const db = useDB()
  let streak = 0
  const checkDate = new Date()
  checkDate.setDate(checkDate.getDate() - 1)
  while (streak < 365) {
    const dateStr = checkDate.toLocaleDateString('en-CA', { timeZone: TZ })
    const dayLogs = db.select().from(schema.blockLogs)
      .where(and(eq(schema.blockLogs.date, dateStr), eq(schema.blockLogs.status, 'done')))
      .all()
    if (dayLogs.length === 0) break
    streak++
    checkDate.setDate(checkDate.getDate() - 1)
  }

  // Charter rule for today
  const rule = getRuleOfTheDay(new Date())

  // Part 1: Summary card
  let msg = `<b>☀️ ${DAY_TYPE_LABELS[dayType]}</b>\n\n`
  msg += `<code>┌─────────────────────┐\n`
  msg += `│ 📚 Learn   ${String((learningMin / 60).toFixed(1) + 'h').padStart(6)} planned │\n`
  msg += `│ 💼 Work    ${String((workMin / 60).toFixed(1) + 'h').padStart(6)} planned │\n`
  msg += `│ 🛠 Build   ${String((personalMin / 60).toFixed(1) + 'h').padStart(6)} planned │\n`
  msg += `│ 💪 Workout ${workoutBlock ? workoutBlock.startTime.padStart(10) : '       N/A'} │\n`
  msg += `│ 📦 Blocks  ${String(blocks.length).padStart(6)} total  │\n`
  msg += `└─────────────────────┘</code>`

  // Learning structure reminder — block times derived from today's actual blocks
  const learningBlocks = blocks.filter((b) => b.category === 'learning')
  if (learningBlocks.length > 0) {
    const learningEnd = getEndTime(learningBlocks[learningBlocks.length - 1].startTime, learningBlocks[learningBlocks.length - 1].durationMin)
    msg += `\n\n<b>📚 Today's learning: ${learningBlocks[0].startTime}–${learningEnd}</b>\n`
    learningBlocks.forEach((b, i) => {
      msg += `Block ${i + 1} (${b.startTime}): ${i === 0 ? 'default NEW content' : 'default PRACTICE — problems/retrieval'}\n`
    })
    msg += `<i>Subject + mode is your call.</i>`
  }

  // Charter rule of the day
  msg += `\n\n<b>📋 Today's Charter rule (#${rule.id})</b>\n`
  msg += `<i>${rule.rule}</i>`

  if (streak > 0) {
    msg += `\n\n🔥 Streak: <b>${streak} day${streak > 1 ? 's' : ''}</b>`
    if (streak >= 7) msg += ' — keep it alive.'
  }

  sendMessage(chatId, msg)

  // Part 2: Full schedule (slight delay to keep order)
  setTimeout(() => {
    const fullSchedule = formatDayFull(new Date())
    sendMessage(chatId, fullSchedule + `\n<b>${blocks[0].startTime}</b> — ${blocks[0].activity}. Go.`)
  }, 1000)
}

// ── Nightly summary ──
async function sendDailySummary(chatId: string) {
  const { useDB, schema } = await import('~/server/database')
  const { eq } = await import('drizzle-orm')
  const db = useDB()

  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
  const logs = db.select().from(schema.blockLogs)
    .where(eq(schema.blockLogs.date, today))
    .all()

  const done = logs.filter(l => l.status === 'done').length
  const partial = logs.filter(l => l.status === 'partial').length
  const skipped = logs.filter(l => l.status === 'skipped').length
  const { getTodayEffectiveSchedule } = await import('~/server/utils/late-schedule')
  const { blocks } = await getTodayEffectiveSchedule()

  const catMin: Record<string, number> = {}
  for (const log of logs.filter(l => l.status === 'done' || l.status === 'partial')) {
    const min = log.actualMin || log.plannedMin
    catMin[log.category] = (catMin[log.category] || 0) + min
  }

  const learningMin = catMin['learning'] || 0
  const workMin = catMin['work'] || 0
  const workoutMin = catMin['workout'] || 0
  const personalMin = catMin['personal'] || 0

  const expenses = db.select().from(schema.expenses)
    .where(eq(schema.expenses.date, today))
    .all()
  const totalExp = expenses.reduce((s, e) => s + e.amount, 0) / 100

  // Save summary
  const summaryData = {
    date: today,
    learningHours: learningMin / 60,
    workHours: workMin / 60,
    workoutMin,
    contentMin: personalMin, // legacy field, now stores personal/build minutes
    blocksDone: done,
    blocksTotal: blocks.length,
    totalExpenses: Math.round(totalExp * 100),
  }

  const existing = db.select().from(schema.dailySummaries)
    .where(eq(schema.dailySummaries.date, today))
    .get()

  if (existing) {
    db.update(schema.dailySummaries).set(summaryData).where(eq(schema.dailySummaries.id, existing.id)).run()
  } else {
    db.insert(schema.dailySummaries).values(summaryData).run()
  }

  const score = blocks.length > 0 ? Math.round((done / blocks.length) * 100) : 0
  let grade = ''
  if (score >= 90) grade = 'S'
  else if (score >= 75) grade = 'A'
  else if (score >= 60) grade = 'B'
  else if (score >= 40) grade = 'C'
  else grade = 'D'

  let msg = `<b>🌙 END OF DAY</b>  <code>${today}</code>\n\n`
  msg += `<code>${progressBar(done, blocks.length, 14)}</code>\n\n`

  msg += `<code>┌──────────────────────┐\n`
  msg += `│ Grade          ${grade.padStart(5)} │\n`
  msg += `│ ✅ Done        ${String(done).padStart(5)} │\n`
  msg += `│ 🟡 Partial     ${String(partial).padStart(5)} │\n`
  msg += `│ ❌ Skipped     ${String(skipped).padStart(5)} │\n`
  msg += `├──────────────────────┤\n`
  msg += `│ 📚 Learn     ${((learningMin / 60).toFixed(1) + 'h').padStart(6)} │\n`
  msg += `│ 💼 Work      ${((workMin / 60).toFixed(1) + 'h').padStart(6)} │\n`
  msg += `│ 💪 Workout   ${(workoutMin + 'm').padStart(6)} │\n`
  msg += `│ 💰 Spent   ${CURRENCY.symbol}${String(Math.round(totalExp)).padStart(6)} │\n`
  msg += `└──────────────────────┘</code>`

  if (grade === 'S') msg += `\n\n<b>Perfect execution.</b> This is how compounding works.`
  else if (grade === 'A') msg += `\n\n<b>Strong day.</b> Consistency compounds.`
  else if (grade === 'B') msg += `\n\nDecent. But decent doesn't close the gap.`
  else msg += `\n\nBelow target. Tomorrow is a reset. Use /mvd.`

  sendMessage(chatId, msg)
}

// ── Sunday weekly stats ──
async function sendWeeklyStats(chatId: string) {
  const { useDB, schema } = await import('~/server/database')
  const { gte } = await import('drizzle-orm')
  const db = useDB()

  const now = new Date()
  const dayOfWeek = now.getDay()
  const monday = new Date(now)
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1))
  const mondayStr = monday.toLocaleDateString('en-CA', { timeZone: TZ })

  const summaries = db.select().from(schema.dailySummaries)
    .where(gte(schema.dailySummaries.date, mondayStr))
    .all()

  const totalLearning = summaries.reduce((s, d) => s + d.learningHours, 0)
  const totalWork = summaries.reduce((s, d) => s + d.workHours, 0)
  const totalWorkout = summaries.reduce((s, d) => s + d.workoutMin, 0)
  const totalPrep = summaries.reduce((s, d) => s + d.contentMin, 0) // legacy field, now stores personal/build minutes
  const totalBlocks = summaries.reduce((s, d) => s + d.blocksDone, 0)
  const totalBlocksPlanned = summaries.reduce((s, d) => s + d.blocksTotal, 0)
  const totalExpenses = summaries.reduce((s, d) => s + d.totalExpenses, 0) / 100
  const workoutDays = summaries.filter(d => d.workoutMin > 0).length

  let msg = `<b>📊 WEEKLY REPORT</b>\n<code>${mondayStr} → today</code>\n\n`

  msg += `<code>┌────────────────────────────┐\n`
  msg += `│ Category    Actual  Target │\n`
  msg += `├────────────────────────────┤\n`
  msg += `│ 📚 Learn   ${(totalLearning.toFixed(1) + 'h').padStart(6)}  ${(WEEKLY_TARGETS.learningHours + 'h').padStart(5)} │\n`
  msg += `│ 💼 Work    ${(totalWork.toFixed(1) + 'h').padStart(6)}  ${(WEEKLY_TARGETS.workHours + 'h').padStart(5)} │\n`
  msg += `│ 💪 Gym     ${(workoutDays + '/' + WEEKLY_TARGETS.gymDays).padStart(6)}  ${(WEEKLY_TARGETS.gymDays + '/' + WEEKLY_TARGETS.gymDays).padStart(5)} │\n`
  msg += `│ 🛠 Build   ${((totalPrep / 60).toFixed(1) + 'h').padStart(6)}  ${(WEEKLY_TARGETS.buildHours + 'h').padStart(5)} │\n`
  msg += `├────────────────────────────┤\n`
  msg += `│ 📦 Blocks  ${String(totalBlocks).padStart(4)}/${String(totalBlocksPlanned).padEnd(4)}       │\n`
  msg += `│ 💰 Spent   ${CURRENCY.symbol}${String(Math.round(totalExpenses)).padStart(6)}        │\n`
  msg += `└────────────────────────────┘</code>`

  msg += `\n\n`
  msg += `Learn <code>${progressBar(totalLearning, WEEKLY_TARGETS.learningHours)}</code>\n`
  msg += `Work  <code>${progressBar(totalWork, WEEKLY_TARGETS.workHours)}</code>\n`
  msg += `Build <code>${progressBar(totalPrep / 60, WEEKLY_TARGETS.buildHours)}</code>\n`
  msg += `Gym   <code>${progressBar(workoutDays, WEEKLY_TARGETS.gymDays)}</code>\n`

  const blockPct = totalBlocksPlanned > 0 ? Math.round(totalBlocks / totalBlocksPlanned * 100) : 0
  if (blockPct >= 80) msg += `\n<b>Strong week.</b> Keep compounding.`
  else if (blockPct >= 60) msg += `\nAbove average but not great. Tighten up.`
  else msg += `\nBelow 60% execution. Review what's breaking.`

  sendMessage(chatId, msg)
}

export function stopScheduler() {
  clearJobs()
  console.log('Scheduler stopped')
}
