//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Safe interval/composable for auto-refreshing data with proper cleanup

import { ref, onUnmounted, computed, type Ref, type ComputedRef } from 'vue'

export interface UsePollingOptions {
  /** Interval in milliseconds */
  interval?: number
  /** Whether to start polling immediately */
  immediate?: boolean
  /** Callback when error occurs */
  onError?: (error: any) => void
}

export interface UsePollingReturn {
  /** Current loading state */
  loading: Ref<boolean>
  /** Error state */
  error: Ref<any>
  /** Whether polling is active */
  isPolling: ComputedRef<boolean>
  /** Start polling */
  start: () => void
  /** Stop polling */
  stop: () => void
  /** Trigger immediate refresh */
  refresh: () => Promise<void>
  /** updateInterval: Update interval dynamically */
  updateInterval: (ms: number) => void
}

/**
 * Composable for safe polling with automatic cleanup
 * Prevents memory leaks by ensuring intervals are always cleared
 */
export function usePolling(
  fetchFn: () => Promise<void>,
  options: UsePollingOptions = {}
): UsePollingReturn {
  const {
    interval: initialInterval = 5000,
    immediate = true,
    onError
  } = options

  const loading = ref(false)
  const error = ref<any>(null)
  const intervalMs = ref(initialInterval)
  let intervalId: ReturnType<typeof setInterval> | null = null

  const isPolling = computed(() => intervalId !== null)

  async function fetchData() {
    loading.value = true
    error.value = null

    try {
      await fetchFn()
    } catch (err: any) {
      error.value = err
      if (onError) {
        onError(err)
      }
    } finally {
      loading.value = false
    }
  }

  function start() {
    if (intervalId) return // Already polling

    // Fetch immediately on start
    fetchData()

    // Set up interval
    intervalId = setInterval(fetchData, intervalMs.value)
  }

  function stop() {
    if (intervalId) {
      clearInterval(intervalId)
      intervalId = null
    }
  }

  async function refresh() {
    await fetchData()
  }

  function updateInterval(ms: number) {
    intervalMs.value = ms
    // If currently polling, restart with new interval
    if (intervalId) {
      stop()
      start()
    }
  }

  // Start immediately if requested
  if (immediate) {
    start()
  }

  // Always clean up on unmount
  onUnmounted(() => {
    stop()
  })

  return {
    loading,
    error,
    isPolling,
    start,
    stop,
    refresh,
    updateInterval
  }
}

/**
 * Create a one-time fetch with loading and error states
 */
export function useFetch<T>(
  fetchFn: () => Promise<T>,
  options: { immediate?: boolean } = {}
) {
  const { immediate = false } = options

  const loading = ref(immediate)
  const error = ref<any>(null)
  const data = ref<T | null>(null)

  async function execute(): Promise<T | null> {
    loading.value = true
    error.value = null

    try {
      const result = await fetchFn()
      data.value = result
      return result
    } catch (err: any) {
      error.value = err
      return null
    } finally {
      loading.value = false
    }
  }

  // Execute immediately if requested
  if (immediate) {
    execute()
  }

  return {
    loading,
    error,
    data,
    execute
  }
}

/**
 * Debounced ref update - useful for search inputs
 */
export function useDebouncedRef<T>(initialValue: T, delay = 300) {
  const value = ref<T>(initialValue)
  const debouncedValue = ref<T>(initialValue)
  let debounceId: ReturnType<typeof setTimeout> | null = null

  function update(newValue: T) {
    value.value = newValue

    if (debounceId) {
      clearTimeout(debounceId)
    }

    debounceId = setTimeout(() => {
      debouncedValue.value = newValue
    }, delay)
  }

  onUnmounted(() => {
    if (debounceId) {
      clearTimeout(debounceId)
    }
  })

  return {
    value,
    debouncedValue,
    update
  }
}
