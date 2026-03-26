<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<template>
  <div class="skeleton-loader" :class="size" :aria-label="ariaLabel">
    <div v-if="variant === 'text'" class="skeleton-text">
      <div v-for="i in lines" :key="i" class="skeleton-line" :style="{ width: getLineWidth(i) }"></div>
    </div>

    <div v-else-if="variant === 'avatar'" class="skeleton-avatar"></div>

    <div v-else-if="variant === 'image'" class="skeleton-image"></div>

    <div v-else-if="variant === 'card'" class="skeleton-card">
      <div class="skeleton-card-header">
        <div v-if="showAvatar" class="skeleton-avatar"></div>
        <div class="skeleton-card-title"></div>
      </div>
      <div class="skeleton-card-body">
        <div v-for="i in lines" :key="i" class="skeleton-line" :style="{ width: getLineWidth(i) }"></div>
      </div>
    </div>

    <div v-else-if="variant === 'table'" class="skeleton-table">
      <div class="skeleton-table-header">
        <div v-for="i in columns" :key="'h'+i" class="skeleton-table-cell"></div>
      </div>
      <div v-for="row in rows" :key="'r'+row" class="skeleton-table-row">
        <div v-for="col in columns" :key="col" class="skeleton-table-cell"></div>
      </div>
    </div>

    <div v-else class="skeleton-generic"></div>
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  variant?: 'text' | 'avatar' | 'image' | 'card' | 'table' | 'generic'
  lines?: number
  columns?: number
  rows?: number
  size?: 'sm' | 'md' | 'lg'
  showAvatar?: boolean
  ariaLabel?: string
}>(), {
  variant: 'text',
  lines: 3,
  columns: 4,
  rows: 5,
  size: 'md',
  showAvatar: true,
  ariaLabel: 'Loading...'
})

function getLineWidth(index: number): string {
  // Make lines progressively shorter
  const widths = ['100%', '85%', '70%', '60%', '50%']
  return widths[(index - 1) % widths.length] ?? '100%'
}
</script>

<style scoped>
.skeleton-loader {
  @apply animate-pulse;
}

/* Sizes */
.sm {
  @apply text-sm;
}

.md {
  @apply text-base;
}

.lg {
  @apply text-lg;
}

/* Text variant */
.skeleton-text {
  @apply space-y-2;
}

.skeleton-line {
  @apply h-4 rounded bg-gray-200 dark:bg-gray-700;
}

/* Avatar */
.skeleton-avatar {
  @apply w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700;
}

/* Image */
.skeleton-image {
  @apply w-full h-48 rounded-lg bg-gray-200 dark:bg-gray-700;
}

/* Card */
.skeleton-card {
  @apply p-4 border border-gray-200 dark:border-gray-700 rounded-lg;
}

.skeleton-card-header {
  @apply flex items-center gap-3 mb-4;
}

.skeleton-card-title {
  @apply flex-1 h-6 rounded bg-gray-200 dark:bg-gray-700;
}

.skeleton-card-body {
  @apply space-y-2;
}

/* Table */
.skeleton-table {
  @apply w-full;
}

.skeleton-table-header {
  @apply flex gap-4 p-3 border-b border-gray-200 dark:border-gray-700;
}

.skeleton-table-row {
  @apply flex gap-4 p-3 border-b border-gray-100 dark:border-gray-800;
}

.skeleton-table-cell {
  @apply flex-1 h-4 rounded bg-gray-100 dark:bg-gray-800;
}

/* Generic */
.skeleton-generic {
  @apply w-full h-20 rounded bg-gray-200 dark:bg-gray-700;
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
  animation: shimmer 1.5s ease-in-out infinite;
}
</style>
