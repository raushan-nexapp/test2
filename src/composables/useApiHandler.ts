//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import type { AxiosError } from 'axios'
import { useNotificationsStore } from '@/stores/notifications'

// Standardized error types
export interface ApiError {
  message: string
  code?: string
  details?: Record<string, string[]>
  references?: string[]
}

export interface ValidationError {
  field: string
  message: string
  value?: string
}

// Response wrapper
export interface ApiResponse<T> {
  result?: T
  error?: string | ApiError
  validation?: { errors: ValidationError[] }
}

/**
 * Extract error message from various response formats
 */
export function getErrorMessage(error: unknown): string {
  // Handle Axios errors
  if (isAxiosError(error)) {
    // Network error
    if (!error.response) {
      return error.message || 'Network error. Please check your connection.'
    }

    // Server returned error
    const data = error.response.data as any
    if (data?.message) {
      return data.message
    }
    if (data?.error?.message) {
      return data.error.message
    }
    return `Server error: ${error.response.status}`
  }

  // Handle API response errors
  if (isApiError(error)) {
    if (typeof error === 'string') {
      return error
    }
    if (error.message) {
      return error.message
    }
  }

  // Handle validation errors
  if (isValidationError(error)) {
    return error.errors.map(e => `${e.field}: ${e.message}`).join(', ')
  }

  // Handle standard errors
  if (error instanceof Error) {
    return error.message
  }

  // Fallback
  return 'An unexpected error occurred'
}

/**
 * Check if error is from Axios
 */
export function isAxiosError(error: unknown): error is AxiosError {
  return typeof error === 'object' && error !== null && 'isAxiosError' in error
}

/**
 * Check if error is API error format
 */
export function isApiError(error: unknown): error is string | ApiError {
  return typeof error === 'string' || (typeof error === 'object' && error !== null && 'message' in error)
}

/**
 * Check if error is validation error format
 */
export function isValidationError(error: unknown): error is { errors: ValidationError[] } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'errors' in error &&
    Array.isArray((error as any).errors)
  )
}

/**
 * Standardized error handler for API calls
 * Returns tuple: [data, error]
 */
export async function handleApiCall<T>(
  apiCall: () => Promise<ApiResponse<T>>,
  options: {
    notifyOnError?: boolean
    errorTitle?: string
    onSuccess?: (data: T) => void
    onError?: (error: string) => void
  } = {}
): Promise<[T | null, string | null]> {
  const {
    notifyOnError = true,
    errorTitle = 'Error',
    onSuccess,
    onError
  } = options

  try {
    const response = await apiCall()

    // Handle API-level errors
    if (response.error) {
      const errorMessage = getErrorMessage(response.error)

      if (notifyOnError) {
        const notificationsStore = useNotificationsStore()
        notificationsStore.createNotification({
          title: errorTitle,
          description: errorMessage,
          kind: 'error'
        })
      }

      if (onError) {
        onError(errorMessage)
      }

      return [null, errorMessage]
    }

    // Handle validation errors
    if (response.validation?.errors) {
      const errorMessage = response.validation.errors
        .map(e => `${e.field}: ${e.message}`)
        .join(', ')

      if (notifyOnError) {
        const notificationsStore = useNotificationsStore()
        notificationsStore.createNotification({
          title: 'Validation Error',
          description: errorMessage,
          kind: 'warning'
        })
      }

      if (onError) {
        onError(errorMessage)
      }

      return [null, errorMessage]
    }

    // Success
    const data = response.result as T
    if (onSuccess) {
      onSuccess(data)
    }

    return [data, null]
  } catch (error) {
    const errorMessage = getErrorMessage(error)

    if (notifyOnError) {
      const notificationsStore = useNotificationsStore()
      notificationsStore.createNotification({
        title: errorTitle,
        description: errorMessage,
        kind: 'error'
      })
    }

    if (onError) {
      onError(errorMessage)
    }

    return [null, errorMessage]
  }
}

/**
 * Create a type-safe API caller with standardized error handling
 */
export function createApiCaller() {
  return {
    async call<T>(
      method: () => Promise<ApiResponse<T>>,
      options?: {
        notifyOnError?: boolean
        errorTitle?: string
      }
    ): Promise<T | null> {
      const [data, error] = await handleApiCall(method, options)
      return data
    },

    async callWithResult<T>(
      method: () => Promise<ApiResponse<T>>,
      options?: {
        notifyOnError?: boolean
        errorTitle?: string
      }
    ): Promise<{ data: T | null; error: string | null }> {
      const [data, error] = await handleApiCall(method, options)
      return { data, error }
    }
  }
}

/**
 * Format validation errors for display
 */
export function formatValidationErrors(errors: ValidationError[]): Record<string, string> {
  const errorBag: Record<string, string> = {}

  for (const error of errors) {
    errorBag[error.field] = error.message
  }

  return errorBag
}

/**
 * Check if response has error
 */
export function hasError<T>(response: ApiResponse<T>): boolean {
  return !!response.error || !!response.validation?.errors
}

/**
 * Extract result or throw
 */
export function getResultOrThrow<T>(response: ApiResponse<T>): T {
  if (response.error) {
    throw new Error(getErrorMessage(response.error))
  }
  if (response.validation?.errors) {
    throw new Error(formatValidationErrors(response.validation.errors).toString())
  }
  if (!response.result) {
    throw new Error('No result in response')
  }
  return response.result
}
