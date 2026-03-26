<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeButton,
  NeBadge,
  NeInlineNotification,
  NeEmptyState,
  NeProgressBar
} from '@nethesis/vue-components'
import { usePolling } from '@/composables/usePolling'
import { stopCapture, formatBytes, formatElapsed } from '@/composables/usePacketCapture'
import { usePacketCaptureStore } from '@/stores/standalone/packetCapture'

const { t } = useI18n()
const store = usePacketCaptureStore()

// --- Polling setup ---
const { error: pollingError } = usePolling(
  async () => {
    await store.fetchStatus()
  },
  { interval: 2000, immediate: true }
)

// Watch for captures finishing: when no more running, refresh files list
watch(
  () => store.hasRunningCapture,
  (running, wasRunning) => {
    if (!running && wasRunning) {
      // Capture just finished: refresh capture files for the files tab
      store.fetchCaptureFiles()
    }
  }
)

// --- Stop handling ---
const stoppingIds = ref<Set<string>>(new Set())
const stopError = ref<string>('')

async function handleStop(captureId: string) {
  stoppingIds.value.add(captureId)
  stoppingIds.value = new Set(stoppingIds.value) // trigger reactivity
  stopError.value = ''

  try {
    await stopCapture(captureId)
    await store.fetchStatus()
  } catch (err: any) {
    stopError.value =
      err?.response?.data?.error ||
      err?.message ||
      t('standalone.packet_capture.errors.stop_failed')
  } finally {
    stoppingIds.value.delete(captureId)
    stoppingIds.value = new Set(stoppingIds.value) // trigger reactivity
  }
}

// --- Status badge kind ---
function getBadgeKind(status: string): 'warning' | 'info' | 'success' | 'error' {
  switch (status) {
    case 'starting':
      return 'warning'
    case 'running':
      return 'info'
    case 'completed':
      return 'success'
    case 'failed':
      return 'error'
    default:
      return 'info'
  }
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'starting':
      return t('standalone.packet_capture.status.status_starting')
    case 'running':
      return t('standalone.packet_capture.status.status_running')
    case 'completed':
      return t('standalone.packet_capture.status.status_completed')
    case 'failed':
      return t('standalone.packet_capture.status.status_failed')
    default:
      return status
  }
}

// --- Progress calculations ---
function getDurationProgress(elapsed: number, duration: number | null): number {
  if (!duration || duration <= 0) return 0
  return Math.min((elapsed / duration) * 100, 100)
}

function getSizeProgress(sizeBytes: number, maxSizeMb: number | null): number {
  if (!maxSizeMb || maxSizeMb <= 0) return 0
  return Math.min((sizeBytes / (maxSizeMb * 1024 * 1024)) * 100, 100)
}

function formatStage(stage: string): string {
  return stage.charAt(0).toUpperCase() + stage.slice(1)
}
</script>

