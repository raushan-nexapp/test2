<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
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

const mac = ref('')
const iface = ref('')
const loading = ref(false)
const ifaceOptions = ref<{ label: string; id: string }[]>([])

interface WolResult {
  success: boolean
  mac: string
  iface: string
  message: string
}

const lastResult = ref<WolResult | null>(null)

// History of sent packets
const history = ref<WolResult[]>([])

onMounted(() => {
  fetchInterfaces()
})

const fetchInterfaces = async () => {
  try {
    const res = await ubusCall('ns.wol', 'list-interfaces')
    if (res.data?.interfaces) {
      ifaceOptions.value = res.data.interfaces.map((i: { name: string; state: string }) => ({
        label: `${i.name} (${i.state})`,
        id: i.name
      }))
    }
  } catch {
    // Interface list is optional
  }
}

const sendWol = async () => {
  if (!mac.value.trim()) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Please enter a MAC address.',
      kind: 'warning'
    })
    return
  }

  // Basic MAC validation
  const macClean = mac.value.trim().replace(/-/g, ':')
  const macRegex = /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/
  if (!macRegex.test(macClean)) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Invalid MAC address format. Use XX:XX:XX:XX:XX:XX',
      kind: 'warning'
    })
    return
  }

  loading.value = true
  lastResult.value = null

  try {
    const payload: Record<string, string> = {
      mac: macClean
    }
    if (iface.value) {
      payload.interface = iface.value
    }

    const res = await ubusCall('ns.wol', 'wake', payload)
    const data = res.data

    const wolResult: WolResult = {
      success: data?.result === 'success',
      mac: macClean,
      iface: iface.value || 'default',
      message: data?.message || (data?.result === 'success' ? 'Magic packet sent' : 'Failed to send')
    }

    lastResult.value = wolResult
    history.value.unshift(wolResult)
    // Keep only last 10
    if (history.value.length > 10) {
      history.value = history.value.slice(0, 10)
    }

    if (wolResult.success) {
      notificationsStore.createNotification({
        title: 'Success',
        description: wolResult.message,
        kind: 'success'
      })
    } else {
      notificationsStore.createNotification({
        title: 'Error',
        description: wolResult.message,
        kind: 'error'
      })
    }
  } catch (err) {
    console.error('Error sending WoL:', err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to send magic packet.',
      kind: 'error'
    })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
    <!-- Header -->
    <h4 class="mb-4 text-sm font-semibold text-gray-900 dark:text-gray-100">
      <FontAwesomeIcon :icon="['fas', 'power-off']" class="mr-2 h-4 w-4 text-green-500" aria-hidden="true" />
      Wake-on-LAN
    </h4>

    <!-- Info -->
    <p class="mb-4 text-xs text-gray-500 dark:text-gray-400">
      Send a magic packet to wake up a device on the local network. The target device must support WoL and have it enabled in BIOS/UEFI.
    </p>

    <!-- Input Fields -->
    <div class="mb-4 rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NeTextInput v-model="mac" label="MAC Address" placeholder="e.g. 00:11:22:33:44:55"
          :disabled="loading" />
        <NeCombobox v-model="iface"
          :options="[{ label: 'Auto (Default)', id: '' }, ...ifaceOptions]"
          label="Network Interface" :noResultsLabel="'No results'" :limitedOptionsLabel="'More'"
          :noOptionsLabel="'No interfaces'" :selected-label="'Selected'" :user-input-label="'Custom'"
          :optionalLabel="'Optional'" :disabled="loading" />
        <div class="flex items-end">
          <NeButton kind="primary" @click="sendWol" :loading="loading" :disabled="loading">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'paper-plane']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Wake Up
          </NeButton>
        </div>
      </div>
    </div>

    <!-- Last Result -->
    <div v-if="lastResult" class="mb-4">
      <div class="rounded-md border p-4"
        :class="lastResult.success
          ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20'
          : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20'">
        <div class="flex items-center gap-3">
          <FontAwesomeIcon :icon="lastResult.success ? ['fas', 'circle-check'] : ['fas', 'circle-xmark']"
            class="h-5 w-5" :class="lastResult.success ? 'text-emerald-500' : 'text-red-500'" aria-hidden="true" />
          <div>
            <div class="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {{ lastResult.message }}
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              MAC: <span class="font-mono">{{ lastResult.mac }}</span> | Interface: {{ lastResult.iface }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- History -->
    <div v-if="history.length > 1">
      <div class="mb-2 text-xs font-semibold text-gray-500 dark:text-gray-400">Recent Packets</div>
      <div class="rounded-md border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
        <div v-for="(h, idx) in history.slice(1)" :key="idx"
          class="flex items-center justify-between px-4 py-2 border-b border-gray-100 last:border-0 dark:border-gray-700/50">
          <div class="flex items-center gap-2">
            <span class="inline-flex h-2 w-2 rounded-full"
              :class="h.success ? 'bg-emerald-500' : 'bg-red-500'"></span>
            <span class="text-xs font-mono text-gray-700 dark:text-gray-300">{{ h.mac }}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ h.iface }}</span>
            <NeBadge :kind="h.success ? 'success' : 'error'" :text="h.success ? 'Sent' : 'Failed'" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
