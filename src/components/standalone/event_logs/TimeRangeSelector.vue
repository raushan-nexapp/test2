<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

  Shared time range selector with ARIA toggle-group semantics.
  Used by Dashboard, SecurityReport, TrafficReport.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { TimeRangeId } from '@/composables/useTimeRange'

defineProps<{
  modelValue: TimeRangeId
  buttons: Array<{ id: TimeRangeId; label: string }>
  lastRefreshed?: Date | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: TimeRangeId): void
}>()

const { t } = useI18n()

function formatLastRefreshed(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="flex items-center justify-between">
    <div class="flex items-center gap-3">
      <span class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('standalone.event_logs.dashboard.time_range_label') }}
      </span>
      <span
        v-if="lastRefreshed"
        class="text-xs text-gray-400 dark:text-gray-500"
      >
        {{ t('standalone.event_logs.last_refreshed', { time: formatLastRefreshed(lastRefreshed) }) }}
      </span>
    </div>
    <div role="radiogroup" :aria-label="t('standalone.event_logs.dashboard.time_range_label')" class="flex gap-2">
      <button
        v-for="opt in buttons"
        :key="opt.id"
        role="radio"
        :aria-checked="modelValue === opt.id"
        class="rounded-md border px-3 py-1.5 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1"
        :class="
          modelValue === opt.id
            ? 'border-primary-500 bg-primary-500 text-white'
            : 'border-gray-300 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700'
        "
        @click="emit('update:modelValue', opt.id)"
      >
        {{ opt.label }}
      </button>
    </div>
  </div>
</template>
