<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import axios from 'axios'
import {
  getAxiosErrorMessage,
  NeButton,
  NeTextInput,
  NeBadge
} from '@nethesis/vue-components'
import { getExtappApiEndpoint } from '@/lib/config'
import { useNotificationsStore } from '@/stores/notifications'
import { validateIpInput } from '@/lib/validation'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const notificationsStore = useNotificationsStore()

const pingIP = ref('')
const sipIP = ref('')
const apiResponses = ref<string[]>([])
const responseContainer = ref<HTMLElement | null>(null)
const loading = ref(false)
const completed = ref(false)
const showRaw = ref(false)
let intervalId: ReturnType<typeof setInterval> | null = null
let responseCount = 0

// Parsed hop structure
interface TracerouteHop {
  hop: number
  host: string
  ip: string
  rtts: number[]
  avgRtt: number
  timeout: boolean
}

const hops = ref<TracerouteHop[]>([])

const scrollToBottom = async () => {
  await nextTick()
  const container = responseContainer.value
  if (container) {
    container.scrollTop = container.scrollHeight
  }
}

watch(apiResponses, () => {
  scrollToBottom()
})

// Parse a single traceroute line into a hop object
const parseHopLine = (line: string): TracerouteHop | null => {
  const trimmed = line.trim()
  if (!trimmed) return null

  // Match: " 1  hostname (IP)  1.234 ms  2.345 ms  3.456 ms"
  // Or:    " 1  IP (IP)  1.234 ms  ..."
  // Or:    " 1  * * *"
  const hopMatch = trimmed.match(/^\s*(\d+)\s+(.+)$/)
  if (!hopMatch) return null

  const hopNum = parseInt(hopMatch[1]!)
  const rest = hopMatch[2]!

  // Check for timeout
  if (/^\*\s+\*\s+\*/.test(rest)) {
    return { hop: hopNum, host: '*', ip: '*', rtts: [], avgRtt: -1, timeout: true }
  }

  // Extract host and IP
  let host = ''
  let ip = ''
  const hostIpMatch = rest.match(/^(\S+)\s+\(([^)]+)\)/)
  if (hostIpMatch) {
    host = hostIpMatch[1]!
    ip = hostIpMatch[2]!
  } else {
    // Just IP, no hostname
    const ipOnly = rest.match(/^(\d+\.\d+\.\d+\.\d+)/)
    if (ipOnly) {
      host = ipOnly[1]!
      ip = ipOnly[1]!
    }
  }

  // Extract RTT values
  const rttMatches = rest.matchAll(/([\d.]+)\s*ms/g)
  const rtts: number[] = []
  for (const m of rttMatches) {
    rtts.push(parseFloat(m[1]!))
  }

  const avgRtt = rtts.length > 0 ? rtts.reduce((a, b) => a + b, 0) / rtts.length : -1

  return { hop: hopNum, host, ip, rtts, avgRtt, timeout: false }
}

// Latency color based on avg RTT
const getLatencyColor = (avgRtt: number): string => {
  if (avgRtt < 0) return 'text-gray-400 dark:text-gray-500'
  if (avgRtt < 5) return 'text-emerald-600 dark:text-emerald-400'
  if (avgRtt < 20) return 'text-green-600 dark:text-green-400'
  if (avgRtt < 50) return 'text-amber-600 dark:text-amber-400'
  if (avgRtt < 100) return 'text-orange-600 dark:text-orange-400'
  return 'text-red-600 dark:text-red-400'
}

const getLatencyBg = (avgRtt: number): string => {
  if (avgRtt < 0) return 'bg-gray-200 dark:bg-gray-700'
  if (avgRtt < 5) return 'bg-emerald-500'
  if (avgRtt < 20) return 'bg-green-500'
  if (avgRtt < 50) return 'bg-amber-500'
  if (avgRtt < 100) return 'bg-orange-500'
  return 'bg-red-500'
}

