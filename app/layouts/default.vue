<template>
  <div class="min-h-screen flex">
    <!-- Sidebar -->
    <aside class="w-56 bg-gray-900 border-r border-gray-800 p-4 flex flex-col gap-2 fixed h-full">
      <div class="text-lg font-bold text-indigo-400 mb-4">{{ APP_NAME }}</div>

      <NuxtLink to="/" class="sidebar-link" active-class="active">
        <span>📊</span> Dashboard
      </NuxtLink>
      <NuxtLink to="/calendar" class="sidebar-link" active-class="active">
        <span>📅</span> Calendar
      </NuxtLink>
      <NuxtLink to="/expenses" class="sidebar-link" active-class="active">
        <span>💰</span> Expenses
      </NuxtLink>

      <div class="mt-auto">
        <button @click="logout" class="sidebar-link text-gray-500 hover:text-red-400 w-full text-left">
          Logout
        </button>
      </div>
    </aside>

    <!-- Main content -->
    <main class="ml-56 flex-1 p-6">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import { APP_NAME } from '~/config/user-config'
const router = useRouter()

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  router.push('/login')
}
</script>

<style scoped>
.sidebar-link {
  @apply flex items-center gap-2 px-3 py-2 rounded-lg text-gray-400 hover:text-gray-100 hover:bg-gray-800 transition-colors text-sm;
}
.sidebar-link.active {
  @apply text-indigo-400 bg-gray-800;
}
</style>
