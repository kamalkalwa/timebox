import type { Context } from 'grammy'
import { getDayType, SCHEDULES, DAY_TYPE_LABELS } from '~/server/utils/schedule-config'
import { generateLateSchedule } from '~/server/utils/late-schedule'
import { CAT_EMOJI, getEndTime } from '~/server/utils/format'
import { refreshBlockAlerts } from '~/server/bot/notifications/scheduler'
import { TZ } from '~/config/user-config'

export async function lateCommand(ctx: Context) {
  const text = ctx.message?.text || ''
  const args = text.split(/\s+/).slice(1)

  // Parse time argument
  let lateStart: string
  if (args.length > 0 && /^\d{1,2}(:\d{2})?$/.test(args[0])) {
    const parts = args[0].split(':')
    const h = parseInt(parts[0])
    const m = parts[1] ? parseInt(parts[1]) : 0
    lateStart = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  } else {
    // Default to the current local time
    const now = new Date()
    const nowLocal = new Date(now.toLocaleString('en-US', { timeZone: TZ }))
    lateStart = `${String(nowLocal.getHours()).padStart(2, '0')}:${String(nowLocal.getMinutes()).padStart(2, '0')}`
  }

  const today = new Date()
  const dayType = getDayType(today)
  const originalBlocks = SCHEDULES[dayType]
  const dateStr = today.toLocaleDateString('en-CA', { timeZone: TZ })

  // Generate new schedule
  const newBlocks = generateLateSchedule(lateStart, today)

  // Save override to DB
  const { useDB, schema } = await import('~/server/database')
  const { eq } = await import('drizzle-orm')
  const db = useDB()

  const existing = db.select().from(schema.scheduleOverrides)
    .where(eq(schema.scheduleOverrides.date, dateStr))
    .get()

  const overrideData = {
    date: dateStr,
    lateStart,
    blocks: JSON.stringify(newBlocks),
    createdAt: new Date().toISOString(),
  }

  if (existing) {
    db.update(schema.scheduleOverrides).set(overrideData)
      .where(eq(schema.scheduleOverrides.id, existing.id)).run()
  } else {
    db.insert(schema.scheduleOverrides).values(overrideData).run()
  }

  // Refresh bot notifications to match new late schedule
  refreshBlockAlerts()

  // Auto-mark missed blocks as skipped
  const [lateH, lateM] = lateStart.split(':').map(Number)
  const lateMin = lateH * 60 + lateM
  let skippedCount = 0

  for (const block of originalBlocks) {
    if (block.category === 'sleep' || block.category === 'buffer') continue
    const [bh, bm] = block.startTime.split(':').map(Number)
    const blockStart = bh * 60 + bm
    if (blockStart < lateMin) {
      // Check if not already logged
      const existingLog = db.select().from(schema.blockLogs)
        .where(eq(schema.blockLogs.date, dateStr))
        .all()
        .find(l => l.blockStart === block.startTime)

      if (!existingLog) {
        db.insert(schema.blockLogs).values({
          date: dateStr,
          blockStart: block.startTime,
          activity: block.activity,
          category: block.category,
          status: 'skipped',
          plannedMin: block.durationMin,
          notes: `Late start (${lateStart})`,
          loggedVia: 'telegram',
        }).run()
        skippedCount++
      }
    }
  }

  // Count what's in the new schedule
  const nonSleep = newBlocks.filter(b => b.category !== 'sleep')
  const workMin = nonSleep.filter(b => b.category === 'work').reduce((s, b) => s + b.durationMin, 0)
  const learningMin = nonSleep.filter(b => b.category === 'learning').reduce((s, b) => s + b.durationMin, 0)
  const workoutMin = nonSleep.filter(b => b.category === 'workout').reduce((s, b) => s + b.durationMin, 0)

  // Build response
  let msg = `<b>⏰ LATE START — ${lateStart}</b>\n`
  msg += `<code>${dateStr} · ${DAY_TYPE_LABELS[dayType]} (adjusted)</code>\n\n`

  if (skippedCount > 0) {
    msg += `<code>❌ ${skippedCount} block${skippedCount > 1 ? 's' : ''} auto-skipped</code>\n\n`
  }

  // Show new schedule
  for (let i = 0; i < nonSleep.length; i++) {
    const block = nonSleep[i]
    const endTime = getEndTime(block.startTime, block.durationMin)
    const emoji = CAT_EMOJI[block.category] || '▫️'
    const num = String(i + 1).padStart(2)
    msg += `<code>  ${num}. ${block.startTime}-${endTime}</code> ${emoji} ${block.activity}\n`
    if (block.details) {
      msg += `<code>        </code><i>${block.details}</i>\n`
    }
  }

  msg += `\n<code>┌─────────────────────┐\n`
  msg += `│ 💼 Work    ${((workMin / 60).toFixed(1) + 'h').padStart(6)} today │\n`
  msg += `│ 📚 Learn   ${((learningMin / 60).toFixed(1) + 'h').padStart(6)} today │\n`
  msg += `│ 💪 Workout ${(workoutMin + 'm').padStart(6)} today │\n`
  msg += `│ 📦 Blocks  ${String(nonSleep.length).padStart(6)} total │\n`
  msg += `└─────────────────────┘</code>`

  msg += `\n\nSchedule adjusted. /today and /now will use this.`

  await ctx.reply(msg, { parse_mode: 'HTML' })
}
