<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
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

const host = ref('')
const count = ref('10')
const protocol = ref('icmp')
const maxHops = ref('30')
const rawOutput = ref('')
const loading = ref(false)
const completed = ref(false)
const showRaw = ref(false)

let intervalId: ReturnType<typeof setInterval> | null = null

interface MtrHop {
  hop: number
  host: string
  loss: number
  sent: number
  last: number
  avg: number
  best: number
  worst: number
  stdev: number
}

const hops = ref<MtrHop[]>([])

const protocolOptions = [
  { label: 'ICMP', id: 'icmp' },
  { label: 'TCP', id: 'tcp' },
  { label: 'UDP', id: 'udp' }
]

const onlyNumbers = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^0-9]/g, '')
}

const parseMtrOutput = (text: string) => {
  hops.value = []
  const lines = text.split('\n')

  // MTR report format:
  // HOST: router                     Loss%   Snt   Last   Avg  Best  Wrst StDev
  //   1.|-- gateway                   0.0%    10    0.5   0.6   0.3   1.2   0.3
  //   2.|-- 10.0.0.1                  0.0%    10    1.2   1.4   0.8   2.1   0.4

  for (const line of lines) {
    const m = line.match(/^\s*(\d+)\.\|--\s+(\S+)\s+([\d.]+)%\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/)
    if (m) {
      hops.value.push({
        hop: parseInt(m[1]!),
        host: m[2]!,
        loss: parseFloat(m[3]!),
        sent: parseInt(m[4]!),
        last: parseFloat(m[5]!),
        avg: parseFloat(m[6]!),
        best: parseFloat(m[7]!),
        worst: parseFloat(m[8]!),
        stdev: parseFloat(m[9]!)
      })
    } else {
      // Also try: "  1.|-- ???  100.0    10    0.0   0.0   0.0   0.0   0.0"
      const m2 = line.match(/^\s*(\d+)\.\|--\s+(\S+)\s+([\d.]+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/)
      if (m2) {
        hops.value.push({
          hop: parseInt(m2[1]!),
          host: m2[2]!,
          loss: parseFloat(m2[3]!),
          sent: parseInt(m2[4]!),
          last: parseFloat(m2[5]!),
          avg: parseFloat(m2[6]!),
          best: parseFloat(m2[7]!),
          worst: parseFloat(m2[8]!),
          stdev: parseFloat(m2[9]!)
        })
      }
    }
  }
}

// Latency color
const getLatencyColor = (avg: number): string => {
  if (avg <= 0) return 'text-gray-400'
  if (avg < 5) return 'text-emerald-600 dark:text-emerald-400'
  if (avg < 20) return 'text-green-600 dark:text-green-400'
  if (avg < 50) return 'text-amber-600 dark:text-amber-400'
  if (avg < 100) return 'text-orange-600 dark:text-orange-400'
  return 'text-red-600 dark:text-red-400'
}

const getLatencyBg = (avg: number): string => {
  if (avg <= 0) return 'bg-gray-300'
  if (avg < 5) return 'bg-emerald-500'
  if (avg < 20) return 'bg-green-500'
  if (avg < 50) return 'bg-amber-500'
  if (avg < 100) return 'bg-orange-500'
  return 'bg-red-500'
}

const getLossColor = (loss: number): string => {
  if (loss === 0) return 'text-emerald-600 dark:text-emerald-400'
  if (loss < 5) return 'text-amber-600 dark:text-amber-400'
  if (loss < 25) return 'text-orange-600 dark:text-orange-400'
  return 'text-red-600 dark:text-red-400'
}

const getLossBadgeKind = (loss: number): 'success' | 'warning' | 'error' => {
  if (loss === 0) return 'success'
  if (loss < 5) return 'warning'
  return 'error'
}

const getBarWidth = (avg: number): string => {
  if (avg <= 0) return '0%'
  const pct = Math.min((avg / 100) * 100, 100)
  return `${Math.max(pct, 4)}%`
}

// Summary
const avgLatency = computed(() => {
  const valid = hops.value.filter(h => h.avg > 0)
  if (valid.length === 0) return 0
  return valid.reduce((s, h) => s + h.avg, 0) / valid.length
})

const totalLoss = computed(() => {
  if (hops.value.length === 0) return 0
  return hops.value.reduce((s, h) => s + h.loss, 0) / hops.value.length
})

const worstHop = computed(() => {
  if (hops.value.length === 0) return null
  return hops.value.reduce((worst, h) => h.avg > (worst?.avg || 0) ? h : worst, hops.value[0])
})

const pollResult = async () => {
  try {
    const res = await ubusCall('ns.mtr', 'get-result')
    const data = res.data

    if (!data) return

    if (data.output) {
      rawOutput.value = data.output
      parseMtrOutput(data.output)
    }

    if (data.status === 'completed') {
      completed.value = true
      stopPolling()
    } else if (data.status === 'idle' && !rawOutput.value) {
      stopPolling()
    }
  } catch (err) {
    console.error('Error polling MTR:', err)
  }
}

const runMtr = async () => {
  if (!host.value.trim()) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Please enter the target host.',
      kind: 'warning'
    })
    return
  }

  loading.value = true
  completed.value = false
  rawOutput.value = ''
  hops.value = []

  try {
    const payload: Record<string, string> = {
      host: host.value.trim(),
      count: count.value,
      protocol: protocol.value,
      max_hops: maxHops.value
    }

    const res = await ubusCall('ns.mtr', 'run', payload)

    if (res.data?.result === 'started') {
      startPolling()
    } else {
      loading.value = false
      notificationsStore.createNotification({
        title: 'Error',
        description: res.data?.message || 'Failed to start MTR.',
        kind: 'error'
      })
    }
  } catch (err) {
    console.error('Error starting MTR:', err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to start MTR.',
      kind: 'error'
    })
    loading.value = false
  }
}

