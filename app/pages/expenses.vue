<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">Expenses</h1>

    <div class="grid grid-cols-3 gap-6">
      <!-- Add expense form -->
      <div class="col-span-1">
        <div class="card">
          <h2 class="font-semibold mb-4">Add Expense</h2>
          <form @submit.prevent="handleAdd">
            <div class="mb-3">
              <label class="text-sm text-gray-400 block mb-1">Amount ({{ CURRENCY.symbol }})</label>
              <input v-model.number="form.amount" type="number" step="0.01" class="input w-full" placeholder="500" required />
            </div>
            <div class="mb-3">
              <label class="text-sm text-gray-400 block mb-1">Description</label>
              <input v-model="form.description" type="text" class="input w-full" placeholder="coffee" required />
            </div>
            <div class="mb-4">
              <label class="text-sm text-gray-400 block mb-1">Category (auto-detected)</label>
              <select v-model="form.category" class="input w-full">
                <option value="">Auto-detect</option>
                <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
              </select>
            </div>
            <button type="submit" class="btn-primary w-full">Add Expense</button>
          </form>
        </div>

        <!-- Monthly summary -->
        <div class="card mt-4" v-if="summary">
          <h2 class="font-semibold mb-3">This Month</h2>
          <div class="text-2xl font-bold text-amber-400 mb-3">
            {{ CURRENCY.symbol }}{{ Math.round(summary.totalDisplay).toLocaleString(NUM_LOCALE) }}
          </div>
          <div v-for="cat in summary.byCategory" :key="cat.category" class="flex justify-between text-sm py-1">
            <span class="text-gray-400">{{ cat.category }}</span>
            <span>{{ CURRENCY.symbol }}{{ Math.round(cat.display).toLocaleString(NUM_LOCALE) }}</span>
          </div>
        </div>
      </div>

      <!-- Expense list -->
      <div class="col-span-2">
        <div class="card">
          <h2 class="font-semibold mb-4">Recent Expenses</h2>
          <div v-if="expenses.length === 0" class="text-gray-500 text-sm">No expenses logged yet.</div>
          <div v-else class="space-y-2">
            <div v-for="exp in expenses" :key="exp.id" class="flex items-center justify-between py-2 border-b border-gray-800 last:border-0">
              <div>
                <div class="font-medium">{{ exp.description }}</div>
                <div class="text-sm text-gray-500">{{ exp.date }} · {{ exp.category }} · via {{ exp.loggedVia }}</div>
              </div>
              <div class="font-semibold text-amber-400">{{ CURRENCY.symbol }}{{ (exp.amount / 100).toLocaleString(NUM_LOCALE, { minimumFractionDigits: exp.amount % 100 ? 2 : 0, maximumFractionDigits: 2 }) }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NUM_LOCALE, CURRENCY } from '~/config/user-config'

const { expenses, summary, fetchExpenses, fetchSummary, addExpense } = useExpenses()
const categories = ['food', 'coffee', 'shopping', 'personal', 'sim_phone', 'subscription', 'local_transport', 'hotel', 'flight', 'attraction', 'entertainment', 'medical', 'visa', 'loan', 'investment', 'misc']

const form = reactive({
  amount: null as number | null,
  description: '',
  category: '',
})

onMounted(async () => {
  await Promise.all([fetchExpenses(), fetchSummary()])
})

async function handleAdd() {
  if (!form.amount || !form.description) return
  await addExpense(form.amount, form.description, form.category || undefined)
  form.amount = null
  form.description = ''
  form.category = ''
}
</script>