const getNodeBorder = (avgRtt: number): string => {
  if (avgRtt < 0) return 'border-gray-300 dark:border-gray-600'
  if (avgRtt < 5) return 'border-emerald-500'
  if (avgRtt < 20) return 'border-green-500'
  if (avgRtt < 50) return 'border-amber-500'
  if (avgRtt < 100) return 'border-orange-500'
  return 'border-red-500'
}

const getBadgeKind = (avgRtt: number): 'secondary' | 'success' | 'warning' | 'error' => {
  if (avgRtt < 0) return 'secondary'
  if (avgRtt < 20) return 'success'
  if (avgRtt < 50) return 'warning'
  return 'error'
}

// Bar width as percentage (max 100ms = 100%)
const getBarWidth = (avgRtt: number): string => {
  if (avgRtt < 0) return '0%'
  const pct = Math.min((avgRtt / 100) * 100, 100)
  return `${Math.max(pct, 4)}%`
}

// Summary stats
const totalHops = computed(() => hops.value.length)
const reachedDestination = computed(() => {
  if (hops.value.length === 0) return false
  const last = hops.value[hops.value.length - 1]
  return last?.ip === pingIP.value.trim()
})
const timeoutCount = computed(() => hops.value.filter(h => h.timeout).length)
const avgLatency = computed(() => {
  const valid = hops.value.filter(h => h.avgRtt > 0)
  if (valid.length === 0) return 0
  return valid.reduce((s, h) => s + h.avgRtt, 0) / valid.length
})
const maxLatency = computed(() => {
  const valid = hops.value.filter(h => h.avgRtt > 0)
  if (valid.length === 0) return 0
  return Math.max(...valid.map(h => h.avgRtt))
})

const getLists = async () => {
  try {
    const response = await axios.post(`${getExtappApiEndpoint()}/traceroute`, {
      method: 'get-config',
      payload: {}
    })

    if (response.data.code !== 200) {
      console.error('Error:', response.data.message || 'Unknown error')
      return
    }

    const result = response.data.data?.result

    if (!result || String(result).trim() === '') {
      stopFetching()
      return
    }

    apiResponses.value.push(result)
    responseCount++

    // Parse the hop line
    const hop = parseHopLine(result)
    if (hop) {
      hops.value.push(hop)
    }

    if (String(result).includes('ping: bind: Address not available')) {
      stopFetching()
      return
    }

    if (responseCount > 1) {
      const ipMatch = result.match(/\(([^)]+)\)/)
      if (ipMatch && ipMatch[1] === pingIP.value.trim()) {
        completed.value = true
        stopFetching()
      }
    }
  } catch (err) {
    const msg = getAxiosErrorMessage(err)
    console.error('Error fetching data:', msg)
  }
}

const saveNetworkConfig = async () => {
  loading.value = true
  completed.value = false
  apiResponses.value = []
  hops.value = []
  responseCount = 0

  try {
    if (!pingIP.value || !sipIP.value) {
      notificationsStore.createNotification({
        title: 'Warning',
        description: 'Please enter both Source and Destination IP.',
        kind: 'warning'
      })
      loading.value = false
      return
    }

    const payload = {
      method: 'set-config',
      payload: {
        sip: sipIP.value,
        dip: pingIP.value
      }
    }

    const response = await axios.post(`${getExtappApiEndpoint()}/traceroute`, payload)
    if (response.data.code === 200) {
      getLists()
      startFetching()
    }
  } catch (err) {
    const msg = getAxiosErrorMessage(err)
    console.error('Error saving data:', msg)
  } finally {
    loading.value = false
  }
}

const startFetching = () => {
  if (intervalId) clearInterval(intervalId)
  intervalId = setInterval(getLists, 1000)
}

