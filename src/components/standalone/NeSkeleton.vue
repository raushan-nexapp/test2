<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<template>
  <div class="skeleton-loader" :class="size" role="status" :aria-label="ariaLabel">
    <div v-if="variant === 'text'" class="skeleton-text">
      <div v-for="i in lines" :key="i" class="skeleton-line" :style="{ width: getLineWidth(i) }"></div>
    </div>

    <div v-else-if="variant === 'avatar'" class="skeleton-avatar"></div>

    <div v-else-if="variant === 'image'" class="skeleton-image"></div>

    <div v-else-if="variant === 'card'" class="skeleton-card">
      <div class="skeleton-card-header">
        <div class="skeleton-avatar"></div>
        <div class="skeleton-card-title"></div>
      </div>
      <div class="skeleton-card-body">
        <div class="skeleton-line" style="width: 100%"></div>
        <div class="skeleton-line" style="width: 80%"></div>
        <div class="skeleton-line" style="width: 60%"></div>
      </div>
    </div>

    <div v-else-if="variant === 'table'" class="skeleton-table">
      <div class="skeleton-table-header">
        <div v-for="i in columns" :key="i" class="skeleton-th"></div>
      </div>
      <div v-for="row in rows" :key="row" class="skeleton-table-row">
        <div v-for="col in columns" :key="col" class="skeleton-td"></div>
      </div>
    </div>

    <div v-else class="skeleton-box"></div>

    <span v-if="showLabel" class="sr-only">{{ loadingLabel }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  variant?: 'box' | 'text' | 'avatar' | 'image' | 'card' | 'table'
  lines?: number
  rows?: number
  columns?: number
  size?: 'sm' | 'md' | 'lg'
  ariaLabel?: string
  showLabel?: boolean
  loadingLabel?: string
}>(), {
  variant: 'box',
  lines: 3,
  rows: 5,
  columns: 4,
  size: 'md',
  ariaLabel: 'Loading',
  showLabel: true,
  loadingLabel: 'Loading...'
})

function getLineWidth(lineIndex: number): string {
  const widths = [100, 90, 80, 70, 60]
  return `${widths[(lineIndex - 1) % widths.length]}%`
}
</script>

<style scoped>
.skeleton-loader {
  @apply animate-pulse;
}

/* Sizes */
.sm {
  @apply text-xs;
}

.md {
  @apply text-sm;
}

.lg {
  @apply text-base;
}

/* Box variant */
.skeleton-box {
  @apply bg-gray-200 dark:bg-gray-700 rounded;
  height: 1rem;
  width: 100%;
}

/* Text variant */
.skeleton-text {
  @apply space-y-2;
}

.skeleton-line {
  @apply h-4 bg-gray-200 dark:bg-gray-700 rounded;
}

/* Avatar variant */
.skeleton-avatar {
  @apply bg-gray-200 dark:bg-gray-700 rounded-full;
  width: 3rem;
  height: 3rem;
}

/* Image variant */
.skeleton-image {
  @apply bg-gray-200 dark:bg-gray-700 rounded;
  width: 100%;
  aspect-ratio: 16/9;
}

/* Card variant */
.skeleton-card {
  @apply border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3;
}

.skeleton-card-header {
  @apply flex items-center space-x-3;
}

.skeleton-card-title {
  @apply flex-1 space-y-2;
}

.skeleton-card-title .skeleton-line {
  height: 1rem;
}

.skeleton-card-body {
  @apply space-y-2 pt-2;
}

/* Table variant */
.skeleton-table {
  @apply w-full space-y-2;
}

.skeleton-table-header {
  @apply flex gap-4 pb-2 border-b border-gray-200 dark:border-gray-700;
}

.skeleton-th {
  @apply flex-1 h-4 bg-gray-200 dark:bg-gray-700 rounded;
}

.skeleton-table-row {
  @apply flex gap-4 py-2 border-b border-gray-100 dark:border-gray-800;
}

.skeleton-td {
  @apply flex-1 h-4 bg-gray-100 dark:bg-gray-800 rounded;
}

/* Animation */
@keyframes shimmer {
  0% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
  100% {
    opacity: 1;
  }
}

.animate-pulse {
  animation: shimmer 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

/* Screen reader only */
.sr-only {
  @apply absolute w-px h-px p-0 -m-px overflow-hidden whitespace-nowrap border-0;
  clip: rect(0, 0, 0, 0);
}
</style>
