<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch } from 'vue'
import { NeButton } from '@nethesis/vue-components'

const props = withDefaults(defineProps<{
  loading?: boolean
  disabled?: boolean
  kind?: 'primary' | 'secondary' | 'tertiary' | 'danger'
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  type?: 'button' | 'submit' | 'reset'
  title?: string
}>(), {
  loading: false,
  disabled: false,
  kind: 'primary',
  size: 'md',
  type: 'button'
})

const isLoading = ref(props.loading)

watch(() => props.loading, (newVal) => {
  isLoading.value = newVal
})

function handleClick(event: MouseEvent) {
  if (isLoading.value || props.disabled) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
}
</script>

<template>
  <NeButton
    :kind="kind"
    :size="size"
    :type="type"
    :disabled="disabled || loading"
    :title="title"
    @click="handleClick"
  >
    <template #prefix>
      <slot name="prefix"></slot>
    </template>
    <span v-if="loading" class="loading-content">
      <svg class="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
      </svg>
      <slot name="loading">Loading...</slot>
    </span>
    <span v-else>
      <slot></slot>
    </span>
    <template #suffix>
      <slot name="suffix"></slot>
    </template>
  </NeButton>
</template>

<style scoped>
.loading-content {
  @apply flex items-center;
}
</style>
