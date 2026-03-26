<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

  Security Report — combines threat score gauge, threats by type,
  top blocked IPs, and detection timeline with enhanced visuals.
-->

<script lang="ts" setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import {
  NeCard,
  NeEmptyState
} from '@nethesis/vue-components'
import SimpleStat from '@/components/charts/SimpleStat.vue'
import TimeLineChart from '@/components/charts/TimeLineChart.vue'
import TimeRangeSelector from './TimeRangeSelector.vue'
import { Doughnut } from 'vue-chartjs'
import { Chart as ChartJS, ArcElement, Tooltip } from 'chart.js'
import { ubusCall } from '@/lib/standalone/ubus'
import { useTimeRange } from '@/composables/useTimeRange'
import {
  EMERALD_500, EMERALD_600,
  AMBER_500, AMBER_600,
  ROSE_500, ROSE_600,
  CYAN_500, CYAN_600,
  INDIGO_500, INDIGO_600,
  VIOLET_500, VIOLET_600,
  FUCHSIA_500, FUCHSIA_600
} from '@/lib/color'

ChartJS.register(ArcElement, Tooltip)

const { t } = useI18n()
const themeStore = useThemeStore()
const { timeRange, timeParams, timeRangeButtons, loading, lastRefreshed, startAutoRefresh, runFetchAll } = useTimeRange()

// Threat Score
const threatScore = ref(0)
const totalSecurityEvents = ref(0)

// Threats by type
const threatsByType = ref<Array<{ category: string; count: number }>>([])

// Top blocked IPs
const topBlockedIps = ref<Array<{ ip: string; count: number }>>([])

// Severity breakdown from security events
const criticalCount = ref(0)
const warningCount = ref(0)

// Detection timeline
const timelineLabels = ref<number[]>([])
const timelineData = ref<number[]>([])

// Category display name lookup
const CATEGORY_DISPLAY_NAMES: Record<string, string> = {
  'security.ips': t('standalone.event_logs.category_names.security_ips'),
  'security.malware': t('standalone.event_logs.category_names.security_malware'),
  'security.webfilter': t('standalone.event_logs.category_names.security_webfilter'),
  'security.appcontrol': t('standalone.event_logs.category_names.security_appcontrol')
}

// Category color mapping for visual bars
const CATEGORY_COLORS: Record<string, { light: string; dark: string; bg_light: string; bg_dark: string }> = {
  'security.malware': { light: ROSE_600, dark: ROSE_500, bg_light: 'bg-rose-100', bg_dark: 'dark:bg-rose-900/30' },
  'security.ips': { light: AMBER_600, dark: AMBER_500, bg_light: 'bg-amber-100', bg_dark: 'dark:bg-amber-900/30' },
  'security.webfilter': { light: INDIGO_600, dark: INDIGO_500, bg_light: 'bg-indigo-100', bg_dark: 'dark:bg-indigo-900/30' },
  'security.appcontrol': { light: CYAN_600, dark: CYAN_500, bg_light: 'bg-cyan-100', bg_dark: 'dark:bg-cyan-900/30' }
}

// Category icon abbreviation
const CATEGORY_ICONS: Record<string, string> = {
  'security.malware': 'MAL',
  'security.ips': 'IPS',
  'security.webfilter': 'WEB',
  'security.appcontrol': 'APP'
}

function getCategoryDisplayName(raw: string): string {
  return CATEGORY_DISPLAY_NAMES[raw] || raw.replace('.', ' / ')
}

function getCategoryColor(category: string): string {
  const colors = CATEGORY_COLORS[category]
  if (!colors) return themeStore.isLight ? FUCHSIA_600 : FUCHSIA_500
  return themeStore.isLight ? colors.light : colors.dark
}

// Max values for bar width calculation
const maxThreatCount = computed(() => threatsByType.value[0]?.count || 1)
const maxBlockedCount = computed(() => topBlockedIps.value[0]?.count || 1)

function barPct(count: number, max: number): number {
  return Math.max(2, Math.round((count / max) * 100))
}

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

