import type { ScheduleBlock } from '~/server/utils/schedule-config'
import type { ActivityCategory } from '~/server/utils/categories'

export interface EventOverrideInput {
  activity: string
  startTime: string        // HH:MM
  endTime: string          // HH:MM
  category: ActivityCategory
  shiftMin?: number        // minutes to shift subsequent blocks (default: auto-calculated)
  shiftDirection?: 'earlier' | 'later'
}

export interface EventOverrideResult {
  blocks: ScheduleBlock[]
  changes: ChangeEntry[]
  warnings: string[]
  errors: string[]
}

export interface ChangeEntry {
  type: 'truncated' | 'inserted' | 'shifted' | 'removed' | 'split'
  activity: string
  before?: string  // "HH:MM-HH:MM"
  after?: string   // "HH:MM-HH:MM"
  detail?: string
}

const FIXED_CATEGORIES: ActivityCategory[] = ['family', 'sleep']
const MIN_BLOCK_DURATION = 10 // minutes — anything shorter gets removed

function toMin(time: string): number {
  const parts = time.split(':').map(Number)
  return parts[0]! * 60 + parts[1]!
}

function toTime(min: number): string {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function blockEnd(block: ScheduleBlock): number {
  return toMin(block.startTime) + block.durationMin
}

function isFixed(block: ScheduleBlock): boolean {
  return FIXED_CATEGORIES.includes(block.category as ActivityCategory)
}

function formatRange(start: string, durationMin: number): string {
  const endTime = toTime(toMin(start) + durationMin)
  return `${start}-${endTime}`
}

/**
 * Insert an event into a schedule, splitting/truncating overlapping blocks
 * and shifting subsequent blocks to accommodate it.
 */
export function applyEventOverride(
  currentBlocks: ScheduleBlock[],
  event: EventOverrideInput,
): EventOverrideResult {
  const errors: string[] = []
  const warnings: string[] = []
  const changes: ChangeEntry[] = []

  const eventStart = toMin(event.startTime)
  const eventEnd = toMin(event.endTime)
  const eventDuration = eventEnd - eventStart

  // Basic validation
  if (eventEnd <= eventStart) {
    errors.push(`Event end time (${event.endTime}) must be after start time (${event.startTime})`)
    return { blocks: currentBlocks, changes, warnings, errors }
  }

  if (eventDuration < 5) {
    errors.push('Event must be at least 5 minutes')
    return { blocks: currentBlocks, changes, warnings, errors }
  }

  // Check if event overlaps any fixed block
  for (const block of currentBlocks) {
    if (!isFixed(block)) continue
    const bStart = toMin(block.startTime)
    const bEnd = blockEnd(block)
    if (eventStart < bEnd && eventEnd > bStart) {
      errors.push(`Event overlaps fixed block: ${block.activity} (${block.startTime}-${toTime(bEnd)})`)
      return { blocks: currentBlocks, changes, warnings, errors }
    }
  }

  // Find the first fixed block after the event — this is our wall
  let wallMin = 24 * 60
  for (const block of currentBlocks) {
    const bStart = toMin(block.startTime)
    if (isFixed(block) && bStart > eventStart) {
      wallMin = bStart
      break
    }
  }

  // Phase 1: Split the affected blocks and insert the event
  const result: ScheduleBlock[] = []
  let eventInserted = false

  for (const block of currentBlocks) {
    const bStart = toMin(block.startTime)
    const bEnd = blockEnd(block)

    // Block is entirely before the event — keep as-is
    if (bEnd <= eventStart) {
      result.push({ ...block })
      continue
    }

    // Block is entirely after the event region — handle in Phase 2
    if (bStart >= eventEnd) {
      // Insert the event before processing post-event blocks
      if (!eventInserted) {
        result.push({
          startTime: event.startTime,
          durationMin: eventDuration,
          activity: event.activity,
          category: event.category,
        })
        changes.push({
          type: 'inserted',
          activity: event.activity,
          after: formatRange(event.startTime, eventDuration),
        })
        eventInserted = true
      }
      result.push({ ...block })
      continue
    }

    // Block overlaps with the event — split/truncate
    if (isFixed(block)) {
      // Should not reach here due to the earlier check, but be safe
      result.push({ ...block })
      continue
    }

    // Before-portion: block starts before event
    if (bStart < eventStart) {
      const beforeDuration = eventStart - bStart
      if (beforeDuration >= MIN_BLOCK_DURATION) {
        result.push({
          ...block,
          durationMin: beforeDuration,
        })
        changes.push({
          type: 'truncated',
          activity: block.activity,
          before: formatRange(block.startTime, block.durationMin),
          after: formatRange(block.startTime, beforeDuration),
          detail: `${block.durationMin}m -> ${beforeDuration}m`,
        })
      } else {
        // Too small — extend backwards into the event? No, just warn and drop
        warnings.push(`${block.activity} before-portion (${beforeDuration}m) too short, removed`)
        changes.push({
          type: 'removed',
          activity: block.activity + ' (before-portion)',
          before: formatRange(block.startTime, beforeDuration),
          detail: `${beforeDuration}m < ${MIN_BLOCK_DURATION}m minimum`,
        })
      }
    }

    // Insert the event (once)
    if (!eventInserted) {
      result.push({
        startTime: event.startTime,
        durationMin: eventDuration,
        activity: event.activity,
        category: event.category,
      })
      changes.push({
        type: 'inserted',
        activity: event.activity,
        after: formatRange(event.startTime, eventDuration),
      })
      eventInserted = true
    }

    // After-portion: block extends past the event
    if (bEnd > eventEnd) {
      const afterDuration = bEnd - eventEnd
      if (afterDuration >= MIN_BLOCK_DURATION) {
        result.push({
          ...block,
          startTime: event.endTime,
          durationMin: afterDuration,
        })
        changes.push({
          type: 'split',
          activity: block.activity,
          after: formatRange(event.endTime, afterDuration),
          detail: `remainder ${afterDuration}m after event`,
        })
      } else {
        warnings.push(`${block.activity} after-portion (${afterDuration}m) too short, removed`)
        changes.push({
          type: 'removed',
          activity: block.activity + ' (after-portion)',
          before: formatRange(event.endTime, afterDuration),
          detail: `${afterDuration}m < ${MIN_BLOCK_DURATION}m minimum`,
        })
      }
    }
  }

  // If event goes past all blocks, insert at the end
  if (!eventInserted) {
    result.push({
      startTime: event.startTime,
      durationMin: eventDuration,
      activity: event.activity,
      category: event.category,
    })
    changes.push({
      type: 'inserted',
      activity: event.activity,
      after: formatRange(event.startTime, eventDuration),
    })
  }

  // Phase 2: Shift subsequent non-fixed blocks
  const shiftMin = event.shiftMin ?? 0
  const shiftDir = event.shiftDirection ?? 'earlier'

  if (shiftMin > 0) {
    for (let i = 0; i < result.length; i++) {
      const block = result[i]!
      const bStart = toMin(block.startTime)

      // Only shift blocks that start after the event
      if (bStart <= eventEnd) continue
      if (isFixed(block)) continue

      const originalStart = block.startTime
      let newStart: number

      if (shiftDir === 'earlier') {
        newStart = Math.max(bStart - shiftMin, eventEnd)
      } else {
        newStart = Math.min(bStart + shiftMin, wallMin - block.durationMin)
      }

      if (newStart !== bStart) {
        block.startTime = toTime(newStart)
        changes.push({
          type: 'shifted',
          activity: block.activity,
          before: formatRange(originalStart, block.durationMin),
          after: formatRange(block.startTime, block.durationMin),
          detail: `${shiftDir} by ${Math.abs(newStart - bStart)}m`,
        })
      }
    }
  }

  // Phase 3: Close gaps between consecutive non-fixed blocks after the event
  for (let i = 0; i < result.length - 1; i++) {
    const curr = result[i]!
    const next = result[i + 1]!
    const currEnd = blockEnd(curr)
    const nextStart = toMin(next.startTime)

    // Only close gaps after the event and before the wall
    if (currEnd < eventEnd) continue
    if (isFixed(next)) continue

    if (nextStart > currEnd && nextStart - currEnd >= 5) {
      // Gap exists — shift next block earlier to close it
      const gap = nextStart - currEnd
      const originalStart = next.startTime
      next.startTime = toTime(currEnd)

      // If this block wasn't already tracked as shifted, add a change
      const alreadyTracked = changes.some(
        c => c.type === 'shifted' && c.activity === next.activity,
      )
      if (!alreadyTracked) {
        changes.push({
          type: 'shifted',
          activity: next.activity,
          before: formatRange(originalStart, next.durationMin),
          after: formatRange(next.startTime, next.durationMin),
          detail: `closed ${gap}m gap`,
        })
      }
    }
  }

  // Phase 4: Clamp — truncate blocks that would overflow into the wall
  for (let i = 0; i < result.length; i++) {
    const block = result[i]!
    if (isFixed(block)) continue

    const bEnd = blockEnd(block)
    if (bEnd > wallMin) {
      const newDuration = wallMin - toMin(block.startTime)
      if (newDuration < MIN_BLOCK_DURATION) {
        warnings.push(`${block.activity} would overflow into fixed block, removed`)
        changes.push({
          type: 'removed',
          activity: block.activity,
          before: formatRange(block.startTime, block.durationMin),
          detail: 'overflows into fixed block',
        })
        result.splice(i, 1)
        i--
      } else {
        const originalDuration = block.durationMin
        block.durationMin = newDuration
        warnings.push(`${block.activity} truncated from ${originalDuration}m to ${newDuration}m (fixed block wall)`)
      }
    }
  }

  // Phase 5: Validate — no overlaps
  for (let i = 0; i < result.length - 1; i++) {
    const currEnd = blockEnd(result[i]!)
    const nextStart = toMin(result[i + 1]!.startTime)
    if (currEnd > nextStart) {
      errors.push(
        `Overlap detected: ${result[i]!.activity} ends at ${toTime(currEnd)} but ${result[i + 1]!.activity} starts at ${result[i + 1]!.startTime}`,
      )
    }
  }

  return { blocks: result, changes, warnings, errors }
}
