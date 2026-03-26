<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

  Enterprise-grade event log table with compact density, color-coded severity
  indicators, sortable columns, and column visibility toggle.
-->

<script lang="ts" setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeSkeleton, NeTooltip } from '@nethesis/vue-components'
import type { EventRecord } from '@/composables/useEventLogs'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faArrowUp, faArrowDown } from '@fortawesome/free-solid-svg-icons'

const props = defineProps<{
  events: EventRecord[]
  loading: boolean
  selectedRowIndex?: number
  visibleColumns: { key: string; label: string; default: boolean; sortable: boolean }[]
}>()

const emit = defineEmits<{
  (e: 'select-event', event: EventRecord): void
}>()

const { t } = useI18n()

// ---------------------------------------------------------------------------
// Sorting
// ---------------------------------------------------------------------------
const sortKey = ref<string>('')
const sortDescending = ref(true)

function toggleSort(key: string) {
  if (sortKey.value === key) {
    sortDescending.value = !sortDescending.value
  } else {
    sortKey.value = key
    sortDescending.value = true
  }
}

const sortedEvents = computed(() => {
  if (!sortKey.value) return props.events
  const key = sortKey.value as keyof EventRecord
  return [...props.events].sort((a, b) => {
    const aVal = a[key], bVal = b[key]
    if (aVal == null && bVal == null) return 0
    if (aVal == null) return sortDescending.value ? 1 : -1
    if (bVal == null) return sortDescending.value ? -1 : 1
    const cmp = typeof aVal === 'number' && typeof bVal === 'number'
      ? aVal - bVal
      : String(aVal).localeCompare(String(bVal))
    return sortDescending.value ? -cmp : cmp
  })
})

// ---------------------------------------------------------------------------
// Severity helpers
// ---------------------------------------------------------------------------
function getSeverityDotClass(severity: string): string {
  switch (severity) {
    case 'emergency':
    case 'alert':
    case 'critical':
      return 'bg-red-500 shadow-[0_0_4px_rgba(239,68,68,0.5)]'
    case 'error':
      return 'bg-rose-500'
    case 'warning':
      return 'bg-amber-400'
    case 'notification':
      return 'bg-blue-500'
    case 'information':
      return 'bg-sky-400'
    case 'debug':
    default:
      return 'bg-gray-300 dark:bg-gray-600'
  }
}

function isCriticalSeverity(severity: string): boolean {
  return ['emergency', 'alert', 'critical'].includes(severity)
}

function getRowClass(event: EventRecord, index: number): string {
  const cls: string[] = []
  if (isCriticalSeverity(event.severity)) {
    cls.push('bg-red-50/60 dark:bg-red-950/10 hover:bg-red-100/80 dark:hover:bg-red-950/20 border-l-[3px] border-l-red-500')
  } else if (props.selectedRowIndex === index) {
    cls.push('bg-primary-50 dark:bg-primary-900/15 hover:bg-primary-100 dark:hover:bg-primary-900/25 border-l-[3px] border-l-primary-500')
  } else {
    cls.push(
      index % 2 === 0 ? 'bg-white dark:bg-gray-950' : 'bg-gray-50/50 dark:bg-gray-900/30',
      'hover:bg-blue-50/70 dark:hover:bg-blue-950/15 border-l-[3px] border-l-transparent'
    )
  }
  return cls.join(' ')
}

// ---------------------------------------------------------------------------
// Cell formatters
// ---------------------------------------------------------------------------
function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp * 1000) / 1000)
  if (diffSec < 60) return t('standalone.event_logs.time_seconds_ago', { n: diffSec })
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return t('standalone.event_logs.time_minutes_ago', { n: diffMin })
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return t('standalone.event_logs.time_hours_ago', { n: diffHour })
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 30) return t('standalone.event_logs.time_days_ago', { n: diffDay })
  return new Date(timestamp * 1000).toLocaleDateString()
}

function formatAbsoluteTime(ts: number): string {
  return new Date(ts * 1000).toLocaleString()
}

function formatAddress(ip: string, port: number): string {
  if (!ip) return '-'
  return port > 0 ? `${ip}:${port}` : ip
}

function capitalize(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '-'
}

function truncateMessage(msg: string, maxLen = 60): string {
  if (!msg) return '-'
  return msg.length <= maxLen ? msg : msg.substring(0, maxLen) + '\u2026'
}

function getActionClass(action: string): string {
  const a = action?.toLowerCase() || ''
  if (['accept', 'allow', 'pass'].includes(a)) return 'text-emerald-600 dark:text-emerald-400 font-medium'
  if (['drop', 'reject', 'deny', 'block', 'blocked'].includes(a)) return 'text-red-600 dark:text-red-400 font-medium'
  return 'text-gray-700 dark:text-gray-300'
}

function getCellValue(event: EventRecord, key: string): string {
  switch (key) {
    case 'protocol': return event.protocol?.toUpperCase() || '-'
    case 'interface': return event.interface || '-'
    case 'username': return event.username || '-'
    case 'subtype': return event.subtype || '-'
    default: return '-'
  }
}