<template>
  <div>
    <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
      {{ t('standalone.packet_capture.status.title') }}
    </h4>

    <!-- Polling error -->
    <NeInlineNotification
      v-if="pollingError"
      kind="error"
      :title="t('standalone.packet_capture.errors.load_status_failed')"
      :description="pollingError?.message || String(pollingError)"
      class="mb-4"
    />

    <!-- Stop error -->
    <NeInlineNotification
      v-if="stopError"
      kind="error"
      :title="t('standalone.packet_capture.errors.stop_failed')"
      :description="stopError"
      class="mb-4"
    />

    <!-- Empty state -->
    <NeEmptyState
      v-if="store.runningCaptures.length === 0"
      :title="t('standalone.packet_capture.status.no_active')"
      :icon="['fas', 'circle-info']"
    />

    <!-- Capture cards -->
    <div
      v-for="capture in store.runningCaptures"
      :key="capture.capture_id"
      class="mb-4 rounded-lg border border-gray-200 p-4 dark:border-gray-700"
    >
      <!-- Header row: Capture ID + Status badge -->
      <div class="mb-3 flex items-center justify-between">
        <span class="font-mono text-sm text-gray-800 dark:text-gray-200">
          {{ capture.capture_id }}
        </span>
        <NeBadge :kind="getBadgeKind(capture.status)" :text="getStatusLabel(capture.status)" />
      </div>

      <!-- Info grid -->
      <div class="mb-3 grid grid-cols-1 gap-3 text-sm lg:grid-cols-3">
        <div>
          <span class="text-gray-500 dark:text-gray-400">
            {{ t('standalone.packet_capture.status.stage') }}:
          </span>
          <span class="ml-1 font-medium text-gray-700 dark:text-gray-300">
            {{ formatStage(capture.stage) }}
          </span>
        </div>
        <div>
          <span class="text-gray-500 dark:text-gray-400">
            {{ t('standalone.packet_capture.status.interface') }}:
          </span>
          <span class="ml-1 font-medium text-gray-700 dark:text-gray-300">
            {{ capture.interface }}
          </span>
        </div>
        <div>
          <span class="text-gray-500 dark:text-gray-400">
            {{ t('standalone.packet_capture.status.filter') }}:
          </span>
          <span class="ml-1 font-medium text-gray-700 dark:text-gray-300">
            {{ capture.filter || '-' }}
          </span>
        </div>
      </div>

      <!-- Stats grid -->
      <div class="mb-3 grid grid-cols-3 gap-3">
        <div class="rounded-md bg-gray-50 p-2 text-center dark:bg-gray-800">
          <div class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('standalone.packet_capture.status.packets') }}
          </div>
          <div class="text-lg font-semibold text-gray-800 dark:text-gray-200">
            {{ capture.packets.toLocaleString() }}
          </div>
        </div>
        <div class="rounded-md bg-gray-50 p-2 text-center dark:bg-gray-800">
          <div class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('standalone.packet_capture.status.file_size') }}
          </div>
          <div class="text-lg font-semibold text-gray-800 dark:text-gray-200">
            {{ formatBytes(capture.size_bytes) }}
          </div>
        </div>
        <div class="rounded-md bg-gray-50 p-2 text-center dark:bg-gray-800">
          <div class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('standalone.packet_capture.status.elapsed') }}
          </div>
          <div class="text-lg font-semibold text-gray-800 dark:text-gray-200">
            {{ formatElapsed(capture.elapsed_seconds) }}
          </div>
        </div>
      </div>

      <!-- Progress indicators (if limits set) -->
      <div
        v-if="capture.duration || capture.max_size_mb"
        class="mb-3 space-y-2"
      >
        <div v-if="capture.duration">
          <div class="mb-1 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
            <span>{{ t('standalone.packet_capture.status.elapsed') }}</span>
            <span>{{ formatElapsed(capture.elapsed_seconds) }} / {{ formatElapsed(capture.duration) }}</span>
          </div>
          <NeProgressBar
            :progress="getDurationProgress(capture.elapsed_seconds, capture.duration)"
            size="sm"
          />
        </div>
        <div v-if="capture.max_size_mb">
          <div class="mb-1 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
            <span>{{ t('standalone.packet_capture.status.file_size') }}</span>
            <span>{{ formatBytes(capture.size_bytes) }} / {{ capture.max_size_mb }} MB</span>
          </div>
          <NeProgressBar
            :progress="getSizeProgress(capture.size_bytes, capture.max_size_mb)"
            size="sm"
          />
        </div>
      </div>

      <!-- Stop button -->
      <div
        v-if="capture.status === 'running' || capture.status === 'starting'"
        class="flex justify-end"
      >
        <NeButton
          kind="danger"
          size="sm"
          :disabled="stoppingIds.has(capture.capture_id)"
          :loading="stoppingIds.has(capture.capture_id)"
          @click="handleStop(capture.capture_id)"
        >
          {{ t('standalone.packet_capture.form.stop_capture') }}
        </NeButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
@reference "@/assets/main.css";
</style>