const stopMtr = async () => {
  try {
    await ubusCall('ns.mtr', 'stop')
  } catch (err) {
    console.error('Error stopping MTR:', err)
  }
  stopPolling()
}

const startPolling = () => {
  if (intervalId) clearInterval(intervalId)
  intervalId = setInterval(pollResult, 2000)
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
      <FontAwesomeIcon :icon="['fas', 'diagram-project']" class="mr-2 h-4 w-4 text-teal-500" aria-hidden="true" />
      Network Path Analysis (MTR)
    </h4>

    <!-- Input Fields -->
    <div class="mb-4 rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <NeTextInput v-model="host" label="Target Host" placeholder="e.g. 8.8.8.8 or google.com"
          :disabled="loading" />
        <NeTextInput v-model="count" label="Ping Count" placeholder="10"
          @input="onlyNumbers" :disabled="loading" />
        <NeCombobox v-model="protocol" :options="protocolOptions"
          label="Protocol" :noResultsLabel="'No results'" :limitedOptionsLabel="'More'"
          :noOptionsLabel="'None'" :selected-label="'Selected'" :user-input-label="'Custom'"
          :optionalLabel="'Optional'" :disabled="loading" />
        <NeTextInput v-model="maxHops" label="Max Hops" placeholder="30"
          @input="onlyNumbers" :disabled="loading" />
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="flex items-center gap-3 mb-5">
      <NeButton kind="primary" @click="runMtr" :loading="loading" :disabled="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'play']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Run MTR
      </NeButton>
      <NeButton v-if="loading" kind="tertiary" @click="stopMtr">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'stop']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Stop
      </NeButton>
    </div>

    <!-- Phase Indicator -->
    <div v-if="loading" class="mb-4 flex items-center gap-2">
      <span class="relative flex h-2.5 w-2.5">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-75"></span>
        <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-teal-500"></span>
      </span>
      <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
        Running path analysis to {{ host }}... ({{ count }} pings per hop)
      </span>
    </div>

    <!-- Summary Stats -->
    <div v-if="hops.length > 0" class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-md border border-gray-200 bg-gray-50 p-3 text-center dark:border-gray-700 dark:bg-gray-800/50">
        <div class="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">Total Hops</div>
        <div class="text-lg font-bold text-gray-900 dark:text-gray-100">{{ hops.length }}</div>
      </div>
      <div class="rounded-md border border-blue-200 bg-blue-50 p-3 text-center dark:border-blue-800 dark:bg-blue-900/20">
        <div class="mb-1 text-xs font-medium text-blue-600 dark:text-blue-400">Avg Latency</div>
        <div class="text-lg font-bold text-blue-700 dark:text-blue-300">{{ avgLatency.toFixed(1) }} ms</div>
      </div>
      <div class="rounded-md border p-3 text-center"
        :class="totalLoss === 0
          ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20'
          : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20'">
        <div class="mb-1 text-xs font-medium"
          :class="totalLoss === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'">
          Avg Loss
        </div>
        <div class="text-lg font-bold"
          :class="totalLoss === 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'">
          {{ totalLoss.toFixed(1) }}%
        </div>
      </div>
      <div v-if="worstHop" class="rounded-md border border-amber-200 bg-amber-50 p-3 text-center dark:border-amber-800 dark:bg-amber-900/20">
        <div class="mb-1 text-xs font-medium text-amber-600 dark:text-amber-400">Worst Hop</div>
        <div class="text-sm font-bold text-amber-700 dark:text-amber-300 truncate">
          #{{ worstHop.hop }} ({{ worstHop.avg.toFixed(1) }} ms)
        </div>
      </div>
    </div>

    <!-- Hop Table -->
    <div v-if="hops.length > 0" class="mb-4">
      <div class="rounded-md border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50 overflow-x-auto">
        <!-- Header -->
        <div class="grid grid-cols-12 gap-1 border-b border-gray-200 px-4 py-2.5 text-xs font-semibold text-gray-500 dark:border-gray-700 dark:text-gray-400 min-w-[700px]">
          <div class="col-span-1">#</div>
          <div class="col-span-3">Host</div>
          <div class="col-span-1 text-center">Loss</div>
          <div class="col-span-3">Latency</div>
          <div class="col-span-1 text-center">Best</div>
          <div class="col-span-1 text-center">Avg</div>
          <div class="col-span-1 text-center">Worst</div>
          <div class="col-span-1 text-center">StDev</div>
        </div>
        <!-- Rows -->
        <div v-for="(hop, idx) in hops" :key="idx"
          class="grid grid-cols-12 gap-1 items-center px-4 py-2 border-b border-gray-100 last:border-0 dark:border-gray-700/50 min-w-[700px]"
          :class="idx % 2 === 0 ? 'bg-white dark:bg-gray-900/30' : ''">
          <!-- Hop # -->
          <div class="col-span-1 flex items-center gap-1.5">
            <span class="inline-flex h-2 w-2 rounded-full" :class="getLatencyBg(hop.avg)"></span>
            <span class="text-xs font-bold text-gray-700 dark:text-gray-300">{{ hop.hop }}</span>
          </div>
          <!-- Host -->
          <div class="col-span-3 text-xs font-mono text-gray-900 dark:text-gray-100 truncate">
            {{ hop.host === '???' ? '* (no response)' : hop.host }}
          </div>
          <!-- Loss -->
          <div class="col-span-1 text-center">
            <NeBadge :kind="getLossBadgeKind(hop.loss)" :text="hop.loss.toFixed(1) + '%'" />
          </div>
          <!-- Latency Bar -->
          <div class="col-span-3">
            <div class="flex items-center gap-2">
              <div class="flex-1 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-300"
                  :class="getLatencyBg(hop.avg)"
                  :style="{ width: getBarWidth(hop.avg) }">
                </div>
              </div>
            </div>
          </div>
          <!-- Best -->
          <div class="col-span-1 text-center text-xs font-mono" :class="getLatencyColor(hop.best)">
            {{ hop.best > 0 ? hop.best.toFixed(1) : '—' }}
          </div>
          <!-- Avg -->
          <div class="col-span-1 text-center text-xs font-bold font-mono" :class="getLatencyColor(hop.avg)">
            {{ hop.avg > 0 ? hop.avg.toFixed(1) : '—' }}
          </div>
          <!-- Worst -->
          <div class="col-span-1 text-center text-xs font-mono" :class="getLatencyColor(hop.worst)">
            {{ hop.worst > 0 ? hop.worst.toFixed(1) : '—' }}
          </div>
          <!-- StDev -->
          <div class="col-span-1 text-center text-xs font-mono text-gray-500 dark:text-gray-400">
            {{ hop.stdev > 0 ? hop.stdev.toFixed(1) : '—' }}
          </div>
        </div>
      </div>
    </div>

    <!-- Completed Badge -->
    <div v-if="completed" class="mb-4">
      <NeBadge kind="success" text="Analysis Complete" />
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
