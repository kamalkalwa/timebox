<template>
  <div class="card">
    <div class="text-sm text-gray-400 mb-1">{{ title }}</div>
    <div class="text-2xl font-bold" :class="colorClass">{{ value }}</div>
    <div v-if="subtitle" class="text-xs text-gray-500 mt-1">{{ subtitle }}</div>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  title: string
  value: string
  subtitle?: string
  color?: string
}>()

const colorClass = computed(() => {
  const map: Record<string, string> = {
    indigo: 'text-indigo-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    red: 'text-red-400',
    cyan: 'text-cyan-400',
    pink: 'text-pink-400',
  }
  return map[props.color || 'indigo'] || 'text-gray-100'
})
</script>
