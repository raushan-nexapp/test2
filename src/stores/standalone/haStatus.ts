// Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'

export const useHaStatusStore = defineStore('haStatus', () => {
  const state = ref('')
  const role = ref('')
  const status = ref('')
  const lastSyncStatus = ref('')
  const lastSyncTime = ref(0)
  const loading = ref(true)
  const error = ref<Error>()

  const isConfigured = computed(() =>
    status.value === 'enabled' || state.value === 'master' || state.value === 'backup'
  )

  const isActive = computed(() => status.value === 'enabled')

  async function fetchStatus() {
    try {
      loading.value = true
      const response = await ubusCall('ns.ha', 'status', {})
      const data = response.data || response
      state.value = data.state || ''
      role.value = data.role || ''
      status.value = data.status || ''
      lastSyncStatus.value = (data.last_sync_status || '').toLowerCase().replace(/ /g, '_')
      lastSyncTime.value = data.last_sync_time || 0
    } catch (err: any) {
      error.value = err
    } finally {
      loading.value = false
    }
  }

  return {
    state, role, status, lastSyncStatus, lastSyncTime,
    loading, error, isConfigured, isActive, fetchStatus
  }
})
