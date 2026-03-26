<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, computed, onMounted, watch } from 'vue'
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
import SimpleStat from '@/components/charts/SimpleStat.vue'
import BasicPieChart from '@/components/charts/BasicPieChart.vue'
import BasicBarChart from '@/components/charts/BasicBarChart.vue'
import TimeLineChart from '@/components/charts/TimeLineChart.vue'
import TimeRangeSelector from './TimeRangeSelector.vue'
import { ubusCall } from '@/lib/standalone/ubus'
import { useTimeRange } from '@/composables/useTimeRange'
import {
  CYAN_500, CYAN_600, INDIGO_500, INDIGO_600,
  EMERALD_500, EMERALD_600, VIOLET_500, VIOLET_600,
  AMBER_500, AMBER_600, ROSE_500, ROSE_600,
  LIME_500, LIME_600, FUCHSIA_500, FUCHSIA_600,
  GRAY_50, GRAY_900
} from '@/lib/color'

const { t } = useI18n()
const themeStore = useThemeStore()
const { timeRange, timeParams, timeRangeButtons, loading, lastRefreshed, startAutoRefresh, runFetchAll } = useTimeRange()

// Threat Score
const threatScore = ref(0)
const threatScoreLabel = computed(() => {
  if (threatScore.value >= 70) return t('standalone.event_logs.reports.score_high')
  if (threatScore.value >= 40) return t('standalone.event_logs.reports.score_medium')
  return t('standalone.event_logs.reports.score_low')
})
const threatScoreColor = computed(() => {
  if (threatScore.value >= 70) return 'text-rose-600 dark:text-rose-500'
  if (threatScore.value >= 40) return 'text-amber-600 dark:text-amber-500'
  return 'text-emerald-600 dark:text-emerald-500'
})

// Summary card data
const totalEvents = ref(0)
const eventsToday = ref(0)
const criticalCount = ref(0)
const warningCount = ref(0)

// Chart data
const severityLabels = ref<string[]>([])
const severityData = ref<number[]>([])
const categoryLabels = ref<string[]>([])
const categoryData = ref<number[]>([])
const trendLabels = ref<number[]>([])
const trendData = ref<number[]>([])

// Top blocked IPs
const topBlockedIps = ref<Array<{ ip: string; count: number }>>([])

// Category display name lookup (dot in key conflicts with i18n dot notation)
const CATEGORY_DISPLAY_NAMES: Record<string, string> = {
  'traffic.forward': t('standalone.event_logs.category_names.traffic_forward'),
  'traffic.local': t('standalone.event_logs.category_names.traffic_local'),
  'events.system': t('standalone.event_logs.category_names.events_system'),
  'events.admin': t('standalone.event_logs.category_names.events_admin'),
  'security.ips': t('standalone.event_logs.category_names.security_ips'),
  'security.malware': t('standalone.event_logs.category_names.security_malware'),
  'security.webfilter': t('standalone.event_logs.category_names.security_webfilter'),
  'security.appcontrol': t('standalone.event_logs.category_names.security_appcontrol'),
  'dns.query': t('standalone.event_logs.category_names.dns_query')
}

function getCategoryDisplayName(raw: string): string {
  return CATEGORY_DISPLAY_NAMES[raw] || raw.replace('.', ' / ')
}

// Severity → color mapping (by name, not position, since API sorts by count)
// Heat-gradient: red(critical) → orange(error) → amber(warning) → cyan(info) → gray(debug)
const SEVERITY_COLOR_MAP: Record<string, [string, string]> = {
  emergency:    [ROSE_600, ROSE_500],            // Deep red — most severe
  critical:     ['#dc2626', '#ef4444'],          // Red-600/500 — critical danger
  error:        ['#ea580c', '#f97316'],          // Orange-600/500 — distinct from warning
  warning:      [AMBER_600, AMBER_500],          // Amber — caution
  notification: [INDIGO_600, INDIGO_500],         // Indigo — mid-range
  information:  [CYAN_600, CYAN_500],            // Cyan — vibrant, clean (dominant segment)
  notice:       [EMERALD_600, EMERALD_500],      // Green — normal
  debug:        ['#6b7280', '#9ca3af']           // Gray-500/400 — lowest priority
}

const severityColors = computed(() => {
  const isLight = themeStore.isLight
  return severityLabels.value.map((label) => {
    const key = label.toLowerCase()
    const pair = SEVERITY_COLOR_MAP[key] || [FUCHSIA_600, FUCHSIA_500]
    return isLight ? pair[0] : pair[1]
  })
})

