/*
 * Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
 *
 * Shared time range composable used by Dashboard, SecurityReport, TrafficReport.
 * Eliminates code duplication across 4 report components.
 */

import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'

export type TimeRangeId = 'today' | 'all'

export function useTimeRange(refreshInterval = 60000) {
  const { t } = useI18n()
  const timeRange = ref<TimeRangeId>('all')
  const loading = ref(true)
  const lastRefreshed = ref<Date | null>(null)
  let refreshTimer: ReturnType<typeof setInterval> | null = null

  const timeParams = computed(() => {
    const now = Math.floor(Date.now() / 1000)
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const todayEpoch = Math.floor(todayStart.getTime() / 1000)

    switch (timeRange.value) {
      case 'today':
        return { time_from: todayEpoch, time_to: now }
      case 'all':
        return { time_from: 0, time_to: now }
      default:
        return { time_from: 0, time_to: now }
    }
  })

  const timeRangeButtons = computed(() => [
    { id: 'today' as TimeRangeId, label: t('standalone.event_logs.dashboard.range_today') },
    { id: 'all' as TimeRangeId, label: t('standalone.event_logs.dashboard.range_all') }
  ])

  function startAutoRefresh(fetchFn: () => Promise<void>) {
    stopAutoRefresh()
    refreshTimer = setInterval(async () => {
      await fetchFn()
      lastRefreshed.value = new Date()
    }, refreshInterval)
  }

  function stopAutoRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer)
      refreshTimer = null
    }
  }

  onUnmounted(() => stopAutoRefresh())

  async function runFetchAll(fetchFn: () => Promise<void>) {
    loading.value = true
    try {
      await fetchFn()
      lastRefreshed.value = new Date()
    } catch (err) {
      console.error('Fetch error:', err)
    } finally {
      loading.value = false
    }
  }

  return {
    timeRange,
    timeParams,
    timeRangeButtons,
    loading,
    lastRefreshed,
    startAutoRefresh,
    stopAutoRefresh,
    runFetchAll
  }
}
