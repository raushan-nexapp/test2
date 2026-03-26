<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

  Event detail panel — FortiGate-style sectioned layout with organized
  key-value pairs, network flow visualization, and raw log display.
-->

<script lang="ts" setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeBadge, NeSkeleton, NeButton } from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import {
  faXmark,
  faCopy,
  faCheck,
  faArrowRightLong,
  faChevronDown,
  faChevronRight,
  faCode
} from '@fortawesome/free-solid-svg-icons'
import type { EventRecord } from '@/composables/useEventLogs'

const props = defineProps<{
  event: EventRecord
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'add-filter', field: string, value: string): void
}>()

const { t } = useI18n()
const copied = ref(false)
const showRawLog = ref(false)
const showJsonView = ref(false)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
type BadgeKind = 'primary' | 'secondary' | 'tertiary' | 'error' | 'warning' | 'success' | 'info' | 'custom'

function getSeverityBadgeKind(severity: string): BadgeKind {
  switch (severity) {
    case 'emergency': case 'alert': case 'critical': case 'error': return 'error'
    case 'warning': return 'warning'
    case 'notification': return 'primary'
    default: return 'secondary'
  }
}

function getSeverityAccentClass(severity: string): string {
  switch (severity) {
    case 'emergency': case 'alert': case 'critical': return 'bg-red-500'
    case 'error': return 'bg-rose-500'
    case 'warning': return 'bg-amber-500'
    case 'notification': return 'bg-blue-500'
    case 'information': return 'bg-sky-400'
    default: return 'bg-gray-400'
  }
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '-'
}

