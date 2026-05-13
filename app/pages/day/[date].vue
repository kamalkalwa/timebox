<template>
  <div>
    <div class="flex items-center gap-4 mb-6">
      <NuxtLink to="/calendar" class="text-gray-400 hover:text-gray-200">&larr; Calendar</NuxtLink>
      <h1 class="text-2xl font-bold">{{ route.params.date }}</h1>
      <span v-if="schedule" class="badge bg-gray-800 text-gray-300">
        {{ schedule.dayType.replace(/_/g, ' ') }}
      </span>
    </div>

    <!-- Summary bar -->
    <div class="grid grid-cols-4 gap-4 mb-6" v-if="schedule">
      <div class="card text-center">
        <div class="text-2xl font-bold text-emerald-400">{{ doneCounts.done }}</div>
        <div class="text-xs text-gray-500">Done</div>
      </div>
      <div class="card text-center">
        <div class="text-2xl font-bold text-amber-400">{{ doneCounts.partial }}</div>
        <div class="text-xs text-gray-500">Partial</div>
      </div>
      <div class="card text-center">
        <div class="text-2xl font-bold text-red-400">{{ doneCounts.skipped }}</div>
        <div class="text-xs text-gray-500">Skipped</div>
      </div>
      <div class="card text-center">
        <div class="text-2xl font-bold text-gray-400">{{ doneCounts.pending }}</div>
        <div class="text-xs text-gray-500">Pending</div>
      </div>
    </div>

    <!-- Timeline -->
    <div class="card" v-if="schedule">
      <DayTimeline :blocks="schedule.blocks" :date="String(route.params.date)" @log="handleLog" />
    </div>

    <div v-else class="text-gray-500">Loading...</div>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const { fetchDate, logBlock } = useSchedule()
const schedule = ref<any>(null)

const doneCounts = computed(() => {
  if (!schedule.value) return { done: 0, partial: 0, skipped: 0, pending: 0 }
  const blocks = schedule.value.blocks
  return {
    done: blocks.filter((b: any) => b.status === 'done').length,
    partial: blocks.filter((b: any) => b.status === 'partial').length,
    skipped: blocks.filter((b: any) => b.status === 'skipped').length,
    pending: blocks.filter((b: any) => b.status === 'pending').length,
  }
})

onMounted(async () => {
  schedule.value = await fetchDate(String(route.params.date))
})

async function handleLog(blockStart: string, status: string) {
  await logBlock(String(route.params.date), blockStart, status)
  schedule.value = await fetchDate(String(route.params.date))
}
</script>
