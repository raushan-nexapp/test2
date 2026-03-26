<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import {
  NeButton,
  NeTextInput,
  NeCombobox,
  NeBadge
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const notificationsStore = useNotificationsStore()

const domain = ref('')
const server = ref('')
const recordType = ref('A')
const rawOutput = ref('')
const loading = ref(false)
const completed = ref(false)
const showRaw = ref(false)

let intervalId: ReturnType<typeof setInterval> | null = null

interface DnsRecord {
  name: string
  type: string
  value: string
  ttl: string
}

const records = ref<DnsRecord[]>([])
const queryTime = ref('')
const serverUsed = ref('')

const recordTypeOptions = [
  { label: 'A (IPv4)', id: 'A' },
  { label: 'AAAA (IPv6)', id: 'AAAA' },
  { label: 'MX (Mail)', id: 'MX' },
  { label: 'NS (Nameserver)', id: 'NS' },
  { label: 'TXT (Text)', id: 'TXT' },
  { label: 'CNAME (Alias)', id: 'CNAME' },
  { label: 'SOA (Authority)', id: 'SOA' },
  { label: 'PTR (Reverse)', id: 'PTR' },
  { label: 'SRV (Service)', id: 'SRV' },
  { label: 'ANY (All)', id: 'ANY' }
]

const parseNslookupOutput = (text: string) => {
  records.value = []
  queryTime.value = ''
  serverUsed.value = ''

  const lines = text.split('\n')

  // Extract server info
  for (const line of lines) {
    if (line.startsWith('Server:')) {
      serverUsed.value = line.replace('Server:', '').trim()
    }
  }

  // Parse answer section — nslookup format:
  // Name:   example.com
  // Address: 93.184.216.34
  let inAnswer = false
  let currentName = ''

  for (const line of lines) {
    const trimmed = line.trim()

    if (trimmed.startsWith('Non-authoritative answer:') || trimmed.startsWith('Name:')) {
      inAnswer = true
    }

    if (inAnswer) {
      if (trimmed.startsWith('Name:')) {
        currentName = trimmed.replace('Name:', '').trim()
      } else if (trimmed.startsWith('Address:') || trimmed.startsWith('address:')) {
        const addr = trimmed.replace(/^[Aa]ddress:\s*/, '').trim()
        if (addr && !addr.includes('#')) {
          records.value.push({
            name: currentName || domain.value,
            type: addr.includes(':') ? 'AAAA' : 'A',
            value: addr,
            ttl: ''
          })
        }
      } else if (trimmed.includes('mail exchanger') || trimmed.includes('MX')) {
        // MX record: "example.com mail exchanger = 10 mail.example.com."
        const mxMatch = trimmed.match(/mail exchanger\s*=\s*(\d+)\s+(\S+)/)
        if (mxMatch) {
          records.value.push({
            name: currentName || domain.value,
            type: 'MX',
            value: mxMatch[1]! + ' ' + mxMatch[2]!,
            ttl: ''
          })
        }
      } else if (trimmed.includes('nameserver')) {
        const nsMatch = trimmed.match(/nameserver\s*=\s*(\S+)/)
        if (nsMatch) {
          records.value.push({
            name: currentName || domain.value,
            type: 'NS',
            value: nsMatch[1]!,
            ttl: ''
          })
        }
      } else if (trimmed.includes('text =')) {
        const txtMatch = trimmed.match(/text\s*=\s*"(.+)"/)
        if (txtMatch) {
          records.value.push({
            name: currentName || domain.value,
            type: 'TXT',
            value: txtMatch[1]!,
            ttl: ''
          })
        }
      } else if (trimmed.includes('canonical name')) {
        const cnMatch = trimmed.match(/canonical name\s*=\s*(\S+)/)
        if (cnMatch) {
          records.value.push({
            name: currentName || domain.value,
            type: 'CNAME',
            value: cnMatch[1]!,
            ttl: ''
          })
        }
      }
    }
  }
}

const pollResult = async () => {
  try {
    const res = await ubusCall('ns.dnslookup', 'get-result')
    const data = res.data

    if (!data) return

    if (data.output) {
      rawOutput.value = data.output
      parseNslookupOutput(data.output)
    }

    if (data.status === 'completed') {
      completed.value = true
      stopPolling()
    } else if (data.status === 'idle' && !rawOutput.value) {
      stopPolling()
    }
  } catch (err) {
    console.error('Error polling DNS:', err)
  }
}

const runLookup = async () => {
  if (!domain.value.trim()) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Please enter a domain name.',
      kind: 'warning'
    })
    return
  }

  loading.value = true
  completed.value = false
  rawOutput.value = ''
  records.value = []
  queryTime.value = ''
  serverUsed.value = ''

  try {
    const payload: Record<string, string> = {
      domain: domain.value.trim(),
      type: recordType.value
    }
    if (server.value.trim()) {
      payload.server = server.value.trim()
    }

    const res = await ubusCall('ns.dnslookup', 'run', payload)

    if (res.data?.result === 'started') {
      startPolling()
    } else {
      loading.value = false
      notificationsStore.createNotification({
        title: 'Error',
        description: res.data?.message || 'Failed to start DNS lookup.',
        kind: 'error'
      })
    }
  } catch (err) {
    console.error('Error starting DNS lookup:', err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to start DNS lookup.',
      kind: 'error'
    })
    loading.value = false
  }
}

