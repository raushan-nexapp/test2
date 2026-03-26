<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, nextTick, watch } from 'vue'
import axios from 'axios'
import {
  getAxiosErrorMessage,
  NeButton,
  NeTextInput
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
let intervalId: ReturnType<typeof setInterval> | null = null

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

const isPingComplete = (responseText: string): boolean => {
  const regex = /\d+\s+packets\s+transmitted,\s+\d+\s+received,\s+\d+% packet loss,\s+time\s+\d+ms/
  return regex.test(responseText)
}

const getLists = async () => {
  try {
    const response = await axios.post(`${getExtappApiEndpoint()}/ping`, {
      method: 'get-config',
      payload: {}
    })

    if (response.data.code !== 200) {
      const msg = getAxiosErrorMessage(response.data.message)
      console.error('Error fetching data:', msg)
      return
    }

    const result = response.data.data?.result

    if (!result || String(result).trim() === '') {
      stopFetching()
      return
    }

    apiResponses.value.push(result)

    if (String(result).includes('ping: bind: Address not available')) {
      stopFetching()
    }

    if (isPingComplete(result)) {
      stopFetching()
    }
  } catch (err) {
    console.error('Error fetching data:', err)
  }
}

const saveNetworkConfig = async () => {
  loading.value = true
  apiResponses.value = []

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

    const response = await axios.post(`${getExtappApiEndpoint()}/ping`, payload)
    if (response.data.code === 200) {
      getLists()
      startFetching()
    }
  } catch (err) {
    console.error('Error saving data:', err)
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
    const response = await axios.post(`${getExtappApiEndpoint()}/ping`, payload)
    if (response.data.code === 200 && intervalId) {
      clearInterval(intervalId)
      intervalId = null
    }
  } catch (err) {
    console.error('Error stopping data:', err)
  }
  if (intervalId) {
    clearInterval(intervalId)
    intervalId = null
  }
}
</script>

<template>
  <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
    <h4 class="mb-4 text-sm font-semibold text-gray-900 dark:text-gray-100">Ping an IP Address</h4>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 mb-4">
      <NeTextInput
        @input="validateIpInput"
        v-model="sipIP"
        label="Source IP"
        placeholder="e.g. 192.168.1.1"
      />
      <NeTextInput
        @input="validateIpInput"
        v-model="pingIP"
        label="Destination IP"
        placeholder="e.g. 8.8.8.8"
      />
    </div>

    <div class="flex items-center gap-3 mb-4">
      <NeButton kind="primary" @click="saveNetworkConfig" :loading="loading" :disabled="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'satellite-dish']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Ping
      </NeButton>
      <NeButton kind="tertiary" @click="stopFetching">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'stop']" class="h-4 w-4" aria-hidden="true" />
        </template>
        Stop
      </NeButton>
    </div>

    <div
      v-if="apiResponses.length"
      ref="responseContainer"
      class="max-h-64 overflow-y-auto rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
    >
      <div v-for="(response, index) in apiResponses" :key="index" class="py-0.5">
        {{ response }}
      </div>
    </div>
  </div>
</template>
