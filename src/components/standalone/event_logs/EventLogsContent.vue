<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, watch, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeEmptyState, NeInlineNotification, NeButton } from '@nethesis/vue-components'
import { storeToRefs } from 'pinia'
import EventFilterBar from './EventFilterBar.vue'
import EventLogsTable from './EventLogsTable.vue'
import NePagination from '@/components/standalone/NePagination.vue'
import { useEventLogs, exportEvents, type EventFilters, type EventRecord } from '@/composables/useEventLogs'
import { useEventLogsStore } from '@/stores/standalone/eventLogs'
import { useBrowserNotifications } from '@/composables/useBrowserNotifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faDownload, faTableCells } from '@fortawesome/free-solid-svg-icons'

defineProps<{}>()

const emit = defineEmits<{
  (e: 'select-event', event: EventRecord): void
  (e: 'close-detail'): void
}>()

const { t } = useI18n()
const store = useEventLogsStore()
const { filters, currentPage, pageSize } = storeToRefs(store)

const { events, total, loading, error, fetchEvents } = useEventLogs(
  filters,
  currentPage,
  pageSize
)

// Browser notifications
const { notify, requestPermission } = useBrowserNotifications()
const prevCriticalCount = ref<number | null>(null)

function countCriticalEvents(eventList: EventRecord[]): number {
  return eventList.filter(e => ['emergency', 'alert', 'critical'].includes(e.severity)).length
}

// Keyboard nav
const selectedRowIndex = ref<number>(-1)
const filterBarRef = ref<InstanceType<typeof EventFilterBar> | null>(null)

// Export
const exporting = ref(false)
const showExportMenu = ref(false)

// Column visibility
const COLUMN_DEFS = [
  { key: 'timestamp', label: 'time', default: true, sortable: true },
  { key: 'severity', label: 'severity', default: true, sortable: true },
  { key: 'category', label: 'category', default: true, sortable: true },
  { key: 'source_ip', label: 'source', default: true, sortable: true },
  { key: 'destination_ip', label: 'destination', default: true, sortable: true },
  { key: 'action', label: 'action', default: true, sortable: true },
  { key: 'message', label: 'message', default: true, sortable: false },
  { key: 'protocol', label: 'protocol', default: false, sortable: true },
  { key: 'interface', label: 'interface', default: false, sortable: true },
  { key: 'username', label: 'username', default: false, sortable: true },
  { key: 'subtype', label: 'subtype', default: false, sortable: true }
]

const STORAGE_KEY = 'nexappos-event-log-columns'

function loadColumnVisibility(): Record<string, boolean> {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) return JSON.parse(stored)
  } catch { /* fall through */ }
  return Object.fromEntries(COLUMN_DEFS.map((c) => [c.key, c.default]))
}

const columnVisibility = ref<Record<string, boolean>>(loadColumnVisibility())
const visibleColumns = computed(() => COLUMN_DEFS.filter((c) => columnVisibility.value[c.key]))
watch(columnVisibility, (val) => localStorage.setItem(STORAGE_KEY, JSON.stringify(val)), { deep: true })

function toggleColumn(key: string) {
  columnVisibility.value[key] = !columnVisibility.value[key]
}

const showColumnMenu = ref(false)

// First load
const firstLoad = ref(true)
const showLoading = computed(() => loading.value && firstLoad.value)

// Auto-refresh
const shouldAutoRefresh = computed(() => currentPage.value === 1)
let pollInterval: ReturnType<typeof setInterval> | null = null

function startPolling() {
  if (pollInterval) return
  pollInterval = setInterval(async () => {
    if (shouldAutoRefresh.value && !loading.value) {
      await fetchEvents()
      const currentCritical = countCriticalEvents(events.value)
      if (prevCriticalCount.value !== null && currentCritical > prevCriticalCount.value) {
        const newCount = currentCritical - prevCriticalCount.value
        notify(
          t('standalone.event_logs.alerts.critical_events_title'),
          { body: t('standalone.event_logs.alerts.critical_events_body', { count: newCount }) }
        )
      }
      prevCriticalCount.value = currentCritical
    }
  }, 10000)
}

