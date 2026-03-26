<!--
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeBadge,
  NeEmptyState,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { useQosify } from '@/composables/useQosify'
import type { QosifyClass, QosifyStatsResponse } from '@/types/qosify'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const { listClasses, getStats } = useQosify()

const loadingClasses = ref(false)
const loadingStats = ref(false)
const classes = ref<QosifyClass[]>([])
const stats = ref<QosifyStatsResponse | null>(null)
const autoRefresh = ref(true)
const classError = ref({ title: '', description: '', details: '' })
const statsError = ref({ title: '', description: '', details: '' })
let refreshTimer: ReturnType<typeof setInterval> | null = null

const classOrder = ['voice', 'video', 'besteffort', 'bulk']

const classConfig: Record<string, {
  icon: string[]
  colorBg: string
  colorIcon: string
  colorBar: string
  colorBorder: string
  colorAccent: string
  badgeKind: string
  label: string
}> = {
  voice: {
    icon: ['fas', 'phone'],
    colorBg: 'bg-emerald-50 dark:bg-emerald-900/20',
    colorIcon: 'text-emerald-600 dark:text-emerald-400',
    colorBar: 'bg-emerald-500',
    colorBorder: 'border-emerald-200 dark:border-emerald-800',
    colorAccent: 'text-emerald-600 dark:text-emerald-400',
    badgeKind: 'success',
    label: 'Voice'
  },
  video: {
    icon: ['fas', 'video'],
    colorBg: 'bg-amber-50 dark:bg-amber-900/20',
    colorIcon: 'text-amber-600 dark:text-amber-400',
    colorBar: 'bg-amber-500',
    colorBorder: 'border-amber-200 dark:border-amber-800',
    colorAccent: 'text-amber-600 dark:text-amber-400',
    badgeKind: 'warning',
    label: 'Video'
  },
  besteffort: {
    icon: ['fas', 'globe'],
    colorBg: 'bg-sky-50 dark:bg-sky-900/20',
    colorIcon: 'text-sky-600 dark:text-sky-400',
    colorBar: 'bg-sky-500',
    colorBorder: 'border-sky-200 dark:border-sky-800',
    colorAccent: 'text-sky-600 dark:text-sky-400',
    badgeKind: 'primary',
    label: 'Best Effort'
  },
  bulk: {
    icon: ['fas', 'box'],
    colorBg: 'bg-slate-50 dark:bg-slate-800/40',
    colorIcon: 'text-slate-500 dark:text-slate-400',
    colorBar: 'bg-slate-400',
    colorBorder: 'border-slate-200 dark:border-slate-700',
    colorAccent: 'text-slate-500 dark:text-slate-400',
    badgeKind: 'secondary',
    label: 'Bulk'
  }
}

const classAllocation: Record<string, number> = {
  voice: 25,
  video: 50,
  besteffort: 100,
  bulk: 6
}

function getConfig(name: string) {
  return (classConfig[name.toLowerCase()] ?? classConfig.besteffort)!
}

const sortedClasses = computed(() => {
  return [...classes.value].sort((a, b) => {
    const ai = classOrder.indexOf(a.name.toLowerCase())
    const bi = classOrder.indexOf(b.name.toLowerCase())
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
  })
})

const sortedStats = computed(() => {
  if (!stats.value?.stats) return []
  const entries = Object.entries(stats.value.stats)
  return entries.sort((a, b) => {
    const ai = classOrder.indexOf(a[0].toLowerCase())
    const bi = classOrder.indexOf(b[0].toLowerCase())
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
  })
})

const totalPackets = computed(() => {
  if (!stats.value?.stats) return 0
  return Object.values(stats.value.stats).reduce((sum, s) => sum + s.packets, 0)
})

function getPercent(packets: number): number {
  if (totalPackets.value === 0) return 0
  return Math.round((packets / totalPackets.value) * 100)
}

const activeInterfaces = computed(() => {
  if (!stats.value?.interfaces) return []
  return Object.entries(stats.value.interfaces).filter(([, v]) => v.active)
})

