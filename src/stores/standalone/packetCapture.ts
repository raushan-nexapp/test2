//  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  getInterfaces,
  getStatus,
  listCaptures,
  type CaptureInterface,
  type CaptureStatus,
  type CaptureFile
} from '@/composables/usePacketCapture'

export const usePacketCaptureStore = defineStore('packetCapture', () => {
  // State
  const interfaces = ref<CaptureInterface[]>([])
  const runningCaptures = ref<CaptureStatus[]>([])
  const captureFiles = ref<CaptureFile[]>([])
  const totalSizeBytes = ref<number>(0)
  const fileCount = ref<number>(0)
  const isLoaded = ref<boolean>(false)

  // Computed
  const hasRunningCapture = computed(() =>
    runningCaptures.value.some((c) => c.status === 'running' || c.status === 'starting')
  )

  // Actions

  /**
   * Fetch available network interfaces for capture.
   */
  async function fetchInterfaces() {
    try {
      interfaces.value = await getInterfaces()
    } catch (err: any) {
      console.error('packetCapture store: failed to fetch interfaces', err)
    }
  }

  /**
   * Fetch status of all active/recent captures.
   */
  async function fetchStatus() {
    try {
      runningCaptures.value = await getStatus()
    } catch (err: any) {
      console.error('packetCapture store: failed to fetch status', err)
    }
  }

  /**
   * Fetch list of stored capture files with storage totals.
   */
  async function fetchCaptureFiles() {
    try {
      const data = await listCaptures()
      captureFiles.value = data.captures
      totalSizeBytes.value = data.total_size_bytes
      fileCount.value = data.count
    } catch (err: any) {
      console.error('packetCapture store: failed to fetch capture files', err)
    }
  }

  /**
   * Refresh all data (interfaces, status, and capture files).
   */
  async function refreshAll() {
    await Promise.all([fetchInterfaces(), fetchStatus(), fetchCaptureFiles()])
    isLoaded.value = true
  }

  return {
    // State
    interfaces,
    runningCaptures,
    captureFiles,
    totalSizeBytes,
    fileCount,
    isLoaded,
    // Computed
    hasRunningCapture,
    // Actions
    fetchInterfaces,
    fetchStatus,
    fetchCaptureFiles,
    refreshAll
  }
})