function stopPolling() {
  if (pollInterval) {
    clearInterval(pollInterval)
    pollInterval = null
  }
}

watch(shouldAutoRefresh, (should) => should ? startPolling() : stopPolling())

watch(
  [filters, currentPage, pageSize],
  async () => {
    selectedRowIndex.value = -1
    await fetchEvents()
    if (firstLoad.value) {
      firstLoad.value = false
      if (shouldAutoRefresh.value) startPolling()
    }
  },
  { deep: true, immediate: true }
)

function handleKeydown(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.key === 'Escape') (e.target as HTMLElement).blur()
    return
  }
  switch (e.key) {
    case 'j': {
      e.preventDefault()
      if (events.value.length > 0) selectedRowIndex.value = Math.min(selectedRowIndex.value + 1, events.value.length - 1)
      break
    }
    case 'k': {
      e.preventDefault()
      if (events.value.length > 0) selectedRowIndex.value = Math.max(selectedRowIndex.value - 1, 0)
      break
    }
    case '/': { e.preventDefault(); filterBarRef.value?.focusSearch(); break }
    case 'Escape': { e.preventDefault(); emit('close-detail'); break }
    case 'Enter': {
      if (selectedRowIndex.value >= 0 && selectedRowIndex.value < events.value.length) {
        e.preventDefault()
        emit('select-event', events.value[selectedRowIndex.value]!)
      }
      break
    }
  }
}

onMounted(() => {
  requestPermission()
  window.addEventListener('keydown', handleKeydown)
})

defineExpose({ refresh: fetchEvents })

onUnmounted(() => {
  stopPolling()
  window.removeEventListener('keydown', handleKeydown)
})

function handleFilterChange(newFilters: EventFilters) { store.setFilters(newFilters) }
function handlePageChange(page: number) { store.setPage(page) }
function handlePageSizeChange(size: number) { store.setPageSize(size) }
function handleRowClick(event: EventRecord) { emit('select-event', event) }

async function handleExport(format: 'csv' | 'json') {
  exporting.value = true
  showExportMenu.value = false
  try { await exportEvents(filters, format) } finally { exporting.value = false }
}

// Computed page range text
const pageRangeText = computed(() => {
  if (total.value === 0) return ''
  const start = (currentPage.value - 1) * pageSize.value + 1
  const end = Math.min(currentPage.value * pageSize.value, total.value)
  return `${start.toLocaleString()}\u2013${end.toLocaleString()} of ${total.value.toLocaleString()}`
})
</script>