async function fetchClasses() {
  classError.value = { title: '', description: '', details: '' }
  try {
    loadingClasses.value = true
    const data = await listClasses()
    classes.value = data.classes
  } catch (err: any) {
    classError.value.title = t('standalone.qosify.error_load_classes')
    classError.value.description = t(getAxiosErrorMessage(err))
    classError.value.details = err.toString()
  } finally {
    loadingClasses.value = false
  }
}

async function fetchStats() {
  statsError.value = { title: '', description: '', details: '' }
  try {
    if (!stats.value) loadingStats.value = true
    stats.value = await getStats()
  } catch (err: any) {
    statsError.value.title = t('standalone.qosify.error_load_stats')
    statsError.value.description = t(getAxiosErrorMessage(err))
    statsError.value.details = err.toString()
  } finally {
    loadingStats.value = false
  }
}

function toggleAutoRefresh() {
  autoRefresh.value = !autoRefresh.value
  if (autoRefresh.value) {
    startRefresh()
  } else {
    stopRefresh()
  }
}

function startRefresh() {
  stopRefresh()
  refreshTimer = setInterval(fetchStats, 5000)
}

function stopRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
}

onMounted(() => {
  fetchClasses()
  fetchStats()
  if (autoRefresh.value) startRefresh()
})

onUnmounted(() => stopRefresh())
</script>

