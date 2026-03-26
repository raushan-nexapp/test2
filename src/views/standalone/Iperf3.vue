<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, nextTick, watch, onUnmounted } from 'vue'
import {
  NeButton,
  NeTextInput,
  NeCombobox,
  NeToggle,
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


// Form fields
const server = ref('')
const port = ref('5201')
const duration = ref('10')
const parallel = ref('1')
const protocol = ref('tcp')
const reverse = ref(false)

let intervalId: ReturnType<typeof setInterval> | null = null

// Parsed results
const senderBitrate = ref('')
const receiverBitrate = ref('')
const transferTotal = ref('')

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

const onlyNumbers = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^0-9]/g, '')
}

const parseResults = (text: string) => {
  // Look for summary lines:
  // [SUM]   0.00-10.00  sec  1.12 GBytes   958 Mbits/sec  sender
  // [SUM]   0.00-10.04  sec  1.12 GBytes   956 Mbits/sec  receiver
  // Or single-stream:
  // [  5]   0.00-10.00  sec  1.12 GBytes   958 Mbits/sec  0  sender
  // [  5]   0.00-10.04  sec  1.12 GBytes   956 Mbits/sec      receiver

  const lines = text.split('\n')
  for (const line of lines) {
    // Match sender line
    if (line.includes('sender')) {
      const m = line.match(/([\d.]+\s+[KMGT]?Bytes)\s+([\d.]+\s+[KMGT]?bits\/sec)\s+/)
      if (m) {
        transferTotal.value = m[1]!
        senderBitrate.value = m[2]!
      }
    }
    // Match receiver line
    if (line.includes('receiver')) {
      const m = line.match(/([\d.]+\s+[KMGT]?bits\/sec)\s+/)
      if (m) {
        receiverBitrate.value = m[1]!
      }
    }
  }
}

const pollResult = async () => {
  try {
    const res = await ubusCall('ns.iperf3', 'get-result')
    const data = res.data

    if (!data) return

    if (data.output) {
      rawOutput.value = data.output
      parseResults(data.output)
    }

    if (data.status === 'completed') {
      completed.value = true
      stopPolling()
    } else if (data.status === 'idle' && !rawOutput.value) {
      stopPolling()
    }
  } catch (err) {
    console.error('Error polling iperf3:', err)
  }
}

const runIperf = async () => {
  if (!server.value.trim()) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Please enter the server address.',
      kind: 'warning'
    })
    return
  }

  loading.value = true
  completed.value = false
  rawOutput.value = ''
  senderBitrate.value = ''
  receiverBitrate.value = ''
  transferTotal.value = ''

  try {
    const payload: Record<string, string> = {
      server: server.value.trim(),
      port: port.value,
      duration: duration.value,
      parallel: parallel.value,
      protocol: protocol.value,
      reverse: reverse.value ? '1' : '0'
    }

    const res = await ubusCall('ns.iperf3', 'run', payload)

    if (res.data?.result === 'started') {
      startPolling()
    } else {
      loading.value = false
      notificationsStore.createNotification({
        title: 'Error',
        description: res.data?.message || 'Failed to start throughput test.',
        kind: 'error'
      })
    }
  } catch (err) {
    console.error('Error starting iperf3:', err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to start throughput test.',
      kind: 'error'
    })
    loading.value = false
  }
}

const startPolling = () => {
  if (intervalId) clearInterval(intervalId)
  intervalId = setInterval(pollResult, 1500)
}

const stopPolling = () => {
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
  loading.value = false
}

