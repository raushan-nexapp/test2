//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Enhanced API composable with better error handling and loading states

import { ref, computed, readonly, type Ref } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'
import {
  DEFAULT_BONDING_PORT,
  DEFAULT_MTU,
  DEFAULT_WEIGHT,
  DEFAULT_PRIORITY,
  DEFAULT_COST,
  DEFAULT_SLA,
  REFRESH_INTERVALS
} from '@/constants/nsBonding'

// Types
export interface ApiResponse<T = any> {
  result?: T
  error?: string | { message: string; references?: string[] }
  validation?: { errors: { parameter: string; message: string; value: string }[] }
}

export interface UseApiState<T> {
  data: Ref<T | null>
  loading: Ref<boolean>
  error: Ref<string | null>
  execute: () => Promise<T | null>
  reset: () => void
}

// Default API options
export interface ApiOptions {
  showLoading?: boolean
  showError?: boolean
  errorTitle?: string
  timeout?: number
}

// Composable for API calls with built-in loading and error states
export function useApi<T>(
  apiMethod: string,
  payload: Record<string, any> = {},
  options: ApiOptions = {}
) {
  const {
    showLoading = true,
    showError = true,
    errorTitle = 'Error',
    timeout
  } = options

  const data = ref<T | null>(null) as Ref<T | null>
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function execute(): Promise<T | null> {
    if (showLoading) {
      loading.value = true
    }
    error.value = null

    try {
      const controller = timeout ? new AbortController() : null
      const timeoutId = timeout ? setTimeout(() => controller?.abort(), timeout) : null

      const response = await ubusCall('ns.bonding', apiMethod, payload)
      const result = (response.data ?? response) as ApiResponse<T>

      if (timeoutId) clearTimeout(timeoutId)

      if (result.error) {
        const errorMsg = typeof result.error === 'string'
          ? result.error
          : (result.error as any).message || 'An error occurred'

        error.value = errorMsg
        console.error(`API error [${apiMethod}]:`, errorMsg)
        return null
      }

      data.value = result.result ?? null
      return data.value
    } catch (err: any) {
      const errorMsg = err?.message || 'An unexpected error occurred'
      error.value = errorMsg
      console.error(`API exception [${apiMethod}]:`, err)
      return null
    } finally {
      if (showLoading) {
        loading.value = false
      }
    }
  }

  function reset() {
    data.value = null
    loading.value = false
    error.value = null
  }

  return {
    data: readonly(data),
    loading: readonly(loading),
    error: readonly(error),
    execute,
    reset
  }
}

// Composable for list operations with pagination
export function useListApi<T>(
  apiMethod: string,
  options: {
    pageSize?: number
    showLoading?: boolean
  } = {}
) {
  const { pageSize = 50, showLoading = true } = options

  const items = ref<T[]>([]) as Ref<T[]>
  const loading = ref(false)
  const error = ref<string | null>(null)
  const hasMore = ref(true)
  const currentPage = ref(0)

  async function loadMore(): Promise<T[]> {
    if (loading.value || !hasMore.value) {
      return items.value
    }

    if (showLoading) loading.value = true
    error.value = null

    try {
      const response = await ubusCall('ns.bonding', apiMethod, {
        offset: currentPage.value * pageSize,
        limit: pageSize
      })
      const result = (response.data ?? response) as ApiResponse<T[]>

      if (result.error) {
        error.value = typeof result.error === 'string' ? result.error : (result.error as any).message
        return items.value
      }

      const newItems = result.result ?? []
      items.value = [...items.value, ...newItems]
      hasMore.value = newItems.length === pageSize
      currentPage.value++

      return items.value
    } catch (err: any) {
      error.value = err?.message || 'Failed to load items'
      return items.value
    } finally {
      if (showLoading) loading.value = false
    }
  }

  function reset() {
    items.value = []
    loading.value = false
    error.value = null
    hasMore.value = true
    currentPage.value = 0
  }

  return {
    items: readonly(items),
    loading: readonly(loading),
    error: readonly(error),
    hasMore: readonly(hasMore),
    loadMore,
    reset
  }
}

// Composable for auto-refreshing data
export function useAutoRefresh<T>(
  fetchFn: () => Promise<T | null>,
  intervalMs: number = REFRESH_INTERVALS.status
) {
  const data = ref<T | null>(null) as Ref<T | null>
  const loading = ref(false)
  const error = ref<string | null>(null)
  let intervalId: ReturnType<typeof setInterval> | null = null

  async function refresh(): Promise<T | null> {
    loading.value = true
    error.value = null

    try {
      const result = await fetchFn()
      data.value = result
      return result
    } catch (err: any) {
      error.value = err?.message || 'Refresh failed'
      return null
    } finally {
      loading.value = false
    }
  }

  function start(autoRefresh = true) {
    refresh()
    if (autoRefresh) {
      intervalId = setInterval(refresh, intervalMs)
    }
  }

  function stop() {
    if (intervalId) {
      clearInterval(intervalId)
      intervalId = null
    }
  }

  function updateInterval(ms: number) {
    stop()
    intervalMs = ms
    start()
  }

  return {
    data: readonly(data),
    loading: readonly(loading),
    error: readonly(error),
    refresh,
    start,
    stop,
    updateInterval
  }
}

// Re-export constants for convenience
export {
  DEFAULT_BONDING_PORT,
  DEFAULT_MTU,
  DEFAULT_WEIGHT,
  DEFAULT_PRIORITY,
  DEFAULT_COST,
  DEFAULT_SLA,
  REFRESH_INTERVALS
}
