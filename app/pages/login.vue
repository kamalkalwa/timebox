<template>
  <div class="w-full max-w-sm">
    <div class="card">
      <h1 class="text-xl font-bold text-center mb-6">{{ APP_NAME }}</h1>

      <form @submit.prevent="handleLogin">
        <input
          v-model="password"
          type="password"
          placeholder="Password"
          class="input w-full mb-4"
          autofocus
        />
        <p v-if="error" class="text-red-400 text-sm mb-4">{{ error }}</p>
        <button type="submit" class="btn-primary w-full" :disabled="loading">
          {{ loading ? 'Logging in...' : 'Login' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { APP_NAME } from '~/config/user-config'
definePageMeta({ layout: 'auth' })

const password = ref('')
const error = ref('')
const loading = ref(false)
const router = useRouter()
const { login } = useAuth()

async function handleLogin() {
  error.value = ''
  loading.value = true
  try {
    await login(password.value)
    router.push('/')
  } catch {
    error.value = 'Invalid password'
  } finally {
    loading.value = false
  }
}
</script>