const stopFetching = async () => {
  try {
    const payload = {
      method: 'delete-config',
      payload: {}
    }
    const response = await axios.post(`${getExtappApiEndpoint()}/traceroute`, payload)
    if (response.data.code === 200 && intervalId) {
      clearInterval(intervalId)
      intervalId = null
    }
  } catch (err) {
    const msg = getAxiosErrorMessage(err)
    console.error('Error stopping data:', msg)
  }

  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
}
</script>

<template>
  <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
    <!-- Header -->
    <h4 class="mb-4 text-sm font-semibold text-gray-900 dark:text-gray-100">
      <FontAwesomeIcon :icon="['fas', 'route']" class="mr-2 h-4 w-4 text-cyan-500" aria-hidden="true" />
      Trace Route
    </h4>

    <!-- Input Fields -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 mb-4">
      <NeTextInput
        @input="validateIpInput"
        v-model="sipIP"
        label="Source IP"
        placeholder="e.g. 192.168.1.1"
        :disabled="loading"
      />
      <NeTextInput
        @input="validateIpInput"
        v-model="pingIP"
        label="Destination IP"
        placeholder="e.g. 8.8.8.8"
        :disabled="loading"
      />
    </div>

    <!-- Action Buttons -->
    <div class="flex items-center gap-3 mb-5">
      <NeButton kind="primary" @click="saveNetworkConfig" :loading="loading" :disabled="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'play']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Traceroute
      </NeButton>
      <NeButton kind="tertiary" @click="stopFetching">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'stop']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Stop
      </NeButton>
    </div>

    <!-- Phase Indicator -->
    <div v-if="loading || (hops.length > 0 && !completed)" class="mb-4 flex items-center gap-2">
      <span class="relative flex h-2.5 w-2.5">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75"></span>
        <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-cyan-500"></span>
      </span>
      <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
        Tracing route to {{ pingIP }}... ({{ hops.length }} hops discovered)
      </span>
    </div>

    <!-- Summary Stats -->
    <div v-if="hops.length > 0" class="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-md border border-gray-200 bg-gray-50 p-3 text-center dark:border-gray-700 dark:bg-gray-800/50">
        <div class="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">Total Hops</div>
        <div class="text-lg font-bold text-gray-900 dark:text-gray-100">{{ totalHops }}</div>
      </div>
      <div class="rounded-md border p-3 text-center"
        :class="reachedDestination
          ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20'
          : 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20'">
        <div class="mb-1 text-xs font-medium"
          :class="reachedDestination ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'">
          Status
        </div>
        <div class="text-sm font-bold"
          :class="reachedDestination ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'">
          {{ completed ? (reachedDestination ? 'Reached' : 'Incomplete') : 'Tracing...' }}
        </div>
      </div>
      <div class="rounded-md border border-blue-200 bg-blue-50 p-3 text-center dark:border-blue-800 dark:bg-blue-900/20">
        <div class="mb-1 text-xs font-medium text-blue-600 dark:text-blue-400">Avg Latency</div>
        <div class="text-lg font-bold text-blue-700 dark:text-blue-300">
          {{ avgLatency > 0 ? avgLatency.toFixed(1) + ' ms' : '—' }}
        </div>
      </div>
      <div class="rounded-md border border-gray-200 bg-gray-50 p-3 text-center dark:border-gray-700 dark:bg-gray-800/50">
        <div class="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">Timeouts</div>
        <div class="text-lg font-bold" :class="timeoutCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-gray-100'">
          {{ timeoutCount }}
        </div>
      </div>
    </div>

    <!-- Visual Hop Map -->
    <div v-if="hops.length > 0" class="mb-4">
      <div class="rounded-md border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
        <!-- Table Header -->
        <div class="grid grid-cols-12 gap-2 border-b border-gray-200 px-4 py-2.5 text-xs font-semibold text-gray-500 dark:border-gray-700 dark:text-gray-400">
          <div class="col-span-1">#</div>
          <div class="col-span-3">Host / IP</div>
          <div class="col-span-4">Latency</div>
          <div class="col-span-2 text-center">Avg RTT</div>
          <div class="col-span-2 text-center">Status</div>
        </div>

        <!-- Hop Rows -->
        <div v-for="(hop, idx) in hops" :key="idx"
          class="grid grid-cols-12 gap-2 items-center px-4 py-2.5 border-b border-gray-100 last:border-0 dark:border-gray-700/50"
          :class="idx % 2 === 0 ? 'bg-white dark:bg-gray-900/30' : ''">

          <!-- Hop Number with color dot -->
          <div class="col-span-1 flex items-center gap-1.5">
            <span class="inline-flex h-2 w-2 rounded-full" :class="getLatencyBg(hop.avgRtt)"></span>
            <span class="text-xs font-bold text-gray-700 dark:text-gray-300">{{ hop.hop }}</span>
          </div>

          <!-- Host / IP -->
          <div class="col-span-3">
            <template v-if="hop.timeout">
              <span class="text-xs text-gray-400 dark:text-gray-500">* * * (timeout)</span>
            </template>
            <template v-else>
              <div class="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                {{ hop.host !== hop.ip ? hop.host : '' }}
              </div>
              <div class="text-xs text-gray-500 dark:text-gray-400 font-mono truncate">{{ hop.ip }}</div>
            </template>
          </div>

          <!-- Latency Bar -->
          <div class="col-span-4">
            <template v-if="!hop.timeout">
              <div class="flex items-center gap-2">
                <div class="flex-1 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                  <div class="h-full rounded-full transition-all duration-300"
                    :class="getLatencyBg(hop.avgRtt)"
                    :style="{ width: getBarWidth(hop.avgRtt) }">
                  </div>
                </div>
                <div class="flex gap-1 text-xs text-gray-400 dark:text-gray-500 font-mono whitespace-nowrap">
                  <span v-for="(rtt, ri) in hop.rtts" :key="ri">{{ rtt.toFixed(1) }}</span>
                </div>
              </div>
            </template>
            <template v-else>
              <div class="h-2 rounded-full bg-gray-200 dark:bg-gray-700"></div>
            </template>
          </div>

          <!-- Avg RTT -->
          <div class="col-span-2 text-center">
            <span class="text-xs font-bold" :class="getLatencyColor(hop.avgRtt)">
              {{ hop.avgRtt > 0 ? hop.avgRtt.toFixed(1) + ' ms' : '—' }}
            </span>
          </div>

          <!-- Status Badge -->
          <div class="col-span-2 text-center">
            <NeBadge v-if="hop.timeout" kind="error" text="Timeout" />
            <NeBadge v-else :kind="getBadgeKind(hop.avgRtt)"
              :text="hop.avgRtt < 20 ? 'Good' : hop.avgRtt < 50 ? 'Fair' : 'Slow'" />
          </div>
        </div>
      </div>
    </div>

    <!-- Completed Badge -->
    <div v-if="completed" class="mb-4">
      <NeBadge kind="success" :text="reachedDestination ? 'Route Complete' : 'Trace Finished'" />
    </div>

    <!-- Raw output toggle -->
    <div v-if="apiResponses.length > 0" class="mb-2">
      <button @click="showRaw = !showRaw"
        class="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
        <FontAwesomeIcon :icon="['fas', showRaw ? 'chevron-up' : 'chevron-down']" class="h-3 w-3" aria-hidden="true" />
        {{ showRaw ? 'Hide' : 'Show' }} raw output
      </button>
    </div>

    <!-- Raw Terminal Output (collapsed) -->
    <div
      v-if="apiResponses.length > 0 && showRaw"
      ref="responseContainer"
      class="max-h-48 overflow-y-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
    >
      <div v-for="(response, index) in apiResponses" :key="index" class="py-0.5">
        {{ response }}
      </div>
    </div>
  </div>
</template>
