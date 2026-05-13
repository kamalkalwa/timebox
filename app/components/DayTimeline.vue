<template>
  <div class="space-y-1">
    <!-- Edit mode: draggable -->
    <draggable
      v-if="editing"
      v-model="editableBlocks"
      item-key="id"
      handle=".drag-handle"
      animation="200"
      ghost-class="opacity-30"
      @end="recalcTimes"
    >
      <template #item="{ element: block, index: i }">
        <div class="flex items-stretch gap-3 group mb-2">
          <!-- Drag handle + time -->
          <div class="w-14 text-right text-sm text-gray-500 pt-3 shrink-0 flex items-start justify-end gap-1">
            <span class="drag-handle cursor-grab active:cursor-grabbing text-gray-600 hover:text-gray-300">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>
            </span>
            <span>{{ block.startTime }}</span>
          </div>

          <!-- Color bar -->
          <div class="w-1 rounded-full shrink-0" :style="{ backgroundColor: getCategoryColor(block.category) }"></div>

          <!-- Block content -->
          <div class="flex-1 rounded-lg px-4 py-3 border border-gray-700 bg-gray-900/50 transition-colors space-y-2">
            <div class="flex items-center gap-2">
              <input
                v-model="block.activity"
                @input="emitEdit"
                class="font-medium text-sm bg-gray-800/50 rounded px-2 py-1 border border-gray-700 focus:border-indigo-500 outline-none w-full text-gray-200"
                placeholder="Activity name"
              />
              <span class="text-xs text-gray-500 shrink-0 px-1">{{ block.durationMin }}m</span>
            </div>
            <input
              v-model="block.details"
              @input="emitEdit"
              class="text-xs bg-gray-800/50 rounded px-2 py-1 border border-gray-700 focus:border-indigo-500 outline-none w-full text-gray-400"
              placeholder="Details (optional)"
            />
          </div>
        </div>
      </template>
    </draggable>

    <!-- View mode: normal -->
    <template v-else>
      <div
        v-for="(block, i) in blocks"
        :key="block.startTime + '-' + i"
        class="flex items-stretch gap-3 group"
      >
        <!-- Time column -->
        <div class="w-14 text-right text-sm text-gray-500 pt-2 shrink-0">
          {{ block.startTime }}
        </div>

        <!-- Color bar -->
        <div class="w-1 rounded-full shrink-0" :style="{ backgroundColor: getCategoryColor(block.category) }"></div>

        <!-- Block content -->
        <div
          class="flex-1 rounded-lg px-3 py-2 border transition-colors"
          :class="blockClasses(block)"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="font-medium text-sm">{{ block.activity }}</span>
              <span class="text-xs text-gray-500">{{ block.durationMin }}m</span>
              <span v-if="block.isCurrent" class="badge bg-indigo-900 text-indigo-300">NOW</span>
            </div>

            <!-- Status buttons -->
            <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                @click="$emit('log', block.startTime, 'done')"
                class="text-xs px-2 py-0.5 rounded bg-emerald-900 text-emerald-300 hover:bg-emerald-800"
                :class="{ 'opacity-100 ring-1 ring-emerald-500': block.status === 'done' }"
              >Done</button>
              <button
                @click="$emit('log', block.startTime, 'partial')"
                class="text-xs px-2 py-0.5 rounded bg-amber-900 text-amber-300 hover:bg-amber-800"
                :class="{ 'opacity-100 ring-1 ring-amber-500': block.status === 'partial' }"
              >Partial</button>
              <button
                @click="$emit('log', block.startTime, 'skipped')"
                class="text-xs px-2 py-0.5 rounded bg-red-900 text-red-300 hover:bg-red-800"
                :class="{ 'opacity-100 ring-1 ring-red-500': block.status === 'skipped' }"
              >Skip</button>
            </div>
          </div>

          <div v-if="block.details" class="text-xs text-gray-500 mt-1">{{ block.details }}</div>

          <!-- Status indicator with undo -->
          <div v-if="block.status && block.status !== 'pending'" class="mt-1 flex items-center gap-2">
            <span :class="statusBadgeClass(block.status)" class="badge">
              {{ block.status }}
            </span>
            <button
              @click="$emit('log', block.startTime, 'pending')"
              class="text-xs text-gray-500 hover:text-gray-300 transition-colors"
            >undo</button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import draggable from 'vuedraggable'

const props = defineProps<{
  blocks: any[]
  date: string
  editing?: boolean
}>()

const emit = defineEmits<{
  log: [blockStart: string, status: string]
  reorder: [blocks: any[]]
}>()

// Editable copy of blocks for drag-and-drop
const editableBlocks = ref<any[]>([])

watch(() => props.editing, (isEditing) => {
  if (isEditing) {
    editableBlocks.value = props.blocks.map((b, i) => ({
      ...b,
      details: b.details || '',
      id: `${b.startTime}-${i}`,
    }))
  }
}, { immediate: true })

watch(() => props.blocks, (newBlocks) => {
  if (props.editing) {
    editableBlocks.value = newBlocks.map((b, i) => ({
      ...b,
      details: b.details || '',
      id: `${b.startTime}-${i}`,
    }))
  }
}, { deep: true })

function emitEdit() {
  emit('reorder', editableBlocks.value.map(({ id, isCurrent, status, actualMin, notes, ...rest }) => rest))
}

function recalcTimes() {
  // Find the earliest start time from the first block
  let cursor = timeToMin(editableBlocks.value[0]?.startTime || '07:00')

  for (const block of editableBlocks.value) {
    block.startTime = minToTime(cursor)
    cursor += block.durationMin
  }

  emit('reorder', editableBlocks.value.map(({ id, isCurrent, status, actualMin, notes, ...rest }) => rest))
}

function timeToMin(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function minToTime(min: number): string {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// Expose for parent to read
defineExpose({ editableBlocks })

const CATEGORY_COLORS: Record<string, string> = {
  learning: '#4F46E5',
  work: '#0891B2',
  workout: '#059669',
  content: '#D97706',
  family: '#EC4899',
  buffer: '#6B7280',
  admin: '#8B5CF6',
  meals: '#F59E0B',
  sleep: '#1F2937',
}

function getCategoryColor(category: string) {
  return CATEGORY_COLORS[category] || '#6B7280'
}

function blockClasses(block: any) {
  const base = 'border-gray-800 bg-gray-900/50'
  if (block.isCurrent) return 'border-indigo-600 bg-indigo-950/30'
  if (block.status === 'done') return 'border-emerald-800 bg-emerald-950/20'
  if (block.status === 'partial') return 'border-amber-800 bg-amber-950/20'
  if (block.status === 'skipped') return 'border-red-800 bg-red-950/20 opacity-60'
  return base
}

function statusBadgeClass(status: string) {
  const map: Record<string, string> = {
    done: 'bg-emerald-900 text-emerald-300',
    partial: 'bg-amber-900 text-amber-300',
    skipped: 'bg-red-900 text-red-300',
  }
  return map[status] || 'bg-gray-800 text-gray-300'
}
</script>