// Category chart colors
const categoryColors = computed(() => {
  const isLight = themeStore.isLight
  return [
    isLight ? CYAN_600 : CYAN_500,
    isLight ? INDIGO_600 : INDIGO_500,
    isLight ? EMERALD_600 : EMERALD_500,
    isLight ? VIOLET_600 : VIOLET_500,
    isLight ? AMBER_600 : AMBER_500,
    isLight ? ROSE_600 : ROSE_500,
    isLight ? LIME_600 : LIME_500,
    isLight ? FUCHSIA_600 : FUCHSIA_500,
    isLight ? CYAN_600 : CYAN_500,
    isLight ? INDIGO_600 : INDIGO_500,
    isLight ? EMERALD_600 : EMERALD_500
  ]
})

// Chart datasets
const severityDatasets = computed(() => [
  {
    data: severityData.value,
    backgroundColor: severityColors.value.slice(0, severityData.value.length),
    borderColor: themeStore.isLight ? GRAY_50 : GRAY_900,
    borderWidth: 2
  }
])

const categoryDatasets = computed(() => [
  {
    label: t('standalone.event_logs.dashboard.events'),
    data: categoryData.value,
    backgroundColor: categoryColors.value.slice(0, categoryData.value.length)
  }
])

const trendDatasets = computed(() => [
  {
    label: t('standalone.event_logs.dashboard.event_count'),
    data: trendData.value,
    borderColor: themeStore.isLight ? CYAN_600 : CYAN_500,
    backgroundColor: themeStore.isLight ? 'rgba(8, 145, 178, 0.1)' : 'rgba(6, 182, 212, 0.1)',
    fill: true,
    tension: 0.3,
    pointRadius: 3,
    borderWidth: 2
  }
])

// Fetch functions
async function fetchThreatScore() {
  try {
    const result = await ubusCall('ns.events', 'get-threat-score', timeParams.value)
    if (result.data) {
      threatScore.value = result.data.score || 0
    }
  } catch (err) {
    console.error('Failed to fetch threat score:', err)
  }
}

async function fetchStats() {
  try {
    const now = Math.floor(Date.now() / 1000)
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const todayEpoch = Math.floor(todayStart.getTime() / 1000)

    // Always fetch today's stats for summary cards
    const todayResult = await ubusCall('ns.events', 'get-stats', {
      time_from: todayEpoch,
      time_to: now
    })

    if (todayResult.data) {
      const bySev = todayResult.data.by_severity || []
      eventsToday.value = bySev.reduce((sum: number, s: any) => sum + (s.total || 0), 0)
      criticalCount.value = bySev.find((s: any) => s.severity === 'critical')?.total || 0
      warningCount.value = bySev.find((s: any) => s.severity === 'warning')?.total || 0
    }

    // Fetch stats for selected time range (charts)
    const rangeResult = await ubusCall('ns.events', 'get-stats', timeParams.value)

    if (rangeResult.data) {
      const bySev = rangeResult.data.by_severity || []
      totalEvents.value = bySev.reduce((sum: number, s: any) => sum + (s.total || 0), 0)

      const filteredSev = bySev.filter((s: any) => s.total > 0)
      severityLabels.value = filteredSev.map((s: any) => capitalize(s.severity))
      severityData.value = filteredSev.map((s: any) => s.total)

      const byCat = (rangeResult.data.by_category || []).filter((c: any) => c.total > 0)
      categoryLabels.value = byCat.map((c: any) => getCategoryDisplayName(c.category))
      categoryData.value = byCat.map((c: any) => c.total)
    }
  } catch (err) {
    console.error('Failed to fetch stats:', err)
  }
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
}

async function fetchTrend() {
  try {
    const result = await ubusCall('ns.events', 'get-timeseries', {
      interval: 'day',
      ...timeParams.value
    })

    if (result.data?.timeseries) {
      trendLabels.value = result.data.timeseries.map((t: any) => new Date(t.period).getTime())
      trendData.value = result.data.timeseries.map((t: any) => t.count)
    }
  } catch (err) {
    console.error('Failed to fetch trend:', err)
  }
}

async function fetchTopBlocked() {
  try {
    const result = await ubusCall('ns.events', 'top-talkers', {
      limit: 10,
      ...timeParams.value
    })

    if (result.data?.top_blocked) {
      topBlockedIps.value = result.data.top_blocked
    }
  } catch (err) {
    console.error('Failed to fetch top blocked:', err)
  }
}

async function fetchAll() {
  await Promise.all([fetchStats(), fetchTrend(), fetchTopBlocked(), fetchThreatScore()])
}

watch(timeRange, () => runFetchAll(fetchAll))

onMounted(() => {
  runFetchAll(fetchAll)
  startAutoRefresh(fetchAll)
})
</script>