<template>
  <div class="flex flex-col gap-y-6">
    <!-- ═══ Section 1: Priority Classes (previous ClassesTab design) ═══ -->
    <NeInlineNotification
      v-if="classError.description"
      :title="classError.title"
      :description="classError.description"
      class="mb-4"
      kind="error"
    >
      <template v-if="classError.details" #details>{{ classError.details }}</template>
    </NeInlineNotification>

    <NeSkeleton v-if="loadingClasses" :lines="8" />

    <template v-else>
      <NeEmptyState
        v-if="classes.length === 0"
        :title="t('standalone.qosify.no_classes')"
        :description="t('standalone.qosify.no_classes_description')"
        :icon="['fas', 'layer-group']"
      />

      <template v-else>
        <!-- Adaptive QoS allocation overview bar -->
        <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center justify-between">
            <span class="text-sm font-semibold text-gray-900 dark:text-gray-50">
              Adaptive QoS Bandwidth Allocation
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('standalone.qosify.adaptive_qos_fairness') }}
            </span>
          </div>
          <div class="flex h-8 w-full overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800">
            <div
              v-for="cls in sortedClasses"
              :key="'bar-' + cls.name"
              class="flex items-center justify-center text-[10px] font-semibold text-white transition-all duration-500"
              :class="getConfig(cls.name).colorBar"
              :style="{ width: (classAllocation[cls.name.toLowerCase()] ?? 10) / 1.8125 + '%' }"
            >
              <span v-if="(classAllocation[cls.name.toLowerCase()] ?? 0) >= 20">
                {{ getConfig(cls.name).label }}
              </span>
            </div>
          </div>
          <div class="mt-2 flex items-center gap-4">
            <div
              v-for="cls in sortedClasses"
              :key="'legend-' + cls.name"
              class="flex items-center gap-1.5"
            >
              <span class="inline-block h-2.5 w-2.5 rounded-sm" :class="getConfig(cls.name).colorBar" />
              <span class="text-xs text-gray-600 dark:text-gray-400">
                {{ getConfig(cls.name).label }}
                <span class="font-semibold">{{ classAllocation[cls.name.toLowerCase()] ?? '?' }}%</span>
              </span>
            </div>
          </div>
        </div>

        <!-- Per-class detail cards -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div
            v-for="cls in sortedClasses"
            :key="cls.name"
            class="group relative rounded-lg border bg-white p-5 transition-shadow hover:shadow-md dark:bg-gray-900"
            :class="getConfig(cls.name).colorBorder"
          >
            <!-- Header -->
            <div class="mb-4 flex items-start justify-between">
              <div class="flex items-center gap-3">
                <div
                  class="flex h-10 w-10 items-center justify-center rounded-lg"
                  :class="getConfig(cls.name).colorBg"
                >
                  <FontAwesomeIcon
                    :icon="getConfig(cls.name).icon"
                    class="h-5 w-5"
                    :class="getConfig(cls.name).colorIcon"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <span class="text-sm font-semibold text-gray-900 dark:text-gray-50">
                    {{ t(`standalone.qosify.class_${cls.name.toLowerCase()}`) }}
                  </span>
                  <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    {{ t(`standalone.qosify.class_${cls.name.toLowerCase()}_desc`) }}
                  </p>
                </div>
              </div>
              <span
                class="text-lg font-bold"
                :class="getConfig(cls.name).colorAccent"
              >
                {{ classAllocation[cls.name.toLowerCase()] ?? '?' }}%
              </span>
            </div>

            <!-- Allocation bar -->
            <div class="mb-4">
              <div class="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div
                  class="h-2 rounded-full transition-all duration-500"
                  :class="getConfig(cls.name).colorBar"
                  :style="{ width: classAllocation[cls.name.toLowerCase()] + '%' }"
                />
              </div>
            </div>

            <!-- DSCP detail grid -->
            <div class="grid grid-cols-2 gap-x-4 gap-y-2">
              <div class="flex items-center justify-between rounded bg-gray-50 px-3 py-1.5 dark:bg-gray-800/50">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.qosify.ingress_dscp') }}</span>
                <span class="font-mono text-xs font-semibold text-gray-900 dark:text-gray-50">{{ cls.ingress }}</span>
              </div>
              <div class="flex items-center justify-between rounded bg-gray-50 px-3 py-1.5 dark:bg-gray-800/50">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.qosify.egress_dscp') }}</span>
                <span class="font-mono text-xs font-semibold text-gray-900 dark:text-gray-50">{{ cls.egress }}</span>
              </div>
              <div v-if="cls.bulk_trigger_pps" class="flex items-center justify-between rounded bg-gray-50 px-3 py-1.5 dark:bg-gray-800/50">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.qosify.bulk_trigger') }}</span>
                <span class="font-mono text-xs font-semibold text-gray-900 dark:text-gray-50">{{ cls.bulk_trigger_pps }} pps</span>
              </div>
              <div v-if="cls.bulk_trigger_timeout" class="flex items-center justify-between rounded bg-gray-50 px-3 py-1.5 dark:bg-gray-800/50">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.qosify.bulk_timeout') }}</span>
                <span class="font-mono text-xs font-semibold text-gray-900 dark:text-gray-50">{{ cls.bulk_trigger_timeout }}s</span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>

    <!-- ═══ Section 2: Live Statistics ═══ -->
    <div class="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
      <div class="mb-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-50">
            {{ t('standalone.qosify.packet_distribution') }}
          </h3>
          <NeBadge
            v-if="autoRefresh"
            text="LIVE"
            kind="success"
          />
          <NeBadge
            v-else
            text="PAUSED"
            kind="secondary"
          />
        </div>
        <div class="flex items-center gap-2">
          <NeButton size="sm" kind="tertiary" @click="toggleAutoRefresh">
            <template #prefix>
              <FontAwesomeIcon
                :icon="['fas', autoRefresh ? 'pause' : 'play']"
                class="h-3.5 w-3.5"
                aria-hidden="true"
              />
            </template>
            {{ autoRefresh ? t('standalone.qosify.pause_refresh') : t('standalone.qosify.resume_refresh') }}
          </NeButton>
          <NeButton size="sm" kind="tertiary" @click="fetchStats">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'rotate']" class="h-3.5 w-3.5" aria-hidden="true" />
            </template>
            {{ t('standalone.qosify.refresh') }}
          </NeButton>
        </div>
      </div>

      <NeInlineNotification
        v-if="statsError.description"
        :title="statsError.title"
        :description="statsError.description"
        class="mb-4"
        kind="error"
      >
        <template v-if="statsError.details" #details>{{ statsError.details }}</template>
      </NeInlineNotification>

      <NeSkeleton v-if="loadingStats" :lines="6" />

      <template v-else-if="stats">
        <NeEmptyState
          v-if="sortedStats.length === 0"
          :title="t('standalone.qosify.no_stats')"
          :description="t('standalone.qosify.no_stats_description')"
          :icon="['fas', 'chart-bar']"
        />

        <template v-else>
          <!-- Distribution bar -->
          <div v-if="totalPackets > 0" class="mb-6">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('standalone.qosify.packet_stats') }}
              </span>
              <span class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('standalone.qosify.total_packets') }}: {{ totalPackets.toLocaleString() }}
              </span>
            </div>
            <div class="flex h-6 w-full overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800">
              <div
                v-for="[name, classStats] in sortedStats"
                :key="'dist-' + name"
                class="flex items-center justify-center text-[10px] font-bold text-white transition-all duration-700"
                :class="getConfig(name).colorBar"
                :style="{ width: Math.max(getPercent(classStats.packets), 1) + '%' }"
              >
                <span v-if="getPercent(classStats.packets) >= 8">{{ getPercent(classStats.packets) }}%</span>
              </div>
            </div>
          </div>

          <!-- Per-class stat cards -->
          <div class="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              v-for="[name, classStats] in sortedStats"
              :key="name"
              class="rounded-lg border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md dark:border-gray-700 dark:bg-gray-900"
            >
              <div class="mb-3 flex items-center gap-3">
                <div
                  class="flex h-9 w-9 items-center justify-center rounded-lg"
                  :class="getConfig(name).colorBg"
                >
                  <FontAwesomeIcon
                    :icon="getConfig(name).icon"
                    class="h-4 w-4"
                    :class="getConfig(name).colorIcon"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <span class="text-xs font-semibold text-gray-900 dark:text-gray-50">
                    {{ getConfig(name).label }}
                  </span>
                  <div class="text-[10px] text-gray-400 dark:text-gray-500">
                    {{ getPercent(classStats.packets) }}% of traffic
                  </div>
                </div>
              </div>
              <div class="mb-2">
                <span class="text-2xl font-bold text-gray-900 dark:text-gray-50">
                  {{ classStats.packets.toLocaleString() }}
                </span>
                <span class="ml-1 text-xs text-gray-500 dark:text-gray-400">
                  {{ t('standalone.qosify.packets') }}
                </span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div
                  class="h-1.5 rounded-full transition-all duration-700"
                  :class="getConfig(name).colorBar"
                  :style="{ width: Math.max(getPercent(classStats.packets), 2) + '%' }"
                />
              </div>
            </div>
          </div>

          <!-- Active interfaces table -->
          <div v-if="activeInterfaces.length > 0">
            <h4 class="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-50">
              {{ t('standalone.qosify.active_interfaces') }}
            </h4>
            <NeTable cardBreakpoint="md" :ariaLabel="t('standalone.qosify.active_interfaces')">
              <NeTableHead>
                <NeTableHeadCell>{{ t('standalone.qosify.interface') }}</NeTableHeadCell>
                <NeTableHeadCell>{{ t('standalone.qosify.ingress_dscp') }}</NeTableHeadCell>
                <NeTableHeadCell>{{ t('standalone.qosify.egress_dscp') }}</NeTableHeadCell>
              </NeTableHead>
              <NeTableBody>
                <NeTableRow v-for="[ifname, ifStatus] in activeInterfaces" :key="ifname">
                  <NeTableCell :data-label="t('standalone.qosify.interface')">
                    <span class="font-mono text-sm text-gray-900 dark:text-gray-50">{{ ifname }}</span>
                  </NeTableCell>
                  <NeTableCell :data-label="t('standalone.qosify.ingress_dscp')">
                    <NeBadge
                      :text="ifStatus.ingress ? t('common.enabled') : t('common.disabled')"
                      :kind="ifStatus.ingress ? 'success' : 'secondary'"
                    />
                  </NeTableCell>
                  <NeTableCell :data-label="t('standalone.qosify.egress_dscp')">
                    <NeBadge
                      :text="ifStatus.egress ? t('common.enabled') : t('common.disabled')"
                      :kind="ifStatus.egress ? 'success' : 'secondary'"
                    />
                  </NeTableCell>
                </NeTableRow>
              </NeTableBody>
            </NeTable>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>
