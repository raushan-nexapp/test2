<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { NeSkeleton, NeInlineNotification } from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useEventLogsStore } from '@/stores/standalone/eventLogs'
import EventLogsContent from '@/components/standalone/event_logs/EventLogsContent.vue'
import EventDetailView from '@/components/standalone/event_logs/EventDetailView.vue'
import type { EventRecord } from '@/composables/useEventLogs'
import { onMounted, ref, watch } from 'vue'

const props = defineProps<{
  category?: string
}>()

const { t } = useI18n()
const eventLogsStore = useEventLogsStore()
const loadError = ref<string>('')

// Detail state
const selectedEvent = ref<EventRecord | null>(null)
const detailLoading = ref(false)

// Sync category prop → store
watch(
  () => props.category,
  (newCat) => {
    const cat = newCat || 'all'
    if (eventLogsStore.selectedCategory !== cat) {
      eventLogsStore.setCategory(cat)
    }
  },
  { immediate: true }
)

onMounted(async () => {
  try {
    await eventLogsStore.fetchActiveServices()
  } catch (err: any) {
    loadError.value = err?.message || String(err)
  } finally {
    eventLogsStore.setLoaded(true)
  }
})

async function handleSelectEvent(event: EventRecord) {
  selectedEvent.value = event
  detailLoading.value = true
  try {
    const result = await ubusCall('ns.events', 'get-event', { id: event.id })
    if (result.data?.event) {
      selectedEvent.value = result.data.event as EventRecord
    }
  } catch (err) {
    console.error('Failed to fetch event detail:', err)
  } finally {
    detailLoading.value = false
  }
}

function handleCloseDetail() {
  selectedEvent.value = null
}

function handleAddFilter(field: string, value: string) {
  eventLogsStore.setFilters({ [field]: value })
  selectedEvent.value = null
}

const contentRef = ref<InstanceType<typeof EventLogsContent> | null>(null)
</script>

<template>
  <div>
    <!-- Loading state -->
    <NeSkeleton v-if="!eventLogsStore.isLoaded" :lines="10" size="lg" />

    <!-- Error state -->
    <NeInlineNotification
      v-else-if="loadError"
      kind="error"
      :title="t('standalone.event_logs.error_loading')"
      :description="loadError"
      class="mb-4"
    />

    <!-- Main two-panel layout -->
    <template v-else>
      <div
        class="flex overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-950"
        style="height: calc(100vh - 11rem)"
      >
        <!-- Left: filter bar + table + pagination -->
        <div class="flex min-w-0 flex-1 flex-col">
          <EventLogsContent
            ref="contentRef"
            @select-event="handleSelectEvent"
          />
        </div>

        <!-- Right: detail panel (slides in when event selected) -->
        <div
          v-if="selectedEvent"
          class="w-[440px] shrink-0 border-l border-gray-200 dark:border-gray-700"
        >
          <EventDetailView
            :event="selectedEvent"
            :loading="detailLoading"
            @back="handleCloseDetail"
            @add-filter="handleAddFilter"
          />
        </div>
      </div>
    </template>
  </div>
</template>
