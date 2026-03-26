<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<template>
  <div class="error-boundary">
    <slot v-if="!hasError"></slot>
    <div v-else class="error-container">
      <NeInlineNotification
        :title="errorTitle"
        :description="errorMessage"
        kind="error"
      >
        <template #icon>
          <FontAwesomeIcon :icon="faExclamationTriangle" class="h-5 w-5" />
        </template>
      </NeInlineNotification>
      <div class="error-actions">
        <NeButton
          v-if="showRetry"
          kind="primary"
          @click="handleRetry"
          :disabled="retrying"
        >
          <FontAwesomeIcon v-if="retrying" :icon="faSpinner" spin class="mr-2" />
          {{ retryButtonText }}
        </NeButton>
        <NeButton
          v-if="showFallback"
          kind="secondary"
          @click="handleFallback"
        >
          {{ fallbackButtonText }}
        </NeButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onErrorCaptured } from 'vue'
import { NeInlineNotification, NeButton } from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faExclamationTriangle, faSpinner } from '@fortawesome/free-solid-svg-icons'

const props = withDefaults(defineProps<{
  errorTitle?: string
  errorMessage?: string
  showRetry?: boolean
  showFallback?: boolean
  retryButtonText?: string
  fallbackButtonText?: string
  retryable?: boolean
}>(), {
  errorTitle: 'Something went wrong',
  errorMessage: 'An unexpected error occurred. Please try again.',
  showRetry: true,
  showFallback: false,
  retryButtonText: 'Retry',
  fallbackButtonText: 'Go Back',
  retryable: true
})

const emit = defineEmits<{
  (e: 'error', error: Error): void
  (e: 'retry'): void
  (e: 'fallback'): void
}>()

const hasError = ref(false)
const retrying = ref(false)

onErrorCaptured((error: Error, _instance, _info) => {
  console.error('ErrorBoundary caught error:', error)
  hasError.value = true
  emit('error', error)
  return false
})

async function handleRetry() {
  if (!props.retryable) return
  retrying.value = true
  hasError.value = false
  await new Promise(resolve => setTimeout(resolve, 300))
  emit('retry')
  retrying.value = false
}

function handleFallback() {
  emit('fallback')
}

defineExpose({ hasError })
</script>

<style scoped>
.error-boundary {
  width: 100%;
}
.error-container {
  @apply flex flex-col items-center justify-center gap-4 p-6;
}
.error-actions {
  @apply flex gap-3;
}
</style>