const stopIperf = async () => {
  try {
    await ubusCall('ns.iperf3', 'stop')
  } catch (err) {
    console.error('Error stopping iperf3:', err)
  }
  stopPolling()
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
      <FontAwesomeIcon :icon="['fas', 'bolt']" class="mr-2 h-4 w-4 text-amber-500" aria-hidden="true" />
      Throughput Test
    </h4>

    <!-- Connection Settings -->
    <div class="mb-4">
      <div class="mb-3 flex items-center gap-2">
        <FontAwesomeIcon :icon="['fas', 'plug']" class="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
        <h5 class="text-xs font-semibold text-gray-700 dark:text-gray-300">Connection</h5>
      </div>
      <div class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <NeTextInput v-model="server" label="Server Address" placeholder="e.g. 10.254.0.1"
            :disabled="loading" />
          <NeTextInput v-model="port" label="Port" placeholder="5201"
            @input="onlyNumbers" :disabled="loading" />
          <NeCombobox v-model="protocol" :options="[
            { label: 'TCP', id: 'tcp' },
            { label: 'UDP', id: 'udp' }
          ]" label="Protocol" :noResultsLabel="'No results'" :limitedOptionsLabel="'More'"
            :noOptionsLabel="'None'" :selected-label="'Selected'" :user-input-label="'Custom'"
            :optionalLabel="'Optional'" :disabled="loading" />
        </div>
      </div>
    </div>

    <!-- Test Options -->
    <div class="mb-4">
      <div class="mb-3 flex items-center gap-2">
        <FontAwesomeIcon :icon="['fas', 'sliders']" class="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
        <h5 class="text-xs font-semibold text-gray-700 dark:text-gray-300">Options</h5>
      </div>
      <div class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <NeTextInput v-model="duration" label="Duration (seconds)" placeholder="10"
            @input="onlyNumbers" :disabled="loading" />
          <NeTextInput v-model="parallel" label="Parallel Streams" placeholder="1"
            @input="onlyNumbers" :disabled="loading" />
          <div class="flex items-end pb-1">
            <NeToggle v-model="reverse" :label="reverse ? 'Server → Client' : 'Client → Server'"
              :topLabel="'Direction'" :disabled="loading" />
          </div>
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="flex items-center gap-3 mb-5">
      <NeButton kind="primary" @click="runIperf" :loading="loading" :disabled="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'play']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Run Test
      </NeButton>
      <NeButton v-if="loading" kind="tertiary" @click="stopIperf">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'stop']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Stop
      </NeButton>
    </div>

    <!-- Phase Indicator -->
    <div v-if="loading" class="mb-4 flex items-center gap-2">
      <span class="relative flex h-2.5 w-2.5">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
        <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500"></span>
      </span>
      <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
        Running throughput test...
      </span>
    </div>

    <!-- Results Summary -->
    <div v-if="senderBitrate || receiverBitrate"
      class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div class="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-center dark:border-emerald-800 dark:bg-emerald-900/20">
        <div class="mb-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <FontAwesomeIcon :icon="['fas', 'arrow-right']" class="mr-1" aria-hidden="true" />
          Sender Bitrate
        </div>
        <div class="text-lg font-bold text-emerald-700 dark:text-emerald-300">{{ senderBitrate || '—' }}</div>
      </div>
      <div class="rounded-md border border-blue-200 bg-blue-50 p-3 text-center dark:border-blue-800 dark:bg-blue-900/20">
        <div class="mb-1 text-xs font-medium text-blue-600 dark:text-blue-400">
          <FontAwesomeIcon :icon="['fas', 'arrow-left']" class="mr-1" aria-hidden="true" />
          Receiver Bitrate
        </div>
        <div class="text-lg font-bold text-blue-700 dark:text-blue-300">{{ receiverBitrate || '—' }}</div>
      </div>
      <div class="rounded-md border border-amber-200 bg-amber-50 p-3 text-center dark:border-amber-800 dark:bg-amber-900/20">
        <div class="mb-1 text-xs font-medium text-amber-600 dark:text-amber-400">
          <FontAwesomeIcon :icon="['fas', 'database']" class="mr-1" aria-hidden="true" />
          Total Transfer
        </div>
        <div class="text-lg font-bold text-amber-700 dark:text-amber-300">{{ transferTotal || '—' }}</div>
      </div>
    </div>

    <!-- Completed Badge -->
    <div v-if="completed" class="mb-4">
      <NeBadge kind="success" text="Completed" />
    </div>

    <!-- Terminal Output -->
    <div
      v-if="rawOutput"
      ref="responseContainer"
      class="max-h-64 overflow-y-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800 whitespace-pre-wrap dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
    >{{ rawOutput }}</div>
  </div>
</template>
