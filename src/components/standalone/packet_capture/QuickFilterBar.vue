<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeButton } from '@nethesis/vue-components'
import { QUICK_FILTERS, type StartCaptureParams } from '@/composables/usePacketCapture'

const { t } = useI18n()

const emit = defineEmits<{
  (e: 'apply', preset: Partial<StartCaptureParams>): void
  (e: 'clear'): void
}>()

const activeFilter = ref<string>('')

const filterKeys = Object.keys(QUICK_FILTERS) as Array<keyof typeof QUICK_FILTERS>

function handleApply(key: string) {
  activeFilter.value = key
  const filter = QUICK_FILTERS[key]
  if (filter) emit('apply', filter)
}

function handleClear() {
  activeFilter.value = ''
  emit('clear')
}
</script>

<template>
  <div>
    <h4 class="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
      {{ t('standalone.packet_capture.quick_filters.title') }}
    </h4>
    <div class="flex flex-wrap items-center gap-2">
      <NeButton
        v-for="key in filterKeys"
        :key="key"
        :kind="activeFilter === key ? 'primary' : 'secondary'"
        size="sm"
        @click="handleApply(key)"
      >
        {{ t(`standalone.packet_capture.quick_filters.${key}`) }}
      </NeButton>
      <NeButton kind="tertiary" size="sm" @click="handleClear">
        {{ t('standalone.packet_capture.quick_filters.clear') }}
      </NeButton>
    </div>
  </div>
</template>

<style scoped>
@reference "@/assets/main.css";
</style>
