<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref } from 'vue'
import {
  NeButton,
  NeTextInput,
  NeBadge
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const notificationsStore = useNotificationsStore()

const host = ref('')
const port = ref('80')
const timeout = ref('5')
const loading = ref(false)

// Single test result
interface PortResult {
  host: string
  port: number
  status: string
  latency: number
  service: string
}

const result = ref<PortResult | null>(null)

// Scan results
const scanHost = ref('')
const scanPorts = ref('')
const scanLoading = ref(false)
const scanResults = ref<{ port: number; status: string; latency_ms: number; service: string }[]>([])

const onlyNumbers = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^0-9,]/g, '')
}

const onlyDigits = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^0-9]/g, '')
}

const runTest = async () => {
  if (!host.value.trim()) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Please enter the target host.',
      kind: 'warning'
    })
    return
  }

  loading.value = true
  result.value = null

  try {
    const payload = {
      host: host.value.trim(),
      port: port.value,
      timeout: timeout.value
    }

    const res = await ubusCall('ns.tcptest', 'run', payload)
    const data = res.data

    if (data?.result === 'success') {
      result.value = {
        host: data.host,
        port: data.port,
        status: data.status,
        latency: data.latency_ms,
        service: data.service || ''
      }
    } else {
      notificationsStore.createNotification({
        title: 'Error',
        description: data?.message || 'Connection test failed.',
        kind: 'error'
      })
    }
  } catch (err) {
    console.error('Error running TCP test:', err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to run connection test.',
      kind: 'error'
    })
  } finally {
    loading.value = false
  }
}

const runScan = async () => {
  if (!scanHost.value.trim()) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Please enter the target host.',
      kind: 'warning'
    })
    return
  }

  scanLoading.value = true
  scanResults.value = []

  try {
    const payload: Record<string, string> = {
      host: scanHost.value.trim()
    }
    if (scanPorts.value.trim()) {
      payload.ports = scanPorts.value.trim()
    }

    const res = await ubusCall('ns.tcptest', 'scan', payload)
    const data = res.data

    if (data?.result === 'success' && data.ports) {
      scanResults.value = data.ports
    } else {
      notificationsStore.createNotification({
        title: 'Error',
        description: data?.message || 'Port scan failed.',
        kind: 'error'
      })
    }
  } catch (err) {
    console.error('Error running port scan:', err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to run port scan.',
      kind: 'error'
    })
  } finally {
    scanLoading.value = false
  }
}

const getStatusIcon = (status: string) => {
  if (status === 'open') return ['fas', 'circle-check']
  if (status === 'closed') return ['fas', 'circle-xmark']
  return ['fas', 'clock']
}

const getStatusColor = (status: string) => {
  if (status === 'open') return 'text-emerald-500'
  if (status === 'closed') return 'text-red-500'
  return 'text-amber-500'
}
</script>

