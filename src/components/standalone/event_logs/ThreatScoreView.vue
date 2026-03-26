<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import {
  NeCard,
  NeEmptyState,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell
} from '@nethesis/vue-components'
import { Doughnut } from 'vue-chartjs'
import { Chart as ChartJS, ArcElement, Tooltip } from 'chart.js'
import TimeLineChart from '@/components/charts/TimeLineChart.vue'
import { ubusCall } from '@/lib/standalone/ubus'
import {
  CYAN_500, CYAN_600,
  EMERALD_500, EMERALD_600,
  AMBER_500, AMBER_600,
  ROSE_500, ROSE_600
} from '@/lib/color'

ChartJS.register(ArcElement, Tooltip)

const { t } = useI18n()
const themeStore = useThemeStore()
const loading = ref(true)
const timeRange = ref('all')

// Threat Score data
const threatScore = ref(0)
const totalSecurityEvents = ref(0)

// Threats by type breakdown
const threatsByType = ref<Array<{ category: string; count: number }>>([])

// Detection timeline
const timelineLabels = ref<number[]>([])
const timelineData = ref<number[]>([])

let refreshTimer: ReturnType<typeof setInterval> | null = null

const timeParams = computed(() => {
  const now = Math.floor(Date.now() / 1000)
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayEpoch = Math.floor(todayStart.getTime() / 1000)

  switch (timeRange.value) {
    case 'today':
      return { time_from: todayEpoch, time_to: now }
    case 'all':
      return { time_from: 0, time_to: now }
    default:
      return { time_from: 0, time_to: now }
  }
})

const timeRangeButtons = computed(() => [
  { id: 'today', label: t('standalone.event_logs.dashboard.range_today') },
  { id: 'all', label: t('standalone.event_logs.dashboard.range_all') }
])

// Threat Score gauge
const gaugeColor = computed(() => {
  if (threatScore.value >= 70) return themeStore.isLight ? ROSE_600 : ROSE_500
  if (threatScore.value >= 40) return themeStore.isLight ? AMBER_600 : AMBER_500
  return themeStore.isLight ? EMERALD_600 : EMERALD_500
})

const gaugeData = computed(() => ({
  datasets: [
    {
      data: [threatScore.value, 100 - threatScore.value],
      backgroundColor: [gaugeColor.value, themeStore.isLight ? '#e5e7eb' : '#374151'],
      borderWidth: 0,
      circumference: 180,
      rotation: 270,
      cutout: '75%'
    }
  ]
}))

const gaugeOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    tooltip: { enabled: false },
    legend: { display: false }
  }
}))

const scoreLabel = computed(() => {
  if (threatScore.value >= 70) return t('standalone.event_logs.reports.score_high')
  if (threatScore.value >= 40) return t('standalone.event_logs.reports.score_medium')
  return t('standalone.event_logs.reports.score_low')
})

// Category display names (i18n-aware)
const categoryDisplayNames: Record<string, string> = {
  'security.ips': t('standalone.event_logs.category_names.security_ips'),
  'security.malware': t('standalone.event_logs.category_names.security_malware'),
  'security.webfilter': t('standalone.event_logs.category_names.security_webfilter'),
  'security.appcontrol': t('standalone.event_logs.category_names.security_appcontrol')
}

// Timeline datasets
const timelineDatasets = computed(() => [
  {
    label: t('standalone.event_logs.reports.security_events'),
    data: timelineData.value,
    borderColor: themeStore.isLight ? ROSE_600 : ROSE_500,
    backgroundColor: themeStore.isLight ? 'rgba(225, 29, 72, 0.1)' : 'rgba(244, 63, 94, 0.1)',
    fill: true,
    tension: 0.3,
    pointRadius: 2
  }
])

// Fetch functions
async function fetchThreatScore() {
  try {
    const result = await ubusCall('ns.events', 'get-threat-score', timeParams.value)
    if (result.data) {
      threatScore.value = result.data.score || 0
      totalSecurityEvents.value = result.data.total_security_events || 0
    }
  } catch (err) {
    console.error('Failed to fetch threat score:', err)
  }
}

async function fetchThreats() {
  try {
    const result = await ubusCall('ns.events', 'get-stats', timeParams.value)
    if (result.data?.by_category) {
      const securityCategories = [
        'security.ips',
        'security.malware',
        'security.webfilter',
        'security.appcontrol'
      ]
      threatsByType.value = result.data.by_category
        .filter((c: any) => securityCategories.includes(c.category))
        .sort((a: any, b: any) => b.total - a.total)
        .map((c: any) => ({ category: c.category, count: c.total }))
    }
  } catch (err) {
    console.error('Failed to fetch threats:', err)
  }
}

