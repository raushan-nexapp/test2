<!--
  SD-WAN Agent Log viewer — real-time filtered log from /tmp/log/messages
  Shows only OpenWISP, ZeroTier, failover, and bonding entries.
  Polls every 2s when live-tail is enabled.
-->
<script lang="ts" setup>
import {
  NeCombobox,
  type NeComboboxOption,
  NeInlineNotification,
  NeTooltip,
  NeTextInput,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { NeToggle } from '@nethesis/vue-components'
import { NeButton } from '@nethesis/vue-components'
import { useI18n } from 'vue-i18n'
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'

// Patterns that identify SD-WAN agent log entries
const SDWAN_PATTERNS = [
  'openwisp',
  'zerotier',
  'zt-identity',
  'zt-network',
  'wireguard',
  'wg0',
  'wg1',
  'wg-quick',
  'vxlan',
  'ns-failover',
  'ns-watchdog',
  'ns-bonding',
  'nsbond',
  'ns.bonding',
  'ns.ha',
  'ns-ha',
  'ns-api',
  'keepalived',
  'vrrp',
  'frr',
  'bgpd',
  'ospfd',
  'ipsec',
  'strongswan',
  'charon',
  'sdwan-zt',
  'sdwan-ow',
  'mgmt-zt',
  'mgmt-wg',
  'mgmt-watchdog',
  'dpi-sink'
]

const GREP_PATTERN = SDWAN_PATTERNS.join('\\|')

const limitOptions: NeComboboxOption[] = [
  { id: '50', label: '50 lines' },
  { id: '100', label: '100 lines' },
  { id: '200', label: '200 lines' },
  { id: '500', label: '500 lines' },
  { id: '1000', label: '1000 lines' }
]

const severityColors: Record<string, string> = {
  error: 'text-red-500 dark:text-red-400',
  err: 'text-red-500 dark:text-red-400',
  crit: 'text-red-600 dark:text-red-300 font-bold',
  alert: 'text-red-600 dark:text-red-300 font-bold',
  emerg: 'text-red-700 dark:text-red-200 font-bold',
  warn: 'text-amber-600 dark:text-amber-400',
  warning: 'text-amber-600 dark:text-amber-400',
  info: 'text-gray-700 dark:text-gray-300',
  notice: 'text-blue-600 dark:text-blue-400',
  debug: 'text-gray-400 dark:text-gray-500'
}

const { t } = useI18n()
const limit = ref('100')
const search = ref('')
const liveTail = ref(false)
const wrapRow = ref(true)
const pollTimer = ref<number>()
const logRef = ref<HTMLUListElement | null>(null)
const data = ref<string[]>([])
const error = ref<Error>()
const loading = ref(false)
const lastFetchTime = ref('')

const logRowStyle = computed(() => (wrapRow.value ? 'break-all' : 'whitespace-nowrap'))

// Scroll to bottom when data changes (only in live-tail mode)
watch(data, () => {
  if (liveTail.value) {
    nextTick(() => {
      if (logRef.value) {
        logRef.value.scrollTop = logRef.value.scrollHeight
      }
    })
  }
})

watch([limit, search], () => fetchData())

watch(liveTail, (on) => {
  if (on) {
    fetchData()
    pollTimer.value = window.setInterval(fetchData, 2000)
  } else {
    if (pollTimer.value) clearInterval(pollTimer.value)
  }
})

onMounted(() => fetchData())
onUnmounted(() => {
  if (pollTimer.value) clearInterval(pollTimer.value)
})

async function fetchData() {
  error.value = undefined
  if (!liveTail.value) loading.value = true
  try {
    // Use file.exec to grep SD-WAN entries from /tmp/log/messages
    const res = await ubusCall('file', 'exec', {
      command: '/bin/sh',
      params: [
        '-c',
        `grep -i '${GREP_PATTERN}' /tmp/log/messages 2>/dev/null | tail -n ${limit.value}`
      ]
    })
    const stdout = res?.data?.stdout || ''
    let lines = stdout.split('\n').filter((l: string) => l.trim())

    // Apply user search filter
    if (search.value) {
      const re = new RegExp(search.value, 'i')
      lines = lines.filter((l: string) => re.test(l))
    }

    data.value = lines
    lastFetchTime.value = new Date().toLocaleTimeString()
  } catch (err: unknown) {
    error.value = err as Error
  } finally {
    loading.value = false
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function getSeverityClass(line: string): string {
  const lower = line.toLowerCase()
  for (const [key, cls] of Object.entries(severityColors)) {
    if (lower.includes(`.${key}`) || lower.includes(`[${key}]`) || lower.includes(` ${key} `)) {
      return cls
    }
  }
  return 'text-gray-700 dark:text-gray-300'
}

function highlightEntry(entry: string): string {
  let html = escapeHtml(entry)

  // Highlight search term
  if (search.value) {
    const escapedSearch = escapeHtml(search.value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`(${escapedSearch})`, 'gi')
    html = html.replace(re, '<span class="bg-yellow-200 text-black font-semibold">$1</span>')
  }

  // Highlight service names
  for (const pattern of SDWAN_PATTERNS) {
    const re = new RegExp(`(${pattern})`, 'gi')
    html = html.replace(re, '<span class="text-indigo-500 dark:text-indigo-400 font-semibold">$1</span>')
  }

  return html
}

function downloadLogs() {
  if (!data.value.length) return
  const blob = new Blob([data.value.join('\n')], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `sdwan-agent-logs-${new Date().toISOString().slice(0, 19)}.log`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">SD-WAN Agent Logs</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">
          OpenWISP, ZeroTier, WireGuard, VXLAN, Failover, Bonding, IPsec, FRR, HA, DPI
        </p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="lastFetchTime" class="text-xs text-gray-400">
          Updated {{ lastFetchTime }}
        </span>
        <div
          class="h-2 w-2 rounded-full"
          :class="liveTail ? 'animate-pulse bg-green-500' : 'bg-gray-400'"
        />
      </div>
    </div>

    <!-- Controls -->
    <div class="grid grid-cols-1 gap-4 sm:max-w-3xl sm:grid-cols-3">
      <NeTextInput
        v-model="search"
        label="Filter"
        placeholder="Search in results..."
      >
        <template #tooltip>
          <NeTooltip>
            <template #content>Filter log entries (case-insensitive)</template>
          </NeTooltip>
        </template>
      </NeTextInput>

      <NeCombobox
        v-model="limit"
        label="Lines"
        :options="limitOptions"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />

      <div class="flex items-end gap-4">
        <NeToggle v-model="liveTail" label="Live Tail" />
        <NeToggle v-model="wrapRow" label="Wrap" />
        <NeButton size="sm" kind="tertiary" @click="downloadLogs" :disabled="!data.length">
          Export
        </NeButton>
      </div>
    </div>

    <!-- Error -->
    <NeInlineNotification
      v-if="error"
      :description="error.message"
      :title="t(getAxiosErrorMessage(error))"
      kind="error"
    />

    <!-- Loading -->
    <div v-if="loading && !liveTail" class="flex items-center gap-2 text-sm text-gray-500">
      <svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none" />
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
      Loading logs...
    </div>

    <!-- Empty state -->
    <div
      v-if="!loading && data.length === 0"
      class="rounded-md border border-gray-200 p-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400"
    >
      No SD-WAN agent logs found. The agent may not be running.
    </div>

    <!-- Log output -->
    <ul
      v-if="data.length > 0"
      ref="logRef"
      class="max-h-[70vh] divide-y divide-gray-200 overflow-y-auto rounded-md border border-gray-300 font-mono text-xs dark:divide-gray-700 dark:border-gray-600"
    >
      <li
        v-for="(entry, index) in data"
        :key="index"
        :class="[logRowStyle, getSeverityClass(entry)]"
        class="px-2 py-0.5 odd:bg-gray-50 odd:dark:bg-gray-900/50"
      >
        <span v-html="highlightEntry(entry)" />
      </li>
    </ul>

    <!-- Stats bar -->
    <div v-if="data.length > 0" class="flex items-center justify-between text-xs text-gray-400">
      <span>{{ data.length }} entries</span>
      <span>Source: /tmp/log/messages</span>
    </div>
  </div>
</template>