<template>
  <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
    <!-- Header -->
    <h4 class="mb-4 text-sm font-semibold text-gray-900 dark:text-gray-100">
      <FontAwesomeIcon :icon="['fas', 'plug']" class="mr-2 h-4 w-4 text-rose-500" aria-hidden="true" />
      TCP Port Test
    </h4>

    <!-- Single Port Test Section -->
    <div class="mb-5">
      <div class="mb-3 flex items-center gap-2">
        <FontAwesomeIcon :icon="['fas', 'crosshairs']" class="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
        <h5 class="text-xs font-semibold text-gray-700 dark:text-gray-300">Single Port Test</h5>
      </div>
      <div class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-4 mb-4">
          <NeTextInput v-model="host" label="Host" placeholder="e.g. 10.254.0.1"
            :disabled="loading" />
          <NeTextInput v-model="port" label="Port" placeholder="80"
            @input="onlyDigits" :disabled="loading" />
          <NeTextInput v-model="timeout" label="Timeout (sec)" placeholder="5"
            @input="onlyDigits" :disabled="loading" />
          <div class="flex items-end">
            <NeButton kind="primary" @click="runTest" :loading="loading" :disabled="loading">
              <template #prefix>
                <FontAwesomeIcon :icon="['fas', 'play']" class="h-4 w-4" aria-hidden="true" />
              </template>
              Test
            </NeButton>
          </div>
        </div>

        <!-- Single Test Result -->
        <div v-if="result" class="rounded-md border p-4"
          :class="result.status === 'open'
            ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20'
            : result.status === 'closed'
              ? 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20'
              : 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20'">
          <div class="flex items-center gap-3">
            <FontAwesomeIcon :icon="getStatusIcon(result.status)"
              class="h-6 w-6" :class="getStatusColor(result.status)" aria-hidden="true" />
            <div>
              <div class="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {{ result.host }}:{{ result.port }}
                <span class="ml-2">
                  <NeBadge :kind="result.status === 'open' ? 'success' : result.status === 'closed' ? 'error' : 'warning'"
                    :text="result.status === 'open' ? 'Port Open' : result.status === 'closed' ? 'Port Closed' : 'Timeout'" />
                </span>
              </div>
              <div class="mt-1 flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
                <span>Latency: <strong>{{ result.latency.toFixed(1) }} ms</strong></span>
                <span v-if="result.service">Service: <strong>{{ result.service }}</strong></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Port Scan Section -->
    <div>
      <div class="mb-3 flex items-center gap-2">
        <FontAwesomeIcon :icon="['fas', 'radar']" class="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
        <h5 class="text-xs font-semibold text-gray-700 dark:text-gray-300">Quick Port Scan</h5>
      </div>
      <div class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-4">
          <NeTextInput v-model="scanHost" label="Host" placeholder="e.g. 10.254.0.1"
            :disabled="scanLoading" />
          <NeTextInput v-model="scanPorts" label="Ports (optional)" placeholder="e.g. 22,80,443,8080"
            @input="onlyNumbers" :disabled="scanLoading" />
          <div class="flex items-end">
            <NeButton kind="primary" @click="runScan" :loading="scanLoading" :disabled="scanLoading">
              <template #prefix>
                <FontAwesomeIcon :icon="['fas', 'play']" class="h-4 w-4" aria-hidden="true" />
              </template>
              Scan
            </NeButton>
          </div>
        </div>

        <!-- Scan Results -->
        <div v-if="scanResults.length > 0">
          <div class="rounded-md border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900/30">
            <div class="grid grid-cols-12 gap-2 border-b border-gray-200 px-4 py-2 text-xs font-semibold text-gray-500 dark:border-gray-700 dark:text-gray-400">
              <div class="col-span-2">Port</div>
              <div class="col-span-3">Service</div>
              <div class="col-span-3">Status</div>
              <div class="col-span-4">Latency</div>
            </div>
            <div v-for="(pr, idx) in scanResults" :key="idx"
              class="grid grid-cols-12 gap-2 items-center px-4 py-2 border-b border-gray-100 last:border-0 dark:border-gray-700/50"
              :class="idx % 2 === 0 ? '' : 'bg-gray-50 dark:bg-gray-800/30'">
              <div class="col-span-2 text-xs font-bold font-mono text-gray-900 dark:text-gray-100">{{ pr.port }}</div>
              <div class="col-span-3 text-xs text-gray-500 dark:text-gray-400">{{ pr.service || '—' }}</div>
              <div class="col-span-3">
                <NeBadge :kind="pr.status === 'open' ? 'success' : pr.status === 'closed' ? 'error' : 'warning'"
                  :text="pr.status === 'open' ? 'Open' : pr.status === 'closed' ? 'Closed' : 'Timeout'" />
              </div>
              <div class="col-span-4 text-xs font-mono" :class="pr.status === 'open' ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'">
                {{ pr.latency_ms > 0 ? pr.latency_ms.toFixed(1) + ' ms' : '—' }}
              </div>
            </div>
          </div>
          <!-- Summary -->
          <div class="mt-3 flex items-center gap-3">
            <NeBadge kind="success" :text="scanResults.filter(p => p.status === 'open').length + ' open'" />
            <NeBadge kind="error" :text="scanResults.filter(p => p.status !== 'open').length + ' closed/filtered'" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
