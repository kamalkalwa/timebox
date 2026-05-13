export function useExpenses() {
  const expenses = useState<any[]>('expenses_list', () => [])
  const summary = useState<any>('expenses_summary', () => null)
  const loading = useState('expenses_loading', () => false)

  async function fetchExpenses(params?: Record<string, string>) {
    loading.value = true
    try {
      expenses.value = await $fetch('/api/expenses', { params })
    } finally {
      loading.value = false
    }
  }

  async function fetchSummary(month?: string) {
    const params = month ? { month } : {}
    summary.value = await $fetch('/api/expenses/summary', { params })
  }

  async function addExpense(amount: number, description: string, category?: string) {
    const result = await $fetch('/api/expenses', {
      method: 'POST',
      body: { amount, description, category },
    })
    await fetchExpenses()
    await fetchSummary()
    return result
  }

  return { expenses, summary, loading, fetchExpenses, fetchSummary, addExpense }
}
