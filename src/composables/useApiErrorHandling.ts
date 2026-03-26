//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Unified error handling utilities for NS-Bonding API calls

import { ref, computed } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'

// API Response type
export interface ApiResponse<T = any> {
  result?: T
  error?: string | { message: string; references?: string[] }
  validation?: { errors: { parameter: string; message: string; value: string }[] }
}

// Error types
export interface ErrorDetails {
  title: string
  description: string
  kind: 'error' | 'warning' | 'info' | 'success'
}

// Parse API error response into standardized format
export function parseApiError(response: ApiResponse | null | undefined, defaultMessage = 'An error occurred'): ErrorDetails {
  if (!response) {
    return {
      title: 'Error',
      description: defaultMessage,
      kind: 'error'
    }
  }

  // Handle validation errors
  if (response.validation?.errors?.length) {
    const validationErrors = response.validation.errors
      .map(e => `${e.parameter}: ${e.message}`)
      .join(', ')

    return {
      title: 'Validation Error',
      description: validationErrors,
      kind: 'error'
    }
  }

  // Handle standard error
  if (response.error) {
    if (typeof response.error === 'string') {
      return {
        title: 'Error',
        description: response.error,
        kind: 'error'
      }
    }

    // Object error format
    if (typeof response.error === 'object' && 'message' in response.error) {
      return {
        title: 'Error',
        description: (response.error as any).message,
        kind: 'error'
      }
    }
  }

  return {
    title: 'Error',
    description: defaultMessage,
    kind: 'error'
  }
}

// Check if API response has error
export function hasApiError(response: ApiResponse | null | undefined): boolean {
  if (!response) return true
  return !!response.error || !!response.validation?.errors?.length
}

// Extract result from API response with fallback
export function getApiResult<T>(response: ApiResponse<T> | null | undefined, fallback: T): T {
  if (!response || hasApiError(response)) {
    return fallback
  }
  return response.result ?? fallback
}

// Execute API call with standardized error handling
export async function withApiErrorHandling<T>(
  apiCall: () => Promise<ApiResponse<T>>,
  options: {
    notifyOnError?: boolean
    notifyOnSuccess?: boolean
    successMessage?: string
    errorTitle?: string
    errorMessage?: string
  } = {}
): Promise<{ success: boolean; data?: T; error?: ErrorDetails }> {
  const {
    notifyOnError = true,
    notifyOnSuccess = false,
    successMessage,
    errorTitle,
    errorMessage = 'An error occurred'
  } = options

  try {
    const response = await apiCall()

    if (hasApiError(response)) {
      const error = parseApiError(response, errorMessage)

      if (notifyOnError) {
        const notificationsStore = useNotificationsStore()
        notificationsStore.createNotification({
          title: errorTitle || error.title,
          description: error.description,
          kind: error.kind
        })
      }

      return { success: false, error }
    }

    if (notifyOnSuccess && successMessage) {
      const notificationsStore = useNotificationsStore()
      notificationsStore.createNotification({
        title: 'Success',
        description: successMessage,
        kind: 'success'
      })
    }

    return { success: true, data: getApiResult(response, undefined as T) }
  } catch (err: any) {
    const error: ErrorDetails = {
      title: errorTitle || 'Error',
      description: err?.message || errorMessage,
      kind: 'error'
    }

    if (notifyOnError) {
      const notificationsStore = useNotificationsStore()
      notificationsStore.createNotification({
        title: error.title,
        description: error.description,
        kind: 'error'
      })
    }

    return { success: false, error }
  }
}

// Create a reactive error state
export function useErrorState() {
  const error = ref<ErrorDetails>({
    title: '',
    description: '',
    kind: 'error'
  })

  const hasError = computed(() => !!error.value.description)

  function setError(title: string, description: string, kind: ErrorDetails['kind'] = 'error') {
    error.value = { title, description, kind }
  }

  function clearError() {
    error.value = { title: '', description: '', kind: 'error' }
  }

  function setErrorFromResponse(response: ApiResponse | null | undefined, defaultMessage = 'An error occurred') {
    error.value = parseApiError(response, defaultMessage)
  }

  return {
    error,
    hasError,
    setError,
    clearError,
    setErrorFromResponse
  }
}