<template>
  <div class="mt-2 space-y-6">
    <!-- Page heading -->
    <div>
      <h1 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {{ t('standalone.event_logs.dashboard.title') }}
      </h1>
      <p class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('standalone.event_logs.dashboard.description') }}
      </p>
    </div>

    <!-- Time Range Selector -->
    <TimeRangeSelector
      v-model="timeRange"
      :buttons="timeRangeButtons"
      :last-refreshed="lastRefreshed"
    />

    <!-- Summary Cards (5 across: Threat Score + 4 stats) -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <NeCard
        :title="t('standalone.event_logs.reports.threat_score')"
        :loading="loading"
        :skeletonLines="1"
      >
        <div class="text-center">
          <span class="text-3xl font-bold" :class="threatScoreColor">{{ threatScore }}</span>
          <span class="ml-1 text-sm" :class="threatScoreColor">/100</span>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ threatScoreLabel }}</p>
        </div>
      </NeCard>
      <NeCard
        :title="t('standalone.event_logs.dashboard.total_events')"
        :loading="loading"
        :skeletonLines="1"
      >
        <SimpleStat>{{ totalEvents.toLocaleString() }}</SimpleStat>
      </NeCard>
      <NeCard
        :title="t('standalone.event_logs.dashboard.events_today')"
        :loading="loading"
        :skeletonLines="1"
      >
        <SimpleStat>{{ eventsToday.toLocaleString() }}</SimpleStat>
      </NeCard>
      <NeCard
        :title="t('standalone.event_logs.dashboard.critical_events')"
        :loading="loading"
        :skeletonLines="1"
      >
        <SimpleStat>{{ criticalCount.toLocaleString() }}</SimpleStat>
      </NeCard>
      <NeCard
        :title="t('standalone.event_logs.dashboard.warning_events')"
        :loading="loading"
        :skeletonLines="1"
      >
        <SimpleStat>{{ warningCount.toLocaleString() }}</SimpleStat>
      </NeCard>
    </div>

    <!-- Charts Row: Severity Donut + Category Bar -->
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <NeCard
        :title="t('standalone.event_logs.dashboard.severity_distribution')"
        :loading="loading"
        :skeletonLines="6"
      >
        <BasicPieChart
          v-if="severityData.length > 0"
          :labels="severityLabels"
          :datasets="severityDatasets"
          height="280px"
        />
        <NeEmptyState
          v-else-if="!loading"
          :title="t('standalone.event_logs.dashboard.no_data')"
          :icon="['fas', 'chart-pie']"
        />
      </NeCard>
      <NeCard
        :title="t('standalone.event_logs.dashboard.events_by_category')"
        :loading="loading"
        :skeletonLines="6"
      >
        <BasicBarChart
          v-if="categoryData.length > 0"
          :labels="categoryLabels"
          :datasets="categoryDatasets"
          height="280px"
          :is-horizontal="true"
          :show-values-on-bars="true"
        />
        <NeEmptyState
          v-else-if="!loading"
          :title="t('standalone.event_logs.dashboard.no_data')"
          :icon="['fas', 'chart-bar']"
        />
      </NeCard>
    </div>

    <!-- Trend Line Chart (full width) -->
    <NeCard
      :title="t('standalone.event_logs.dashboard.event_trend')"
      :loading="loading"
      :skeletonLines="6"
    >
      <TimeLineChart
        v-if="trendData.length > 0"
        :labels="trendLabels"
        :datasets="trendDatasets"
        height="250px"
        :show-legend="true"
        :options="{ scales: { x: { time: { unit: 'day', displayFormats: { day: 'MMM dd' } } } } }"
      />
      <NeEmptyState
        v-else-if="!loading"
        :title="t('standalone.event_logs.dashboard.no_data')"
        :icon="['fas', 'chart-line']"
      />
    </NeCard>

    <!-- Top 10 Blocked IPs -->
    <NeCard
      :title="t('standalone.event_logs.dashboard.top_blocked_ips')"
      :loading="loading"
      :skeletonLines="6"
    >
      <NeTable
        v-if="topBlockedIps.length > 0"
        :aria-label="t('standalone.event_logs.dashboard.top_blocked_ips')"
      >
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.event_logs.dashboard.ip_address') }}</NeTableHeadCell>
          <NeTableHeadCell>{{
            t('standalone.event_logs.dashboard.blocked_count')
          }}</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(item, index) in topBlockedIps" :key="item.ip">
            <NeTableCell>{{ index + 1 }}</NeTableCell>
            <NeTableCell>{{ item.ip }}</NeTableCell>
            <NeTableCell>{{ item.count.toLocaleString() }}</NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
      <NeEmptyState
        v-else-if="!loading"
        :title="t('standalone.event_logs.dashboard.no_blocked_ips')"
        :icon="['fas', 'shield-halved']"
      />
    </NeCard>
  </div>
</template>
