<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">Calendar</h1>
      <div class="flex items-center gap-2">
        <button @click="changeMonth(-1)" class="btn-secondary text-sm">&lt;</button>
        <span class="text-lg font-medium w-40 text-center">{{ monthLabel }}</span>
        <button @click="changeMonth(1)" class="btn-secondary text-sm">&gt;</button>
      </div>
    </div>

    <!-- Day headers -->
    <div class="grid grid-cols-7 gap-1 mb-1">
      <div v-for="d in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']" :key="d"
        class="text-center text-xs text-gray-500 py-1">
        {{ d }}
      </div>
    </div>

    <!-- Calendar grid -->
    <div class="grid grid-cols-7 gap-1">
      <div v-for="(day, i) in calendarDays" :key="i">
        <NuxtLink
          v-if="day.date"
          :to="`/day/${day.date}`"
          class="card p-2 min-h-[80px] hover:border-indigo-600 transition-colors block"
          :class="{ 'border-indigo-500': day.isToday }"
        >
          <div class="flex items-center justify-between mb-1">
            <span class="text-sm" :class="day.isToday ? 'text-indigo-400 font-bold' : 'text-gray-400'">
              {{ day.day }}
            </span>
            <span class="badge" :class="dayTypeBadgeClass(day.dayType)">
              {{ dayTypeShort(day.dayType) }}
            </span>
          </div>
        </NuxtLink>
        <div v-else class="min-h-[80px]"></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { TZ } from '~/config/user-config'

const currentMonth = ref(new Date())
const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ })

const monthLabel = computed(() => {
  return currentMonth.value.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
})

function changeMonth(delta: number) {
  const d = new Date(currentMonth.value)
  d.setMonth(d.getMonth() + delta)
  currentMonth.value = d
}

// Day type for any date — v4: weekday (Mon-Sat) or sunday
function getDayTypeForDate(date: Date) {
  return date.getDay() === 0 ? 'sunday' : 'weekday'
}

function dayTypeShort(dt: string) {
  return dt === 'sunday' ? 'Su' : 'W'
}

function dayTypeBadgeClass(dt: string) {
  return dt === 'sunday'
    ? 'bg-pink-900 text-pink-300'
    : 'bg-emerald-900 text-emerald-300'
}

const calendarDays = computed(() => {
  const year = currentMonth.value.getFullYear()
  const month = currentMonth.value.getMonth()
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)

  // Monday = 0 offset
  let startOffset = firstDay.getDay() - 1
  if (startOffset < 0) startOffset = 6

  const days: any[] = []

  // Empty slots before month starts
  for (let i = 0; i < startOffset; i++) {
    days.push({ date: null })
  }

  // Days of the month
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const dateObj = new Date(year, month, d)
    const dateStr = dateObj.toLocaleDateString('en-CA')
    days.push({
      day: d,
      date: dateStr,
      dayType: getDayTypeForDate(dateObj),
      isToday: dateStr === today,
    })
  }

  return days
})
</script>