function formatTimestamp(ts: number): string {
  return new Date(ts * 1000).toLocaleString()
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0, val = bytes
  while (val >= 1024 && i < units.length - 1) { val /= 1024; i++ }
  return `${val.toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

const actionColorClass = computed(() => {
  const action = props.event?.action?.toLowerCase() || ''
  if (['accept', 'allow'].includes(action)) return 'text-emerald-600 dark:text-emerald-400'
  if (['drop', 'reject', 'deny', 'block'].includes(action)) return 'text-red-600 dark:text-red-400'
  return 'text-gray-900 dark:text-gray-100'
})

const hasNetworkFlow = computed(() => !!(props.event?.source_ip || props.event?.destination_ip))

// ---------------------------------------------------------------------------
// Section-based detail rows
// ---------------------------------------------------------------------------
interface DetailRow {
  label: string
  value: string
  clickable?: boolean
  filterField?: string
  filterValue?: string
  mono?: boolean
}

const generalRows = computed<DetailRow[]>(() => {
  const e = props.event
  if (!e) return []
  const rows: DetailRow[] = []
  rows.push({ label: t('standalone.event_logs.detail.timestamp'), value: formatTimestamp(e.timestamp) })
  rows.push({
    label: t('standalone.event_logs.detail.category'),
    value: e.category,
    clickable: true, filterField: 'category', filterValue: e.category
  })
  if (e.subtype) rows.push({ label: t('standalone.event_logs.detail.subtype'), value: e.subtype })
  if (e.logid) rows.push({ label: t('standalone.event_logs.detail.logid'), value: e.logid, mono: true })
  return rows
})

const networkRows = computed<DetailRow[]>(() => {
  const e = props.event
  if (!e) return []
  const rows: DetailRow[] = []
  if (e.interface) {
    rows.push({
      label: t('standalone.event_logs.detail.interface'),
      value: e.interface,
      clickable: true, filterField: 'interface', filterValue: e.interface
    })
  }
  if (e.protocol) {
    rows.push({
      label: t('standalone.event_logs.detail.protocol'),
      value: e.protocol.toUpperCase(),
      clickable: true, filterField: 'protocol', filterValue: e.protocol
    })
  }
  if (e.action) {
    rows.push({
      label: t('standalone.event_logs.detail.action'),
      value: capitalize(e.action),
      clickable: true, filterField: 'action', filterValue: e.action
    })
  }
  if (e.bytes > 0) {
    rows.push({ label: t('standalone.event_logs.detail.bytes'), value: formatBytes(e.bytes) })
  }
  return rows
})

const additionalRows = computed<DetailRow[]>(() => {
  const e = props.event
  if (!e) return []
  const rows: DetailRow[] = []
  if (e.username) {
    rows.push({
      label: t('standalone.event_logs.detail.username'),
      value: e.username,
      clickable: true, filterField: 'username', filterValue: e.username
    })
  }
  if (e.policy_id) {
    rows.push({ label: t('standalone.event_logs.detail.policy_id'), value: e.policy_id })
  }
  return rows
})

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
function addFilter(field: string, value: string) {
  if (value) emit('add-filter', field, value)
}

async function copyRawLog() {
  if (!props.event?.raw_log) return
  try {
    await navigator.clipboard.writeText(props.event.raw_log)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch { /* Clipboard API unavailable */ }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); emit('back') }
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <div class="flex h-full flex-col overflow-hidden">
    <!-- Severity accent strip -->
    <div :class="['h-1 shrink-0', getSeverityAccentClass(event.severity)]" />

    <!-- Header bar -->
    <div class="flex shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4 py-2.5 dark:border-gray-700 dark:bg-gray-950">
      <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
        {{ t('standalone.event_logs.detail.title') }}
        <span class="font-normal text-gray-500 dark:text-gray-400">#{{ event.id }}</span>
      </h3>
      <button
        class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
        @click="emit('back')"
      >
        <FontAwesomeIcon :icon="faXmark" class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <!-- Scrollable content -->
    <div class="flex-1 overflow-y-auto">
      <!-- Summary banner -->
      <div class="border-b border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-900/50">
        <div class="flex flex-wrap items-center gap-2">
          <NeBadge
            :kind="getSeverityBadgeKind(event.severity)"
            :text="capitalize(event.severity)"
            size="sm"
          />
          <span
            class="cursor-pointer text-sm font-medium text-gray-900 hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('category', event.category)"
          >
            {{ event.category }}
          </span>
          <span v-if="event.subtype" class="text-sm text-gray-500 dark:text-gray-400">
            / {{ event.subtype }}
          </span>
        </div>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ formatTimestamp(event.timestamp) }}
        </p>
        <p
          v-if="event.message && event.category !== 'events.admin'"
          class="mt-2 text-sm leading-relaxed text-gray-700 dark:text-gray-300"
        >
          {{ event.message }}
        </p>
      </div>

      <div class="space-y-1 p-4">
        <!-- SECTION: General -->
        <div v-if="generalRows.length > 0">
          <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.general_section') }}
          </h3>
          <div class="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
            <table class="w-full text-sm">
              <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr v-for="row in generalRows" :key="row.label" class="hover:bg-gray-50 dark:hover:bg-gray-900/50">
                  <td class="w-28 whitespace-nowrap px-3 py-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                    {{ row.label }}
                  </td>
                  <td class="px-3 py-1.5">
                    <span
                      v-if="row.clickable"
                      class="cursor-pointer text-[13px] text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
                      @click="addFilter(row.filterField!, row.filterValue!)"
                    >{{ row.value }}</span>
                    <span v-else :class="['text-[13px] text-gray-900 dark:text-gray-100', row.mono ? 'font-mono text-[12px]' : '']">
                      {{ row.value }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- SECTION: Network Flow (Source → Destination) -->
        <div v-if="hasNetworkFlow" class="pt-3">
          <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.network_flow') }}
          </h3>

          <!-- Source → Destination cards -->
          <div class="flex items-center gap-2">
            <div
              v-if="event.source_ip"
              class="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
            >
              <p class="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                {{ t('standalone.event_logs.detail.source') }}
              </p>
              <p
                class="mt-0.5 cursor-pointer font-mono text-[13px] font-semibold text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
                @click="addFilter('source_ip', event.source_ip)"
              >
                {{ event.source_ip }}<span v-if="event.source_port > 0" class="font-normal text-gray-500 dark:text-gray-400">:{{ event.source_port }}</span>
              </p>
            </div>

            <FontAwesomeIcon :icon="faArrowRightLong" class="h-3.5 w-3.5 shrink-0 text-gray-300 dark:text-gray-600" aria-hidden="true" />

            <div
              v-if="event.destination_ip"
              class="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
            >
              <p class="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                {{ t('standalone.event_logs.detail.destination') }}
              </p>
              <p
                class="mt-0.5 cursor-pointer font-mono text-[13px] font-semibold text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
                @click="addFilter('destination_ip', event.destination_ip)"
              >
                {{ event.destination_ip }}<span v-if="event.destination_port > 0" class="font-normal text-gray-500 dark:text-gray-400">:{{ event.destination_port }}</span>
              </p>
            </div>
          </div>

          <!-- Protocol / Action / Bytes row -->
          <div class="mt-2 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
            <table class="w-full text-sm">
              <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr v-for="row in networkRows" :key="row.label" class="hover:bg-gray-50 dark:hover:bg-gray-900/50">
                  <td class="w-28 whitespace-nowrap px-3 py-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                    {{ row.label }}
                  </td>
                  <td class="px-3 py-1.5">
                    <span
                      v-if="row.clickable && row.filterField === 'action'"
                      :class="['cursor-pointer text-[13px] font-medium transition-colors', actionColorClass]"
                      @click="addFilter(row.filterField!, row.filterValue!)"
                    >{{ row.value }}</span>
                    <span
                      v-else-if="row.clickable"
                      class="cursor-pointer text-[13px] text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
                      @click="addFilter(row.filterField!, row.filterValue!)"
                    >{{ row.value }}</span>
                    <span v-else class="text-[13px] text-gray-900 dark:text-gray-100">{{ row.value }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- SECTION: Additional (username, policy_id) -->
        <div v-if="additionalRows.length > 0" class="pt-3">
          <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.additional_section') }}
          </h3>
          <div class="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
            <table class="w-full text-sm">
              <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr v-for="row in additionalRows" :key="row.label" class="hover:bg-gray-50 dark:hover:bg-gray-900/50">
                  <td class="w-28 whitespace-nowrap px-3 py-1.5 text-[11px] font-medium text-gray-500 dark:text-gray-400">
                    {{ row.label }}
                  </td>
                  <td class="px-3 py-1.5">
                    <span
                      v-if="row.clickable"
                      class="cursor-pointer text-[13px] text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
                      @click="addFilter(row.filterField!, row.filterValue!)"
                    >{{ row.value }}</span>
                    <span v-else class="text-[13px] text-gray-900 dark:text-gray-100">{{ row.value }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- SECTION: JSON View (collapsible) -->
        <div class="pt-3">
          <button
            class="flex w-full items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
            @click="showJsonView = !showJsonView"
          >
            <FontAwesomeIcon :icon="showJsonView ? faChevronDown : faChevronRight" class="h-2.5 w-2.5" />
            <FontAwesomeIcon :icon="faCode" class="h-3 w-3" />
            {{ t('standalone.event_logs.detail.json_view') }}
          </button>
          <pre
            v-if="showJsonView"
            class="mt-2 max-h-64 overflow-auto rounded-lg border border-gray-200 bg-gray-50 p-3 font-mono text-[11px] leading-relaxed text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            style="white-space: pre-wrap; word-break: break-all"
          >{{ JSON.stringify(event, null, 2) }}</pre>
        </div>

        <!-- SECTION: Raw Log -->
        <div class="pt-3">
          <div class="flex items-center justify-between">
            <button
              class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
              @click="showRawLog = !showRawLog"
            >
              <FontAwesomeIcon :icon="showRawLog ? faChevronDown : faChevronRight" class="h-2.5 w-2.5" />
              {{ t('standalone.event_logs.detail.raw_log') }}
            </button>
            <NeButton
              v-if="event.raw_log && showRawLog"
              kind="tertiary"
              size="sm"
              @click="copyRawLog"
            >
              <template #prefix>
                <FontAwesomeIcon :icon="copied ? faCheck : faCopy" class="h-3 w-3" aria-hidden="true" />
              </template>
              {{ copied ? t('standalone.event_logs.detail.copied') : t('standalone.event_logs.detail.copy_raw_log') }}
            </NeButton>
          </div>

          <NeSkeleton v-if="loading && showRawLog" :lines="3" size="sm" class="mt-2" />

          <pre
            v-else-if="showRawLog && event.raw_log"
            class="mt-2 max-h-48 overflow-auto rounded-lg border border-gray-200 bg-gray-50 p-3 font-mono text-[11px] leading-relaxed text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            style="white-space: pre-wrap; word-break: break-all"
          >{{ event.raw_log }}</pre>

          <p
            v-else-if="showRawLog && !event.raw_log"
            class="mt-2 rounded-lg border border-dashed border-gray-200 px-4 py-3 text-center text-xs italic text-gray-400 dark:border-gray-700 dark:text-gray-500"
          >
            {{ t('standalone.event_logs.detail.no_raw_log') }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
