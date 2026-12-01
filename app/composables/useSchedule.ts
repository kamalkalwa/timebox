import { TZ } from '~/config/user-config'

export function useSchedule() {
  const today = useState<any>('schedule_today', () => null)
  const loading = useState('schedule_loading', () => false)

  async function fetchToday() {
    loading.value = true
    try {
      today.value = await $fetch('/api/schedule/today')
    } finally {
      loading.value = false
    }
  }

  async function fetchDate(date: string) {
    return await $fetch(`/api/schedule/${date}`)
  }

  async function logBlock(date: string, blockStart: string, status: string, actualMin?: number, notes?: string, activity?: string, category?: string, plannedMin?: number) {
    await $fetch('/api/schedule/log', {
      method: 'POST',
      body: { date, blockStart, status, actualMin, notes, activity, category, plannedMin },
    })
    // Refresh if it's today
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: TZ })
    if (date === todayStr) {
      await fetchToday()
    }
  }

  async function saveReorder(blocks: any[]) {
    await $fetch('/api/schedule/reorder', {
      method: 'POST',
      body: { blocks },
    })
    await fetchToday()
  }

  return { today, loading, fetchToday, fetchDate, logBlock, saveReorder }
}
