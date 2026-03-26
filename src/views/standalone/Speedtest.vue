<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, nextTick, watch, onMounted, onUnmounted } from 'vue'
import {
  NeButton,
  NeToggle,
  NeCombobox,
  NeBadge
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const notificationsStore = useNotificationsStore()

const rawOutput = ref('')
const responseContainer = ref<HTMLElement | null>(null)
const loading = ref(false)
const completed = ref(false)
const showOutput = ref(false)
const forceLatency = ref(true)
const disableQos = ref(false)
const wanInterface = ref('')
const wanOptions = ref<{ label: string; id: string }[]>([])
const phase = ref<'idle' | 'latency' | 'download' | 'upload' | 'done'>('idle')
let intervalId: ReturnType<typeof setInterval> | null = null

// Parsed results (numeric)
const downloadMbps = ref(0)
const uploadMbps = ref(0)
const pingMs = ref(0)
const jitterMs = ref(0)
const serverInfo = ref('')
// Live speed during test
const liveSpeed = ref(0)

// Gauge config — max scale in Mbps
const gaugeMax = 200

const downloadPct = computed(() => Math.min((downloadMbps.value / gaugeMax) * 100, 100))
const uploadPct = computed(() => Math.min((uploadMbps.value / gaugeMax) * 100, 100))
const livePct = computed(() => Math.min((liveSpeed.value / gaugeMax) * 100, 100))

// SVG arc helper for semi-circle gauge (180 degrees)
const describeArc = (pct: number): string => {
  const r = 70
  const cx = 80
  const cy = 80
  const startAngle = -180
  const endAngle = startAngle + (pct / 100) * 180
  const startRad = (startAngle * Math.PI) / 180
  const endRad = (endAngle * Math.PI) / 180
  const x1 = cx + r * Math.cos(startRad)
  const y1 = cy + r * Math.sin(startRad)
  const x2 = cx + r * Math.cos(endRad)
  const y2 = cy + r * Math.sin(endRad)
  const largeArc = pct > 50 ? 1 : 0
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`
}

const scrollToBottom = async () => {
  await nextTick()
  const container = responseContainer.value
  if (container) {
    container.scrollTop = container.scrollHeight
  }
}

watch(rawOutput, () => {
  scrollToBottom()
})

onMounted(() => {
  fetchInterfaces()
})

const fetchInterfaces = async () => {
  try {
    const res = await ubusCall('ns.speedtest', 'list-interfaces')
    if (res.data?.interfaces) {
      wanOptions.value = res.data.interfaces.map((iface: string) => ({
        label: iface,
        id: iface
      }))
    }
  } catch {
    // Interface list is optional
  }
}

const parseResults = (text: string) => {
  // Detect phase
  if (text.includes('Testing upload')) {
    phase.value = 'upload'
  } else if (text.includes('Testing download')) {
    phase.value = 'download'
  } else if (text.includes('Finding fastest') || text.includes('Ping:')) {
    phase.value = 'latency'
  }

  // Live speed from "Testing download speed (4): 79.51 Mbit/s" lines
  const liveLines = text.match(/Testing (?:download|upload) speed \(\d+\):\s+([\d.]+)\s+Mbit\/s/g)
  if (liveLines && liveLines.length > 0) {
    const lastLine = liveLines[liveLines.length - 1]!
    const m = lastLine.match(/([\d.]+)\s+Mbit\/s/)
    if (m) liveSpeed.value = parseFloat(m[1]!)
  }

  // Final download line
  const dlMatch = text.match(/^Download:\s+([\d.]+)\s+(\S+\/s)/m)
  if (dlMatch) {
    downloadMbps.value = parseFloat(dlMatch[1]!)
    liveSpeed.value = 0
  }

  // Final upload line
  const ulMatch = text.match(/^Upload:\s+([\d.]+)\s+(\S+\/s)/m)
  if (ulMatch) {
    uploadMbps.value = parseFloat(ulMatch[1]!)
    liveSpeed.value = 0
  }

  // Ping
  const pingMatch = text.match(/^Ping:\s+([\d.]+)\s*ms/m)
  if (pingMatch) pingMs.value = parseFloat(pingMatch[1]!)

  // Jitter
  const jitMatch = text.match(/^Jitter:\s+([\d.]+)\s*ms/m)
  if (jitMatch) jitterMs.value = parseFloat(jitMatch[1]!)

  // Server
  const srvMatch = text.match(/^Server\s+#\d+:\s+(.+?)(?:\n|$)/m)
  if (srvMatch) serverInfo.value = srvMatch[1]!.trim()
}

const pollResult = async () => {
  try {
    const res = await ubusCall('ns.speedtest', 'get-result')
    const data = res.data

    if (!data) return

    if (data.output) {
      rawOutput.value = data.output
      parseResults(data.output)
    }

    if (data.status === 'completed') {
      completed.value = true
      phase.value = 'done'
      liveSpeed.value = 0
      stopPolling()
    } else if (data.status === 'idle' && !rawOutput.value) {
      stopPolling()
    }
  } catch (err) {
    console.error('Error polling speedtest:', err)
  }
}

const runSpeedtest = async () => {
  loading.value = true
  completed.value = false
  showOutput.value = false
  rawOutput.value = ''
  downloadMbps.value = 0
  uploadMbps.value = 0
  pingMs.value = 0
  jitterMs.value = 0
  serverInfo.value = ''
  liveSpeed.value = 0
  phase.value = 'latency'

  try {
    const payload: Record<string, string> = {}
    if (forceLatency.value) payload.force_latency = '1'
    if (disableQos.value) payload.disable_qos = '1'
    if (wanInterface.value) payload.interface = wanInterface.value

    const res = await ubusCall('ns.speedtest', 'run', payload)

    if (res.data?.result === 'started') {
      startPolling()
    } else {
      loading.value = false
      phase.value = 'idle'
      notificationsStore.createNotification({
        title: 'Error',
        description: 'Failed to start speed test.',
        kind: 'error'
      })
    }
  } catch (err) {
    console.error('Error starting speedtest:', err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to start speed test.',
      kind: 'error'
    })
    loading.value = false
    phase.value = 'idle'
  }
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

const stopSpeedtest = async () => {
  try {
    await ubusCall('ns.speedtest', 'stop')
  } catch (err) {
    console.error('Error stopping speedtest:', err)
  }
  stopPolling()
  phase.value = 'idle'
  liveSpeed.value = 0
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
      <FontAwesomeIcon :icon="['fas', 'gauge-high']" class="mr-2 h-4 w-4 text-indigo-500" aria-hidden="true" />
      Internet Speed Test
    </h4>

    <!-- Options -->
    <div class="mb-4 rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NeToggle v-model="forceLatency" :label="forceLatency ? 'Enabled' : 'Disabled'"
          :topLabel="'Force Latency Test'" :disabled="loading" />
        <NeToggle v-model="disableQos" :label="disableQos ? 'Yes' : 'No'"
          :topLabel="'Disable QoS During Test'" :disabled="loading" />
        <div v-if="wanOptions.length > 0">
          <NeCombobox v-model="wanInterface" :options="[{ label: 'Auto (Default)', id: '' }, ...wanOptions]"
            :label="'WAN Interface'" :noResultsLabel="'No results'" :limitedOptionsLabel="'More options'"
            :noOptionsLabel="'No interfaces'" :selected-label="'Selected'" :user-input-label="'Custom'"
            :optionalLabel="'Optional'" :disabled="loading" />
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="flex items-center gap-3 mb-5">
      <NeButton kind="primary" @click="runSpeedtest" :loading="loading" :disabled="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'play']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Run Speed Test
      </NeButton>
      <NeButton v-if="loading" kind="tertiary" @click="stopSpeedtest">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'stop']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Stop
      </NeButton>
    </div>

    <!-- Phase Indicator -->
    <div v-if="loading" class="mb-5 flex items-center gap-3">
      <div class="flex items-center gap-2">
        <span class="relative flex h-2.5 w-2.5">
          <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75"></span>
          <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-indigo-500"></span>
        </span>
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ phase === 'latency' ? 'Finding server & testing latency...' :
             phase === 'download' ? 'Testing download speed...' :
             phase === 'upload' ? 'Testing upload speed...' : 'Starting...' }}
        </span>
      </div>
    </div>

    <!-- Gauge Meters -->
    <div v-if="phase !== 'idle'" class="mb-5">
      <div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <!-- Download Gauge -->
        <div class="flex flex-col items-center">
          <svg viewBox="0 0 160 100" class="w-48 h-auto">
            <!-- Background arc -->
            <path :d="describeArc(100)" fill="none" stroke="#e5e7eb" stroke-width="10" stroke-linecap="round"
              class="dark:stroke-gray-700" />
            <!-- Filled arc -->
            <path :d="describeArc(phase === 'download' && !downloadMbps ? livePct : downloadPct)" fill="none"
              :stroke="downloadMbps ? '#10b981' : '#6366f1'" stroke-width="10" stroke-linecap="round"
              class="transition-all duration-500" />
            <!-- Value text -->
            <text x="80" y="70" text-anchor="middle" class="fill-gray-900 dark:fill-gray-100"
              font-size="20" font-weight="bold">
              {{ downloadMbps ? downloadMbps.toFixed(1) :
                 (phase === 'download' ? liveSpeed.toFixed(1) : '—') }}
            </text>
            <text x="80" y="88" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400" font-size="10">
              Mbit/s
            </text>
          </svg>
          <div class="mt-1 flex items-center gap-1.5 text-sm font-semibold"
            :class="downloadMbps ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-500 dark:text-gray-400'">
            <FontAwesomeIcon :icon="['fas', 'arrow-down']" class="h-3 w-3" aria-hidden="true" />
            Download
          </div>
        </div>

        <!-- Upload Gauge -->
        <div class="flex flex-col items-center">
          <svg viewBox="0 0 160 100" class="w-48 h-auto">
            <path :d="describeArc(100)" fill="none" stroke="#e5e7eb" stroke-width="10" stroke-linecap="round"
              class="dark:stroke-gray-700" />
            <path :d="describeArc(phase === 'upload' && !uploadMbps ? livePct : uploadPct)" fill="none"
              :stroke="uploadMbps ? '#3b82f6' : '#6366f1'" stroke-width="10" stroke-linecap="round"
              class="transition-all duration-500" />
            <text x="80" y="70" text-anchor="middle" class="fill-gray-900 dark:fill-gray-100"
              font-size="20" font-weight="bold">
              {{ uploadMbps ? uploadMbps.toFixed(1) :
                 (phase === 'upload' ? liveSpeed.toFixed(1) : '—') }}
            </text>
            <text x="80" y="88" text-anchor="middle" class="fill-gray-500 dark:fill-gray-400" font-size="10">
              Mbit/s
            </text>
          </svg>
          <div class="mt-1 flex items-center gap-1.5 text-sm font-semibold"
            :class="uploadMbps ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'">
            <FontAwesomeIcon :icon="['fas', 'arrow-up']" class="h-3 w-3" aria-hidden="true" />
            Upload
          </div>
        </div>
      </div>

      <!-- Ping / Jitter / Server row -->
      <div class="mt-4 flex flex-wrap items-center justify-center gap-6 text-sm">
        <div class="flex items-center gap-2">
          <span class="text-gray-500 dark:text-gray-400">Ping</span>
          <span class="font-bold text-amber-600 dark:text-amber-400">{{ pingMs ? pingMs + ' ms' : '—' }}</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-gray-500 dark:text-gray-400">Jitter</span>
          <span class="font-bold text-purple-600 dark:text-purple-400">{{ jitterMs ? jitterMs + ' ms' : '—' }}</span>
        </div>
        <div v-if="serverInfo" class="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          <FontAwesomeIcon :icon="['fas', 'server']" class="h-3 w-3" aria-hidden="true" />
          {{ serverInfo }}
        </div>
      </div>
    </div>

    <!-- Completed Badge -->
    <div v-if="completed" class="mb-4">
      <NeBadge kind="success" text="Completed" />
    </div>

    <!-- Toggle raw output -->
    <div v-if="rawOutput" class="mb-2">
      <button @click="showOutput = !showOutput"
        class="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
        <FontAwesomeIcon :icon="['fas', showOutput ? 'chevron-up' : 'chevron-down']" class="h-3 w-3" aria-hidden="true" />
        {{ showOutput ? 'Hide' : 'Show' }} raw output
      </button>
    </div>

    <!-- Terminal Output (collapsed by default) -->
    <div
      v-if="rawOutput && showOutput"
      ref="responseContainer"
      class="max-h-48 overflow-y-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800 whitespace-pre-wrap dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
    >{{ rawOutput }}</div>
  </div>
</template>