<template>
  <div class="flex flex-1 flex-col overflow-hidden">
    <!-- Filter bar -->
    <div class="shrink-0 px-3 pt-3">
      <EventFilterBar ref="filterBarRef" :model-value="filters" @update:model-value="handleFilterChange" />
    </div>

    <!-- Toolbar: event count + export -->
    <div class="flex shrink-0 items-center justify-between gap-2 px-3 py-2">
      <!-- Left: event count + live indicator -->
      <div class="flex items-center gap-3 text-[12px] text-gray-500 dark:text-gray-400">
        <span v-if="total > 0" class="font-medium">
          {{ pageRangeText }} {{ t('standalone.event_logs.events_label') }}
        </span>
        <span v-if="shouldAutoRefresh" class="flex items-center gap-1.5">
          <span class="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          {{ t('standalone.event_logs.live_indicator') }}
        </span>
      </div>

      <!-- Center: keyboard hint -->
      <span class="hidden text-[11px] text-gray-400 dark:text-gray-500 lg:inline">
        {{ t('standalone.event_logs.keyboard_hint') }}
      </span>

      <!-- Right: columns + export -->
      <div class="flex items-center gap-2">
        <!-- Column toggle -->
        <div class="relative">
          <NeButton kind="tertiary" size="sm" @click="showColumnMenu = !showColumnMenu">
            <template #prefix>
              <FontAwesomeIcon :icon="faTableCells" class="h-3 w-3" aria-hidden="true" />
            </template>
            {{ t('standalone.event_logs.column_settings') }}
          </NeButton>
          <div v-if="showColumnMenu" class="fixed inset-0 z-10" @click="showColumnMenu = false" />
          <div
            v-if="showColumnMenu"
            class="absolute right-0 top-full z-20 mt-1 w-52 rounded-lg border border-gray-200 bg-white p-2.5 shadow-lg dark:border-gray-700 dark:bg-gray-900"
          >
            <p class="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {{ t('standalone.event_logs.column_toggle') }}
            </p>
            <label
              v-for="col in COLUMN_DEFS"
              :key="col.key"
              class="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <input
                type="checkbox"
                :checked="columnVisibility[col.key]"
                class="h-3.5 w-3.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800"
                @change="toggleColumn(col.key)"
              />
              <span class="text-[13px] text-gray-700 dark:text-gray-300">
                {{ t('standalone.event_logs.columns.' + col.label) }}
              </span>
            </label>
          </div>
        </div>

        <!-- Export -->
        <div class="relative">
          <NeButton
            kind="secondary"
            size="sm"
            :disabled="exporting || total === 0"
            @click="showExportMenu = !showExportMenu"
          >
            <template #prefix>
              <FontAwesomeIcon :icon="faDownload" class="h-3 w-3" aria-hidden="true" />
            </template>
            {{ exporting ? t('standalone.event_logs.export.downloading') : t('standalone.event_logs.export.title') }}
          </NeButton>
          <div v-if="showExportMenu" class="fixed inset-0 z-10" @click="showExportMenu = false" />
          <div
            v-if="showExportMenu"
            class="absolute right-0 top-full z-20 mt-1 w-36 rounded-lg border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-900"
          >
            <button
              class="w-full rounded-t-lg px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
              @click="handleExport('csv')"
            >
              {{ t('standalone.event_logs.export.csv') }}
            </button>
            <button
              class="w-full rounded-b-lg px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
              @click="handleExport('json')"
            >
              {{ t('standalone.event_logs.export.json') }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Error -->
    <NeInlineNotification
      v-if="error"
      kind="error"
      :title="t('standalone.event_logs.error_loading')"
      :description="error?.message || String(error)"
      class="mx-3 mb-2"
    />

    <!-- Scrollable table (both axes for horizontal scroll when detail panel open) -->
    <div class="flex-1 overflow-auto px-3">
      <EventLogsTable
        v-if="events.length > 0 || showLoading"
        :events="events"
        :loading="showLoading"
        :selected-row-index="selectedRowIndex"
        :visible-columns="visibleColumns"
        @select-event="handleRowClick"
      />

      <NeEmptyState
        v-else-if="!showLoading"
        :title="t('standalone.event_logs.no_events')"
        :description="t('standalone.event_logs.no_events_description')"
        :icon="['fas', 'list-ul']"
      />
    </div>

    <!-- Pagination -->
    <div class="shrink-0 border-t border-gray-200 px-3 dark:border-gray-700">
      <NePagination
        v-if="total > 0"
        :current-page="currentPage"
        :page-size="pageSize"
        :total-items="total"
        :show-page-size="true"
        :page-size-options="[
          { id: '25', label: '25', value: 25 },
          { id: '50', label: '50', value: 50 },
          { id: '100', label: '100', value: 100 },
          { id: '200', label: '200', value: 200 }
        ]"
        :empty-message="t('standalone.event_logs.no_events')"
        @update:current-page="handlePageChange"
        @update:page-size="handlePageSizeChange"
        @page-change="handlePageChange"
      />
    </div>
  </div>
</template>
