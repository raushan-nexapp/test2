<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeCard,
  NeEmptyState,
  NeProgressBar
} from '@nethesis/vue-components'
import TimeRangeSelector from './TimeRangeSelector.vue'
import { ubusCall } from '@/lib/standalone/ubus'
import { useTimeRange } from '@/composables/useTimeRange'

const { t } = useI18n()
const { timeRange, timeParams, timeRangeButtons, loading, lastRefreshed, startAutoRefresh, runFetchAll } = useTimeRange()

const topSources = ref<Array<{ ip: string; count: number }>>([])
const topDestinations = ref<Array<{ ip: string; count: number }>>([])
const topProtocols = ref<Array<{ protocol: string; count: number }>>([])

// Max values for bar width calculation
const maxSourceCount = computed(() => topSources.value[0]?.count || 1)
const maxDestCount = computed(() => topDestinations.value[0]?.count || 1)
const maxProtoCount = computed(() => topProtocols.value[0]?.count || 1)

function barPct(count: number, max: number): number {
  return Math.max(2, Math.round((count / max) * 100))
}

async function fetchData() {
  const result = await ubusCall('ns.events', 'top-talkers', {
    limit: 10,
    ...timeParams.value
  })

  if (result.data) {
    topSources.value = result.data.top_sources || []
    topDestinations.value = result.data.top_destinations || []
    topProtocols.value = result.data.top_protocols || []
  }
}

watch(timeRange, () => runFetchAll(fetchData))

onMounted(() => {
  runFetchAll(fetchData)
  startAutoRefresh(fetchData)
})
</script>

<template>
  <div class="mt-2 space-y-6">
    <!-- Page heading -->
    <div>
      <h1 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {{ t('standalone.event_logs.reports.traffic_title') }}
      </h1>
      <p class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('standalone.event_logs.reports.traffic_description') }}
      </p>
    </div>

    <!-- Time Range Selector -->
    <TimeRangeSelector
      v-model="timeRange"
      :buttons="timeRangeButtons"
      :last-refreshed="lastRefreshed"
    />

    <!-- Top Sources & Top Destinations side by side -->
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <!-- Top Sources -->
      <NeCard
        :title="t('standalone.event_logs.reports.top_sources')"
        :loading="loading"
        :skeletonLines="6"
      >
        <div v-if="topSources.length > 0" class="space-y-3">
          <div
            v-for="(item, index) in topSources"
            :key="item.ip"
            class="flex items-center gap-3"
          >
            <span class="w-5 shrink-0 text-right text-xs font-medium text-gray-400 dark:text-gray-500">{{ index + 1 }}</span>
            <div class="min-w-0 flex-1">
              <div class="mb-1 flex items-center justify-between">
                <span class="truncate text-sm font-medium text-gray-800 dark:text-gray-200">{{ item.ip }}</span>
                <span class="ml-2 shrink-0 text-xs font-semibold text-gray-500 dark:text-gray-400">{{ item.count.toLocaleString() }}</span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div
                  class="h-full rounded-full bg-cyan-500 transition-all dark:bg-cyan-400"
                  :style="{ width: barPct(item.count, maxSourceCount) + '%' }"
                />
              </div>
            </div>
          </div>
        </div>
        <NeEmptyState
          v-else-if="!loading"
          :title="t('standalone.event_logs.reports.no_data')"
          :icon="['fas', 'network-wired']"
        />
      </NeCard>

      <!-- Top Destinations -->
      <NeCard
        :title="t('standalone.event_logs.reports.top_destinations')"
        :loading="loading"
        :skeletonLines="6"
      >
        <div v-if="topDestinations.length > 0" class="space-y-3">
          <div
            v-for="(item, index) in topDestinations"
            :key="item.ip"
            class="flex items-center gap-3"
          >
            <span class="w-5 shrink-0 text-right text-xs font-medium text-gray-400 dark:text-gray-500">{{ index + 1 }}</span>
            <div class="min-w-0 flex-1">
              <div class="mb-1 flex items-center justify-between">
                <span class="truncate text-sm font-medium text-gray-800 dark:text-gray-200">{{ item.ip }}</span>
                <span class="ml-2 shrink-0 text-xs font-semibold text-gray-500 dark:text-gray-400">{{ item.count.toLocaleString() }}</span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div
                  class="h-full rounded-full bg-indigo-500 transition-all dark:bg-indigo-400"
                  :style="{ width: barPct(item.count, maxDestCount) + '%' }"
                />
              </div>
            </div>
          </div>
        </div>
        <NeEmptyState
          v-else-if="!loading"
          :title="t('standalone.event_logs.reports.no_data')"
          :icon="['fas', 'network-wired']"
        />
      </NeCard>
    </div>

    <!-- Top Protocols (full width) -->
    <NeCard
      :title="t('standalone.event_logs.reports.top_protocols')"
      :loading="loading"
      :skeletonLines="4"
    >
      <div v-if="topProtocols.length > 0" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="item in topProtocols"
          :key="item.protocol"
          class="flex items-center gap-3 rounded-lg border border-gray-200 px-4 py-3 dark:border-gray-700"
        >
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
            {{ (item.protocol || '?').toUpperCase().slice(0, 4) }}
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold text-gray-800 dark:text-gray-200">
              {{ (item.protocol || 'Unknown').toUpperCase() }}
            </p>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ item.count.toLocaleString() }} events
            </p>
          </div>
          <div class="w-16">
            <NeProgressBar
              :progress="barPct(item.count, maxProtoCount)"
              size="sm"
              color="primary"
            />
          </div>
        </div>
      </div>
      <NeEmptyState
        v-else-if="!loading"
        :title="t('standalone.event_logs.reports.no_data')"
        :icon="['fas', 'network-wired']"
      />
    </NeCard>
  </div>
</template>
