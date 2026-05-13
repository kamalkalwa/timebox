export function useDashboard() {
  const data = useState<any>('dashboard_data', () => null)
  const loading = useState('dashboard_loading', () => false)

  async function fetchDashboard() {
    loading.value = true
    try {
      data.value = await $fetch('/api/metrics/dashboard')
    } finally {
      loading.value = false
    }
  }

  return { data, loading, fetchDashboard }
}