const startPolling = () => {
  if (intervalId) clearInterval(intervalId)
  intervalId = setInterval(pollResult, 1000)
}

const stopPolling = () => {
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
  loading.value = false
}

onUnmounted(() => {
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
})
</script>

<template>
  <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
    <!-- Header -->
    <h4 class="mb-4 text-sm font-semibold text-gray-900 dark:text-gray-100">
      <FontAwesomeIcon :icon="['fas', 'magnifying-glass']" class="mr-2 h-4 w-4 text-violet-500" aria-hidden="true" />
      DNS Lookup
    </h4>

    <!-- Input Fields -->
    <div class="mb-4 rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NeTextInput v-model="domain" label="Domain Name" placeholder="e.g. google.com"
          :disabled="loading" />
        <NeTextInput v-model="server" label="DNS Server (optional)" placeholder="e.g. 8.8.8.8"
          :disabled="loading" />
        <NeCombobox v-model="recordType" :options="recordTypeOptions"
          label="Record Type" :noResultsLabel="'No results'" :limitedOptionsLabel="'More'"
          :noOptionsLabel="'None'" :selected-label="'Selected'" :user-input-label="'Custom'"
          :optionalLabel="'Optional'" :disabled="loading" />
      </div>
    </div>

    <!-- Action Button -->
    <div class="flex items-center gap-3 mb-5">
      <NeButton kind="primary" @click="runLookup" :loading="loading" :disabled="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'play']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Lookup
      </NeButton>
    </div>

    <!-- Phase Indicator -->
    <div v-if="loading" class="mb-4 flex items-center gap-2">
      <span class="relative flex h-2.5 w-2.5">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75"></span>
        <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-500"></span>
      </span>
      <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
        Resolving {{ domain }}...
      </span>
    </div>

    <!-- DNS Server Used -->
    <div v-if="serverUsed" class="mb-3 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
      <FontAwesomeIcon :icon="['fas', 'server']" class="h-3 w-3" aria-hidden="true" />
      Server: {{ serverUsed }}
    </div>

    <!-- Results Table -->
    <div v-if="records.length > 0" class="mb-4">
      <div class="rounded-md border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
        <!-- Header -->
        <div class="grid grid-cols-12 gap-2 border-b border-gray-200 px-4 py-2.5 text-xs font-semibold text-gray-500 dark:border-gray-700 dark:text-gray-400">
          <div class="col-span-1">#</div>
          <div class="col-span-2">Type</div>
          <div class="col-span-4">Name</div>
          <div class="col-span-5">Value</div>
        </div>
        <!-- Rows -->
        <div v-for="(rec, idx) in records" :key="idx"
          class="grid grid-cols-12 gap-2 items-center px-4 py-2.5 border-b border-gray-100 last:border-0 dark:border-gray-700/50"
          :class="idx % 2 === 0 ? 'bg-white dark:bg-gray-900/30' : ''">
          <div class="col-span-1 text-xs font-bold text-gray-500 dark:text-gray-400">{{ idx + 1 }}</div>
          <div class="col-span-2">
            <NeBadge :kind="rec.type === 'A' || rec.type === 'AAAA' ? 'success' :
              rec.type === 'MX' ? 'warning' :
              rec.type === 'CNAME' ? 'info' : 'secondary'"
              :text="rec.type" />
          </div>
          <div class="col-span-4 text-xs text-gray-700 dark:text-gray-300 truncate font-mono">{{ rec.name }}</div>
          <div class="col-span-5 text-xs text-gray-900 dark:text-gray-100 truncate font-mono font-medium">{{ rec.value }}</div>
        </div>
      </div>
    </div>

    <!-- No Records -->
    <div v-if="completed && records.length === 0 && rawOutput" class="mb-4">
      <div class="rounded-md border border-amber-200 bg-amber-50 p-3 text-center dark:border-amber-800 dark:bg-amber-900/20">
        <span class="text-sm text-amber-700 dark:text-amber-300">No records found for {{ domain }}</span>
      </div>
    </div>

    <!-- Completed Badge -->
    <div v-if="completed && records.length > 0" class="mb-4">
      <NeBadge kind="success" :text="records.length + ' record' + (records.length > 1 ? 's' : '') + ' found'" />
    </div>

    <!-- Raw output toggle -->
    <div v-if="rawOutput" class="mb-2">
      <button @click="showRaw = !showRaw"
        class="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
        <FontAwesomeIcon :icon="['fas', showRaw ? 'chevron-up' : 'chevron-down']" class="h-3 w-3" aria-hidden="true" />
        {{ showRaw ? 'Hide' : 'Show' }} raw output
      </button>
    </div>

    <!-- Raw Output -->
    <div v-if="rawOutput && showRaw"
      class="max-h-48 overflow-y-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800 whitespace-pre-wrap dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
    >{{ rawOutput }}</div>
  </div>
</template>
