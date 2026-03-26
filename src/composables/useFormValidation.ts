//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Form validation composable with common validators

import { ref, reactive, computed, watch } from 'vue'

export interface ValidationRule {
  required?: boolean
  minLength?: number
  maxLength?: number
  min?: number
  max?: number
  pattern?: RegExp
  custom?: (value: any) => string | null
  message?: string
}

export interface FieldConfig {
  name: string
  value: any
  rules?: ValidationRule
  label?: string
}

export interface ValidationResult {
  valid: boolean
  errors: Record<string, string>
}

export function useFormValidation(fields: FieldConfig[]) {
  const errors = reactive<Record<string, string>>({})

  // Initialize fields
  const fieldValues = reactive<Record<string, any>>({})
  fields.forEach(field => {
    fieldValues[field.name] = field.value
  })

  // Validate single field
  function validateField(name: string, value: any, rules?: ValidationRule): string | null {
    if (!rules) return null

    // Required check
    if (rules.required) {
      if (value === null || value === undefined || value === '') {
        return rules.message || `${name} is required`
      }
    }

    // Skip other validations if empty and not required
    if (value === null || value === undefined || value === '') {
      return null
    }

    // String validations
    if (typeof value === 'string') {
      if (rules.minLength && value.length < rules.minLength) {
        return rules.message || `${name} must be at least ${rules.minLength} characters`
      }
      if (rules.maxLength && value.length > rules.maxLength) {
        return rules.message || `${name} must be at most ${rules.maxLength} characters`
      }
      if (rules.pattern && !rules.pattern.test(value)) {
        return rules.message || `${name} format is invalid`
      }
    }

    // Number validations
    if (typeof value === 'number') {
      if (rules.min !== undefined && value < rules.min) {
        return rules.message || `${name} must be at least ${rules.min}`
      }
      if (rules.max !== undefined && value > rules.max) {
        return rules.message || `${name} must be at most ${rules.max}`
      }
    }

    // Custom validation
    if (rules.custom) {
      const customError = rules.custom(value)
      if (customError) {
        return rules.message || customError
      }
    }

    return null
  }

  // Validate all fields
  function validate(): boolean {
    let isValid = true

    fields.forEach(field => {
      const value = fieldValues[field.name]
      const error = validateField(field.label || field.name, value, field.rules)
      if (error) {
        errors[field.name] = error
        isValid = false
      } else {
        delete errors[field.name]
      }
    })

    return isValid
  }

  // Clear all errors
  function clearErrors() {
    Object.keys(errors).forEach(key => {
      delete errors[key]
    })
  }

  // Clear single field error
  function clearFieldError(name: string) {
    delete errors[name]
  }

  // Validate on change (optional)
  function validateOnChange(name: string, rules?: ValidationRule) {
    const field = fields.find(f => f.name === name)
    if (field) {
      const value = fieldValues[name]
      const error = validateField(field.label || name, value, rules)
      if (error) {
        errors[name] = error
      } else {
        delete errors[name]
      }
    }
  }

  // Has errors
  const hasErrors = computed(() => Object.keys(errors).length > 0)

  // Get error count
  const errorCount = computed(() => Object.keys(errors).length)

  return {
    fieldValues,
    errors,
    validate,
    validateField,
    clearErrors,
    clearFieldError,
    validateOnChange,
    hasErrors,
    errorCount
  }
}

// Common validation rules
export const ValidationRules = {
  // Required field
  required: (message?: string): ValidationRule => ({
    required: true,
    message
  }),

  // Email validation
  email: (message?: string): ValidationRule => ({
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    message: message || 'Please enter a valid email address'
  }),

  // IPv4 address
  ipv4: (message?: string): ValidationRule => ({
    pattern: /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/,
    message: message || 'Please enter a valid IPv4 address'
  }),

  // IPv6 address
  ipv6: (message?: string): ValidationRule => ({
    pattern: /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/,
    message: message || 'Please enter a valid IPv6 address'
  }),

  // Port number (1-65535)
  port: (message?: string): ValidationRule => ({
    min: 1,
    max: 65535,
    message: message || 'Port must be between 1 and 65535'
  }),

  // UDP port (1024-65535)
  udpPort: (message?: string): ValidationRule => ({
    min: 1024,
    max: 65535,
    message: message || 'UDP port must be between 1024 and 65535'
  }),

  // Alphanumeric
  alphanumeric: (message?: string): ValidationRule => ({
    pattern: /^[a-zA-Z0-9]+$/,
    message: message || 'Only letters and numbers are allowed'
  }),

  // Alphanumeric with underscores
  alphanumericUnderscore: (message?: string): ValidationRule => ({
    pattern: /^[a-zA-Z0-9_]+$/,
    message: message || 'Only letters, numbers, and underscores are allowed'
  }),

  // Alphanumeric with dashes
  alphanumericDash: (message?: string): ValidationRule => ({
    pattern: /^[a-zA-Z0-9-]+$/,
    message: message || 'Only letters, numbers, and dashes are allowed'
  }),

  // Alphanumeric with dashes and dots
  alphanumericDashDot: (message?: string): ValidationRule => ({
    pattern: /^[a-zA-Z0-9-.]+$/,
    message: message || 'Only letters, numbers, dashes, and dots are allowed'
  }),

  // Number range
  range: (min: number, max: number, message?: string): ValidationRule => ({
    min,
    max,
    message: message || `Value must be between ${min} and ${max}`
  }),

  // String length
  length: (min: number, max: number, message?: string): ValidationRule => ({
    minLength: min,
    maxLength: max,
    message: message || `Length must be between ${min} and ${max} characters`
  }),

  // URL validation
  url: (message?: string): ValidationRule => ({
    pattern: /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/,
    message: message || 'Please enter a valid URL'
  }),

  // MAC address
  macAddress: (message?: string): ValidationRule => ({
    pattern: /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/,
    message: message || 'Please enter a valid MAC address'
  }),

  // Custom pattern
  pattern: (regex: RegExp, message: string): ValidationRule => ({
    pattern: regex,
    message
  })
}