// Auto-scroll selected row
watch(() => props.selectedRowIndex, (idx) => {
  if (idx !== undefined && idx >= 0) {
    nextTick(() => {
      const rows = document.querySelectorAll('[data-event-row]')
      rows[idx]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }
})
</script>

<template>
  <div>
    <!-- Dense table -->
    <div class="rounded-lg border border-gray-200 dark:border-gray-700">
      <table class="min-w-[1200px] w-full border-collapse text-[13px]" :aria-label="t('standalone.event_logs.title')">
        <thead class="sticky top-0 z-[1]">
          <tr class="border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900">
            <th class="w-7 px-1 py-2" :aria-label="t('standalone.event_logs.severity_indicator')" />
            <th
              v-for="col in visibleColumns"
              :key="col.key"
              :class="[
                'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400',
                col.sortable ? 'cursor-pointer select-none hover:text-gray-700 dark:hover:text-gray-200' : '',
                col.key === 'message' ? 'min-w-[160px]' : '',
                col.key === 'timestamp' ? 'w-[88px]' : '',
                col.key === 'severity' ? 'w-[90px]' : '',
                col.key === 'category' ? 'w-[120px]' : '',
                col.key === 'action' ? 'w-[80px]' : ''
              ]"
              @click="col.sortable && toggleSort(col.key)"
            >
              <div class="flex items-center gap-1">
                <span>{{ t('standalone.event_logs.columns.' + col.label) }}</span>
                <FontAwesomeIcon
                  v-if="sortKey === col.key"
                  :icon="sortDescending ? faArrowDown : faArrowUp"
                  class="h-2.5 w-2.5 text-primary-500"
                  aria-hidden="true"
                />
              </div>
            </th>
          </tr>
        </thead>

        <tbody>
          <!-- Skeleton -->
          <template v-if="loading">
            <tr
              v-for="i in 10"
              :key="'skel-' + i"
              class="border-b border-gray-100 dark:border-gray-800/50"
            >
              <td class="w-7 px-1 py-[7px]">
                <div class="mx-auto h-2.5 w-2.5 rounded-full bg-gray-200 dark:bg-gray-700" />
              </td>
              <td v-for="j in visibleColumns.length" :key="'sc-' + j" class="px-3 py-[7px]">
                <NeSkeleton size="sm" />
              </td>
            </tr>
          </template>

          <!-- Data rows -->
          <tr
            v-for="(event, index) in sortedEvents"
            v-else
            :key="event.id"
            data-event-row
            :aria-selected="props.selectedRowIndex === index"
            :class="[
              'cursor-pointer border-b border-gray-100 transition-colors duration-75 dark:border-gray-800/50',
              getRowClass(event, index)
            ]"
            @click="emit('select-event', event)"
          >
            <!-- Severity dot -->
            <td class="w-7 px-1 py-[7px] text-center">
              <NeTooltip>
                <template #trigger>
                  <span :class="['inline-block h-2.5 w-2.5 rounded-full', getSeverityDotClass(event.severity)]" />
                </template>
                <template #content>{{ capitalize(event.severity) }}</template>
              </NeTooltip>
            </td>

            <template v-for="col in visibleColumns" :key="col.key">
              <!-- Timestamp -->
              <td
                v-if="col.key === 'timestamp'"
                class="whitespace-nowrap px-3 py-[7px] text-[12px] text-gray-500 dark:text-gray-400"
              >
                <NeTooltip>
                  <template #trigger>{{ formatRelativeTime(event.timestamp) }}</template>
                  <template #content>{{ formatAbsoluteTime(event.timestamp) }}</template>
                </NeTooltip>
              </td>

              <!-- Severity -->
              <td
                v-else-if="col.key === 'severity'"
                :class="[
                  'whitespace-nowrap px-3 py-[7px] text-[12px] font-medium',
                  ['emergency','alert','critical','error'].includes(event.severity) ? 'text-red-600 dark:text-red-400' : '',
                  event.severity === 'warning' ? 'text-amber-600 dark:text-amber-400' : '',
                  event.severity === 'notification' ? 'text-blue-600 dark:text-blue-400' : '',
                  ['information','debug'].includes(event.severity) ? 'text-gray-500 dark:text-gray-400' : ''
                ]"
              >
                {{ capitalize(event.severity) }}
              </td>

              <!-- Category -->
              <td v-else-if="col.key === 'category'" class="whitespace-nowrap px-3 py-[7px]">
                <span class="inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                  {{ event.category }}
                </span>
              </td>

              <!-- Source -->
              <td
                v-else-if="col.key === 'source_ip'"
                class="whitespace-nowrap px-3 py-[7px] font-mono text-[12px] text-gray-700 dark:text-gray-300"
              >
                {{ formatAddress(event.source_ip, event.source_port) }}
              </td>

              <!-- Destination -->
              <td
                v-else-if="col.key === 'destination_ip'"
                class="whitespace-nowrap px-3 py-[7px] font-mono text-[12px] text-gray-700 dark:text-gray-300"
              >
                {{ formatAddress(event.destination_ip, event.destination_port) }}
              </td>

              <!-- Action -->
              <td
                v-else-if="col.key === 'action'"
                :class="['whitespace-nowrap px-3 py-[7px] text-[12px]', getActionClass(event.action)]"
              >
                {{ capitalize(event.action) }}
              </td>

              <!-- Message -->
              <td
                v-else-if="col.key === 'message'"
                class="px-3 py-[7px] text-[12px] text-gray-600 dark:text-gray-400"
              >
                <NeTooltip v-if="event.message && event.message.length > 60">
                  <template #trigger>
                    <span class="line-clamp-1">{{ truncateMessage(event.message) }}</span>
                  </template>
                  <template #content>{{ event.message }}</template>
                </NeTooltip>
                <span v-else class="line-clamp-1">{{ event.message || '-' }}</span>
              </td>

              <!-- Generic -->
              <td
                v-else
                class="whitespace-nowrap px-3 py-[7px] text-[12px] text-gray-600 dark:text-gray-400"
              >
                {{ getCellValue(event, col.key) }}
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