const threatScoreColor = computed(() => {
  if (threatScore.value >= 70) return 'text-rose-600 dark:text-rose-500'
  if (threatScore.value >= 40) return 'text-amber-600 dark:text-amber-500'
  return 'text-emerald-600 dark:text-emerald-500'
})

// Timeline datasets
const timelineDatasets = computed(() => [
  {
    label: t('standalone.event_logs.reports.security_events'),
    data: timelineData.value,
    borderColor: themeStore.isLight ? ROSE_600 : ROSE_500,
    backgroundColor: themeStore.isLight ? 'rgba(225, 29, 72, 0.1)' : 'rgba(244, 63, 94, 0.1)',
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
    if (result.data?.by_severity) {
      const bySev = result.data.by_severity
      criticalCount.value = bySev.find((s: any) => s.severity === 'critical')?.total || 0
      warningCount.value = bySev.find((s: any) => s.severity === 'warning')?.total || 0
    }
  } catch (err) {
    console.error('Failed to fetch threats:', err)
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
  try {
    await Promise.all([fetchThreatScore(), fetchThreats(), fetchTopBlocked(), fetchTimeline()])
  } catch (err) {
    console.error('Failed to fetch security report data:', err)
  }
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
        {{ t('standalone.event_logs.reports.security_title') }}
      </h1>
      <p class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('standalone.event_logs.reports.security_description') }}
      </p>
    </div>

    <!-- Time Range Selector -->
    <TimeRangeSelector
      v-model="timeRange"
      :buttons="timeRangeButtons"
      :last-refreshed="lastRefreshed"
    />

    <!-- Summary Cards Row -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <!-- Threat Score Card -->
      <NeCard
        :title="t('standalone.event_logs.reports.threat_score')"
        :loading="loading"
        :skeletonLines="1"
      >
        <div class="text-center">
          <span class="text-3xl font-bold" :class="threatScoreColor">{{ threatScore }}</span>
          <span class="ml-1 text-sm" :class="threatScoreColor">/100</span>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ scoreLabel }}</p>
        </div>
      </NeCard>

      <!-- Total Security Events -->
      <NeCard
        :title="t('standalone.event_logs.reports.security_events')"
        :loading="loading"
        :skeletonLines="1"
      >
        <SimpleStat>{{ totalSecurityEvents.toLocaleString() }}</SimpleStat>
      </NeCard>

      <!-- Critical Threats -->
      <NeCard
        :title="t('standalone.event_logs.dashboard.critical_events')"
        :loading="loading"
        :skeletonLines="1"
      >
        <SimpleStat>{{ criticalCount.toLocaleString() }}</SimpleStat>
      </NeCard>

      <!-- Blocked IPs Count -->
      <NeCard
        :title="t('standalone.event_logs.reports.top_blocked_ips')"
        :loading="loading"
        :skeletonLines="1"
      >
        <SimpleStat>{{ topBlockedIps.length }}</SimpleStat>
      </NeCard>
    </div>

    <!-- Threat Score Gauge + Threats by Type (side by side) -->
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <!-- Threat Score Gauge -->
      <NeCard
        :title="t('standalone.event_logs.reports.threat_score')"
        :loading="loading"
        :skeletonLines="4"
      >
        <div class="flex flex-col items-center py-4">
          <div class="relative h-40 w-64">
            <Doughnut
              :data="gaugeData"
              :options="gaugeOptions"
              :style="{ height: '160px', width: '256px' }"
            />
            <!-- Score number overlaid on gauge -->
            <div class="absolute inset-0 flex flex-col items-center justify-end pb-2">
              <span class="text-4xl font-bold" :style="{ color: gaugeColor }">
                {{ threatScore }}
              </span>
              <span class="text-xs text-gray-500 dark:text-gray-400">{{ scoreLabel }}</span>
            </div>
          </div>
          <p class="mt-2 text-center text-xs text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.reports.threat_score_description') }}
          </p>
          <p class="text-xs text-gray-400 dark:text-gray-500">
            {{ totalSecurityEvents.toLocaleString() }}
            {{ t('standalone.event_logs.reports.security_events').toLowerCase() }}
          </p>
        </div>
      </NeCard>

      <!-- Threats by Type (visual bars) -->
      <NeCard
        :title="t('standalone.event_logs.reports.threats_by_type')"
        :loading="loading"
        :skeletonLines="4"
      >
        <div v-if="threatsByType.length > 0" class="space-y-3">
          <div
            v-for="item in threatsByType"
            :key="item.category"
            class="flex items-center gap-3"
          >
            <!-- Category icon badge -->
            <div
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
              :class="[
                CATEGORY_COLORS[item.category]?.bg_light || 'bg-fuchsia-100',
                CATEGORY_COLORS[item.category]?.bg_dark || 'dark:bg-fuchsia-900/30'
              ]"
              :style="{ color: getCategoryColor(item.category) }"
            >
              {{ CATEGORY_ICONS[item.category] || '?' }}
            </div>
            <!-- Bar and label -->
            <div class="min-w-0 flex-1">
              <div class="mb-1 flex items-center justify-between">
                <span class="truncate text-sm font-medium text-gray-800 dark:text-gray-200">
                  {{ getCategoryDisplayName(item.category) }}
                </span>
                <span class="ml-2 shrink-0 text-xs font-semibold text-gray-500 dark:text-gray-400">
                  {{ item.count.toLocaleString() }}
                </span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div
                  class="h-full rounded-full transition-all"
                  :style="{
                    width: barPct(item.count, maxThreatCount) + '%',
                    backgroundColor: getCategoryColor(item.category)
                  }"
                />
              </div>
            </div>
          </div>
        </div>
        <NeEmptyState
          v-else-if="!loading"
          :title="t('standalone.event_logs.reports.no_data')"
          :icon="['fas', 'shield-halved']"
        />
      </NeCard>
    </div>

    <!-- Top Blocked IPs (full width, visual bars) -->
    <NeCard
      :title="t('standalone.event_logs.reports.top_blocked_ips')"
      :loading="loading"
      :skeletonLines="6"
    >
      <div v-if="topBlockedIps.length > 0" class="space-y-3">
        <div
          v-for="(item, index) in topBlockedIps"
          :key="item.ip"
          class="flex items-center gap-3"
        >
          <span class="w-5 shrink-0 text-right text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ index + 1 }}
          </span>
          <div class="min-w-0 flex-1">
            <div class="mb-1 flex items-center justify-between">
              <span class="truncate text-sm font-medium text-gray-800 dark:text-gray-200">
                {{ item.ip }}
              </span>
              <span class="ml-2 shrink-0 text-xs font-semibold text-gray-500 dark:text-gray-400">
                {{ item.count.toLocaleString() }}
              </span>
            </div>
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
              <div
                class="h-full rounded-full bg-rose-500 transition-all dark:bg-rose-400"
                :style="{ width: barPct(item.count, maxBlockedCount) + '%' }"
              />
            </div>
          </div>
        </div>
      </div>
      <NeEmptyState
        v-else-if="!loading"
        :title="t('standalone.event_logs.dashboard.no_blocked_ips')"
        :icon="['fas', 'shield-halved']"
      />
    </NeCard>

    <!-- Event Activity Timeline (full width) -->
    <NeCard
      :title="t('standalone.event_logs.reports.detection_timeline')"
      :loading="loading"
      :skeletonLines="6"
    >
      <TimeLineChart
        v-if="timelineData.length > 0"
        :labels="timelineLabels"
        :datasets="timelineDatasets"
        height="250px"
        :show-legend="true"
        :options="{ scales: { x: { time: { unit: 'day', displayFormats: { day: 'MMM dd' } } } } }"
      />
      <NeEmptyState
        v-else-if="!loading"
        :title="t('standalone.event_logs.reports.no_data')"
        :icon="['fas', 'chart-line']"
      />
    </NeCard>
  </div>
</template>