async function fetchTimeline() {
  try {
    const result = await ubusCall('ns.events', 'get-timeseries', {
      interval: 'day',
      ...timeParams.value
    })
    if (result.data?.timeseries) {
      timelineLabels.value = result.data.timeseries.map((t: any) => new Date(t.period).getTime())
      timelineData.value = result.data.timeseries.map((t: any) => t.count)
    }
  } catch (err) {
    console.error('Failed to fetch timeline:', err)
  }
}

async function fetchAll() {
  loading.value = true
  try {
    await Promise.all([fetchThreatScore(), fetchThreats(), fetchTimeline()])
  } catch (err) {
    console.error('Threat score fetch error:', err)
  } finally {
    loading.value = false
  }
}

function setTimeRange(range: string) {
  timeRange.value = range
  fetchAll()
}

onMounted(() => {
  fetchAll()
  refreshTimer = setInterval(fetchAll, 60000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})
</script>

<template>
  <div class="mt-2 space-y-6">
    <!-- Time Range Selector -->
    <div class="flex items-center justify-between">
      <span class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('standalone.event_logs.reports.time_range_label') }}
      </span>
      <div class="flex gap-2">
        <button
          v-for="opt in timeRangeButtons"
          :key="opt.id"
          class="rounded-md border px-3 py-1.5 text-sm"
          :class="
            timeRange === opt.id
              ? 'border-primary-500 bg-primary-500 text-white'
              : 'border-gray-300 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700'
          "
          @click="setTimeRange(opt.id)"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- Threat Score Gauge (prominent) -->
    <NeCard
      :title="t('standalone.event_logs.reports.threat_score')"
      :loading="loading"
      :skeletonLines="4"
    >
      <div class="flex flex-col items-center py-4">
        <div class="relative h-48 w-80">
          <Doughnut
            :data="gaugeData"
            :options="gaugeOptions"
            :style="{ height: '192px', width: '320px' }"
          />
          <!-- Score number overlaid on gauge -->
          <div class="absolute inset-0 flex flex-col items-center justify-end pb-3">
            <span class="text-5xl font-bold" :style="{ color: gaugeColor }">
              {{ threatScore }}
            </span>
            <span class="text-sm text-gray-500 dark:text-gray-400">{{ scoreLabel }}</span>
          </div>
        </div>
        <p class="mt-3 text-center text-sm text-gray-500 dark:text-gray-400">
          {{ t('standalone.event_logs.reports.threat_score_description') }}
        </p>
        <p class="text-sm text-gray-400 dark:text-gray-500">
          {{ totalSecurityEvents.toLocaleString() }}
          {{ t('standalone.event_logs.reports.security_events').toLowerCase() }}
        </p>
      </div>
    </NeCard>

    <!-- Threats by Type + Activity Timeline (side by side) -->
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <!-- Threats by Type -->
      <NeCard
        :title="t('standalone.event_logs.reports.threats_by_type')"
        :loading="loading"
        :skeletonLines="4"
      >
        <NeTable
          v-if="threatsByType.length > 0"
          :aria-label="t('standalone.event_logs.reports.threats_by_type')"
        >
          <NeTableHead>
            <NeTableHeadCell>{{ t('standalone.event_logs.reports.category') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.event_logs.reports.count') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="item in threatsByType" :key="item.category">
              <NeTableCell>{{ categoryDisplayNames[item.category] || item.category }}</NeTableCell>
              <NeTableCell>{{ item.count.toLocaleString() }}</NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
        <NeEmptyState
          v-else
          :title="t('standalone.event_logs.reports.no_data')"
          :icon="['fas', 'shield-halved']"
        />
      </NeCard>

      <!-- Security Event Activity Timeline -->
      <NeCard
        :title="t('standalone.event_logs.reports.detection_timeline')"
        :loading="loading"
        :skeletonLines="4"
      >
        <TimeLineChart
          v-if="timelineLabels.length > 0"
          :labels="timelineLabels"
          :datasets="timelineDatasets"
          height="200"
        />
        <NeEmptyState
          v-else
          :title="t('standalone.event_logs.reports.no_data')"
          :icon="['fas', 'chart-line']"
        />
      </NeCard>
    </div>
  </div>
</template>
