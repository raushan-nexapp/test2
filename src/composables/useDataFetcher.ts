//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Composable for data fetching with caching, polling, and error handling

import { ref, shallowRef, computed, onUnmounted, type Ref, type ShallowRef, type ComputedRef } from 'vue'
import { type ApiResponse } from './useApiErrorHandling'
import { API_TIMEOUTS } from '@/constants/nsBonding'

export interface UseDataFetcherOptions<T> {
  // API call function
  fetcher: () => Promise<ApiResponse<T>>

  // Polling interval in ms (0 = no polling)
  pollingInterval?: number

  // Initial data
  initialData?: T

  // Auto fetch on mount
  immediate?: boolean

  // Cache duration in ms (0 = no cache)
  cacheDuration?: number

  // Timeout for API call in ms
  timeout?: number

  // Callback on error
  onError?: (error: any) => void

  // Callback on success
  onSuccess?: (data: T) => void
}

export interface UseDataFetcherReturn<T> {
  // State
  data: ShallowRef<T | null>
  loading: Ref<boolean>
  error: Ref<string>

  // Actions
  fetch: () => Promise<void>
  refresh: () => Promise<void>

  // Polling control
  startPolling: () => void
  stopPolling: () => void
  isPolling: Ref<boolean>

  // Computed
  hasData: ComputedRef<boolean>
  hasError: ComputedRef<boolean>
}

export function useDataFetcher<T>(options: UseDataFetcherOptions<T>): UseDataFetcherReturn<T> {
  const {
    fetcher,
    pollingInterval = 0,
    initialData = null as T,
    immediate = true,
    cacheDuration = 0,
    timeout = API_TIMEOUTS.default,
    onError,
    onSuccess
  } = options

  // State
  const data = shallowRef<T | null>(initialData)
  const loading = ref(false)
  const error = ref('')
  const isPolling = ref(false)

  // Cache
  let cachedData: T | null = initialData
  let cacheTimestamp = 0
  let pollingTimer: ReturnType<typeof setInterval> | null = null
  let abortController: AbortController | null = null

  // Check if cache is valid
  function isCacheValid(): boolean {
    if (cacheDuration <= 0 || cacheTimestamp === 0) return false
    return Date.now() - cacheTimestamp < cacheDuration
  }

  // Fetch data
  async function fetch(): Promise<void> {
    // Check cache first
    if (isCacheValid() && cachedData !== null && !loading.value) {
      data.value = cachedData
      return
    }

    // Don't refetch if already loading
    if (loading.value) return

    loading.value = true
    error.value = ''

    try {
      // Create abort controller for timeout
      abortController = new AbortController()
      const timeoutId = setTimeout(() => {
        abortController?.abort()
      }, timeout)

      const response = await fetcher()

      clearTimeout(timeoutId)

      if (response.error) {
        const errMsg = typeof response.error === 'string'
          ? response.error
          : (response.error as any)?.message || 'Unknown error'
        error.value = errMsg
        onError?.(errMsg)
      } else {
        const result = response.result ?? null
        data.value = result as T
        cachedData = result as T
        cacheTimestamp = Date.now()
        onSuccess?.(result as T)
      }
    } catch (err: any) {
      const errMsg = err?.message || err?.toString() || 'Failed to fetch data'
      error.value = errMsg
      onError?.(err)
    } finally {
      loading.value = false
      abortController = null
    }
  }

  // Refresh (force fetch, ignore cache)
  async function refresh(): Promise<void> {
    cacheTimestamp = 0
    cachedData = null
    await fetch()
  }

  // Start polling
  function startPolling(): void {
    if (pollingInterval <= 0 || isPolling.value) return

    isPolling.value = true
    fetch() // Fetch immediately

    pollingTimer = setInterval(() => {
      fetch()
    }, pollingInterval)
  }

  // Stop polling
  function stopPolling(): void {
    if (pollingTimer) {
      clearInterval(pollingTimer)
      pollingTimer = null
    }
    isPolling.value = false
  }

  // Computed
  const hasData = computed(() => data.value !== null)
  const hasError = computed(() => !!error.value)

  // Auto fetch on mount
  if (immediate) {
    fetch()

    // Start polling if configured
    if (pollingInterval > 0) {
      startPolling()
    }
  }

  // Cleanup on unmount
  onUnmounted(() => {
    stopPolling()
    if (abortController) {
      abortController.abort()
    }
  })

  return {
    data,
    loading,
    error,
    fetch,
    refresh,
    startPolling,
    stopPolling,
    isPolling,
    hasData,
    hasError
  }
}

// Shorthand for simple API calls with error handling
export async function fetchApi<T>(
  fetcher: () => Promise<ApiResponse<T>>,
  options: {
    loading?: Ref<boolean>
    error?: Ref<string>
    timeout?: number
    cache?: T
  } = {}
): Promise<T | null> {
  const { loading, error, timeout = API_TIMEOUTS.default, cache } = options

  if (loading) loading.value = true
  if (error) error.value = ''

  try {
    const abortController = new AbortController()
    const timeoutId = setTimeout(() => abortController.abort(), timeout)

    const response = await fetcher()

    clearTimeout(timeoutId)

    if (response.error) {
      const errMsg = typeof response.error === 'string'
        ? response.error
        : (response.error as any)?.message || 'Unknown error'
      if (error) error.value = errMsg
      return cache ?? null
    }

    return (response.result ?? cache ?? null) as T
  } catch (err: any) {
    const errMsg = err?.message || err?.toString() || 'Failed to fetch'
    if (error) error.value = errMsg
    return cache ?? null
  } finally {
    if (loading) loading.value = false
  }
}
