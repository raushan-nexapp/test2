//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Form validation and state management composable

import { ref, reactive, computed, watch, toRaw, type ComputedRef } from 'vue'

export interface ValidationRule {
  validate: (value: any) => boolean
  message: string
}

export interface FieldConfig {
  value: any
  rules?: ValidationRule[]
  touched?: boolean
  dirty?: boolean
}

export interface UseFormOptions<T extends Record<string, any>> {
  initialValues: T
  validationSchema?: Partial<Record<keyof T, ValidationRule[]>>
  validateOnChange?: boolean
  validateOnBlur?: boolean
}

export interface UseFormReturn<T extends Record<string, any>> {
  // State
  values: T
  errors: Record<string, string>
  touched: Record<string, boolean>
  dirty: Record<string, boolean>

  // Computed
  isValid: ComputedRef<boolean>
  isDirty: ComputedRef<boolean>
  isTouched: ComputedRef<boolean>
  hasErrors: ComputedRef<boolean>

  // Actions
  setFieldValue: (field: keyof T, value: any) => void
  setFieldError: (field: keyof T, message: string) => void
  setFieldTouched: (field: keyof T, touched: boolean) => void
  validateField: (field: keyof T) => boolean
  validateAll: () => boolean
  resetForm: (newValues?: Partial<T>) => void
  clearErrors: () => void

  // Submit
  handleSubmit: (onSubmit: (values: T) => Promise<void>) => Promise<void>
}

export function useForm<T extends Record<string, any>>(
  options: UseFormOptions<T>
): UseFormReturn<T> {
  const {
    initialValues,
    validationSchema,
    validateOnChange = true,
    validateOnBlur = true
  } = options

  // Create reactive state
  const values = reactive({ ...initialValues }) as T
  const errors = reactive<Record<string, string>>({})
  const touched = reactive<Record<string, boolean>>({})
  const dirty = reactive<Record<string, boolean>>({})

  // Track if form has been submitted
  const isSubmitted = ref(false)

  // Track original values for dirty checking
  const originalValues = { ...initialValues }

  // Computed
  const isValid = computed(() => {
    return Object.values(errors).every(error => !error)
  })

  const isDirty = computed(() => {
    return Object.values(dirty).some(d => d)
  })

  const isTouched = computed(() => {
    return Object.values(touched).some(t => t)
  })

  const hasErrors = computed(() => {
    return Object.values(errors).some(error => !!error)
  })

  // Validate single field
  function validateField(field: keyof T): boolean {
    const rules = validationSchema?.[field]
    if (!rules || rules.length === 0) {
      errors[field as string] = ''
      return true
    }

    const value = values[field]
    for (const rule of rules) {
      if (!rule.validate(value)) {
        errors[field as string] = rule.message
        return false
      }
    }

    errors[field as string] = ''
    return true
  }

  // Validate all fields
  function validateAll(): boolean {
    let isFormValid = true

    if (validationSchema) {
      for (const field of Object.keys(validationSchema) as (keyof T)[]) {
        const fieldValid = validateField(field)
        if (!fieldValid) {
          isFormValid = false
        }
      }
    }

    return isFormValid
  }

  // Set field value
  function setFieldValue(field: keyof T, value: any) {
    values[field] = value
    dirty[field as string] = value !== originalValues[field as string]

    if (validateOnChange) {
      validateField(field)
    }
  }

  // Set field error
  function setFieldError(field: keyof T, message: string) {
    errors[field as string] = message
  }

  // Set field touched
  function setFieldTouched(field: keyof T, isTouched: boolean) {
    touched[field as string] = isTouched
    if (isTouched && validateOnBlur) {
      validateField(field)
    }
  }

  // Reset form
  function resetForm(newValues?: Partial<T>) {
    // Reset values
    Object.assign(values, newValues || initialValues)

    // Update original values
    Object.assign(originalValues, newValues || initialValues)

    // Clear errors
    Object.keys(errors).forEach(key => {
      errors[key] = ''
    })

    // Reset touched and dirty
    Object.keys(touched).forEach(key => {
      touched[key] = false
    })
    Object.keys(dirty).forEach(key => {
      dirty[key] = false
    })

    isSubmitted.value = false
  }

  // Clear errors
  function clearErrors() {
    Object.keys(errors).forEach(key => {
      errors[key] = ''
    })
  }

  // Handle form submission
  async function handleSubmit(onSubmit: (values: T) => Promise<void>): Promise<void> {
    isSubmitted.value = true
    const isFormValid = validateAll()

    if (!isFormValid) {
      return
    }

    // Mark all fields as touched
    Object.keys(touched).forEach(key => {
      touched[key] = true
    })

    await onSubmit(toRaw(values))
  }

  // Watch for changes and validate
  if (validateOnChange) {
    watch(
      () => values,
      () => {
        if (validationSchema) {
          for (const field of Object.keys(validationSchema) as (keyof T)[]) {
            if (touched[field as string]) {
              validateField(field)
            }
          }
        }
      },
      { deep: true }
    )
  }

  return {
    // State
    values,
    errors,
    touched,
    dirty,

    // Computed
    isValid,
    isDirty,
    isTouched,
    hasErrors,

    // Actions
    setFieldValue,
    setFieldError,
    setFieldTouched,
    validateField,
    validateAll,
    resetForm,
    clearErrors,

    // Submit
    handleSubmit
  }
}

// Common validation rules
export const ValidationRules = {
  required: (message = 'This field is required'): ValidationRule => ({
    validate: (value) => {
      if (value === null || value === undefined) return false
      if (typeof value === 'string') return value.trim().length > 0
      if (Array.isArray(value)) return value.length > 0
      return true
    },
    message
  }),

  minLength: (min: number, message?: string): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      return String(value).length >= min
    },
    message: message || `Minimum ${min} characters required`
  }),

  maxLength: (max: number, message?: string): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      return String(value).length <= max
    },
    message: message || `Maximum ${max} characters allowed`
  }),

  pattern: (regex: RegExp, message: string): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      return regex.test(String(value))
    },
    message
  }),

  email: (message = 'Invalid email address'): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      return emailRegex.test(String(value))
    },
    message
  }),

  number: (message = 'Must be a number'): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      return !isNaN(Number(value))
    },
    message
  }),

  min: (min: number, message?: string): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      return Number(value) >= min
    },
    message: message || `Minimum value is ${min}`
  }),

  max: (max: number, message?: string): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      return Number(value) <= max
    },
    message: message || `Maximum value is ${max}`
  }),

  ipv4: (message = 'Invalid IPv4 address'): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      const ipv4Regex = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/
      return ipv4Regex.test(String(value))
    },
    message
  }),

  port: (message = 'Invalid port number (1-65535)'): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      const port = Number(value)
      return port >= 1 && port <= 65535
    },
    message
  }),

  alphanumeric: (message = 'Only letters and numbers allowed'): ValidationRule => ({
    validate: (value) => {
      if (!value) return true
      return /^[a-zA-Z0-9]+$/.test(String(value))
    },
    message
  })
}
