<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">Dashboard</h1>

    <!-- Stat Cards -->
    <div class="grid grid-cols-4 gap-4 mb-6" v-if="dashboard">
      <StatCard
        title="Blocks Done"
        :value="`${dashboard.today.blocksDone}/${dashboard.today.blocksTotal}`"
        :subtitle="`${dashboard.today.blocksPartial} partial`"
        color="indigo"
      />
      <StatCard
        title="Learning This Week"
        :value="`${dashboard.learningHoursThisWeek}h`"
        :subtitle="`Target: ${WEEKLY_TARGETS.learningHours}h`"
        color="indigo"
      />
      <StatCard
        title="Expenses This Month"
        :value="`${CURRENCY.symbol}${Math.round(dashboard.expensesThisMonth).toLocaleString(NUM_LOCALE)}`"
        color="amber"
      />
      <StatCard
        title="Streak"
        :value="`${dashboard.streak} days`"
        color="emerald"
      />
    </div>

    <!-- Current Block -->
    <div class="card mb-6" v-if="dashboard?.today?.current">
      <h2 class="text-sm text-gray-400 mb-2">Now</h2>
      <div class="flex items-center gap-3">
        <div class="w-3 h-3 rounded-full bg-indigo-500 animate-pulse"></div>
        <div>
          <div class="font-semibold">{{ dashboard.today.current.activity }}</div>
          <div class="text-sm text-gray-400">
            {{ dashboard.today.current.startTime }} · {{ dashboard.today.current.durationMin }} min
            <span v-if="dashboard.today.current.details"> — {{ dashboard.today.current.details }}</span>
          </div>
        </div>
      </div>
      <div v-if="dashboard.today.next" class="mt-2 text-sm text-gray-500">
        Next: {{ dashboard.today.next.activity }} at {{ dashboard.today.next.startTime }}
      </div>
    </div>

    <!-- Today's Timeline -->
    <div class="card" v-if="schedule">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h2 class="text-lg font-semibold">Today — {{ schedule.dayType.replace(/_/g, ' ') }}</h2>
          <span v-if="schedule.isOverride && schedule.lateStart" class="text-xs text-amber-400">
            Late start {{ schedule.lateStart }}
          </span>
        </div>
        <div class="flex items-center gap-2">
          <span class="badge bg-gray-800 text-gray-300">{{ schedule.date }}</span>

          <!-- Edit / Save / Cancel -->
          <template v-if="!isEditing">
            <button
              @click="startEditing"
              class="text-xs px-3 py-1 rounded bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
            >Edit</button>
          </template>
          <template v-else>
            <button
              @click="saveEdits"
              :disabled="saving"
              class="text-xs px-3 py-1 rounded bg-indigo-700 text-indigo-100 hover:bg-indigo-600 transition-colors disabled:opacity-50"
            >{{ saving ? 'Saving...' : 'Save' }}</button>
            <button
              @click="cancelEditing"
              class="text-xs px-3 py-1 rounded bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
            >Cancel</button>
          </template>
        </div>
      </div>

      <DayTimeline
        ref="timelineRef"
        :blocks="schedule.blocks"
        :date="schedule.date"
        :editing="isEditing"
        @log="handleLog"
        @reorder="onReorder"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { WEEKLY_TARGETS, CURRENCY, NUM_LOCALE } from '~/config/user-config'
const { data: dashboard, fetchDashboard } = useDashboard()
const { today: schedule, fetchToday, logBlock, saveReorder } = useSchedule()

const isEditing = ref(false)
const saving = ref(false)
const pendingBlocks = ref<any[] | null>(null)
const timelineRef = ref<any>(null)

onMounted(async () => {
  await Promise.all([fetchDashboard(), fetchToday()])
})

// Auto-refresh every 60s (only when not editing)
const interval = setInterval(() => {
  if (!isEditing.value) {
    fetchDashboard()
    fetchToday()
  }
}, 60000)

onUnmounted(() => clearInterval(interval))

function startEditing() {
  isEditing.value = true
  pendingBlocks.value = null
}

function cancelEditing() {
  isEditing.value = false
  pendingBlocks.value = null
}

function onReorder(blocks: any[]) {
  pendingBlocks.value = blocks
}

async function saveEdits() {
  if (!pendingBlocks.value) {
    // No changes made
    isEditing.value = false
    return
  }
  saving.value = true
  try {
    await saveReorder(pendingBlocks.value)
    isEditing.value = false
    pendingBlocks.value = null
    await fetchDashboard()
  } finally {
    saving.value = false
  }
}

async function handleLog(blockStart: string, status: string) {
  if (!schedule.value) return
  const block = schedule.value.blocks.find((b: any) => b.startTime === blockStart)
  await logBlock(schedule.value.date, blockStart, status, undefined, undefined, block?.activity, block?.category, block?.durationMin)
  await fetchDashboard()
}
</script>
