<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { REFRESH_INTERVALS } from '@/constants/nsBonding'
import { QUALITY_COLORS, QUALITY_BADGES } from '@/constants/nsBonding'
import type { LinkStatus, HealthCheckStatus, DaemonStatus } from '@/types/nsBonding'
import {
  NeInlineNotification,
  NeSkeleton,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeButton
} from '@nethesis/vue-components'
import { faSync } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const { getStatus } = useNsBonding()

const loading = ref(true)
const error = ref<{ title: string; description: string }>({ title: '', description: '' })
const statusData = ref<DaemonStatus | null>(null)
let refreshInterval: ReturnType<typeof setInterval> | null = null

interface LinkHealth {
  name: string
  rtt_ms: number
  jitter_ms: number
  loss_pct: number
  mos: number
  quality: string
  sla_met: boolean
  dynamic_weight: number
}

const linkHealthRows = computed<LinkHealth[]>(() => {
  if (!statusData.value) return []

  const links = statusData.value.links || {}
  const healthChecks = statusData.value.health_checks || {}

  const rows: LinkHealth[] = []

  for (const [linkName, linkData] of Object.entries(links) as [string, LinkStatus][]) {
    let rtt = 0
    let jitter = 0
    let loss = 0
    let mos = 0
    let quality = 'unknown'
    let slaMet = false

    // Try to find health check data for this link
    for (const [, hcData] of Object.entries(healthChecks) as [string, HealthCheckStatus][]) {
      const memberData = hcData?.members?.[linkName] || (hcData as any)?.[linkName]
      if (memberData) {
        rtt = memberData.rtt_ms ?? 0
        jitter = memberData.jitter_ms ?? 0
        loss = memberData.loss_pct ?? 0
        mos = memberData.mos_score ?? memberData.mos ?? 0
        quality = memberData.quality ?? 'unknown'
        slaMet = memberData.sla_met ?? false
        break
      }
    }

    // Also try data directly on the link object
    if (rtt === 0) rtt = linkData.health_rtt_ms || linkData.rtt_ms || 0
    if (jitter === 0) jitter = linkData.health_jitter_ms || linkData.jitter_ms || 0
    if (loss === 0) loss = linkData.health_loss_pct ?? linkData.loss_pct ?? 0
    if (quality === 'unknown' && linkData.quality) quality = linkData.quality
    if (!slaMet) slaMet = linkData.health_sla_met ?? linkData.available ?? false

    // Get dynamic weight from breakout_weights if available
    const weights = statusData.value?.breakout_weights || {}
    const dynWeight = weights[linkName] || 0

    rows.push({
      name: linkName,
      rtt_ms: Number(rtt) || 0,
      jitter_ms: Number(jitter) || 0,
      loss_pct: Number(loss) || 0,
      mos: Number(mos) || 0,
      quality: quality,
      sla_met: slaMet,
      dynamic_weight: dynWeight
    })
  }

  return rows
})

function getQualityColorClass(quality: string): string {
  const q = quality.toLowerCase()
  if (q === 'good' || q === 'tier1') {
    return QUALITY_COLORS.good
  } else if (q === 'degraded' || q === 'tier2') {
    return QUALITY_COLORS.degraded
  } else if (q === 'bad' || q === 'tier3') {
    return QUALITY_COLORS.bad
  }
  return QUALITY_COLORS.unknown
}

function getQualityBadgeClass(quality: string): string {
  const q = quality.toLowerCase()
  if (q === 'good' || q === 'tier1') {
    return QUALITY_BADGES.good
  } else if (q === 'degraded' || q === 'tier2') {
    return QUALITY_BADGES.degraded
  } else if (q === 'bad' || q === 'tier3') {
    return QUALITY_BADGES.bad
  }
  return QUALITY_BADGES.unknown
}

async function fetchStatus() {
  try {
    const response = await getStatus()
    if (response.error) {
      const errMsg = typeof response.error === 'string'
        ? response.error
        : (response.error as any)?.message || JSON.stringify(response.error)
      error.value = {
        title: t('Error fetching status'),
        description: errMsg
      }
    } else {
      error.value = { title: '', description: '' }
      statusData.value = (response.result ?? null) as DaemonStatus
    }
  } catch (err: any) {
    const serverError = err?.response?.data?.data?.error || err?.response?.data?.message || ''
    if (serverError === 'status_not_available') {
      error.value = {
        title: t('SD-WAN bonding not configured'),
        description: t('The bonding daemon is not running. Configure SD-WAN Fabric to enable health monitoring.')
      }
    } else {
      error.value = {
        title: t('Error fetching status'),
        description: serverError || err?.message || err?.toString() || 'Unknown error'
      }
    }
  } finally {
    loading.value = false
  }
}

async function handleRefresh() {
  loading.value = true
  await fetchStatus()
}

onMounted(() => {
  fetchStatus()
  refreshInterval = setInterval(fetchStatus, REFRESH_INTERVALS.health)
})

onUnmounted(() => {
  if (refreshInterval) {
    clearInterval(refreshInterval)
    refreshInterval = null
  }
})
</script>

<template>
  <div class="health-dashboard">
    <!-- Error notification -->
    <NeInlineNotification
      v-if="error.title"
      kind="error"
      :title="error.title"
      :description="error.description"
      class="mb-4"
    >
      <template #icon>
        <FontAwesomeIcon :icon="faSync" class="h-5 w-5" />
      </template>
    </NeInlineNotification>

    <!-- Loading state -->
    <div v-if="loading && !statusData" class="space-y-4">
      <NeSkeleton :lines="5" />
    </div>

    <!-- Data table -->
    <NeTable v-else>
      <NeTableHead>
        <NeTableHeadCell>{{ t('Member') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('RTT (ms)') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('Jitter (ms)') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('Loss (%)') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('MOS') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('Quality') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('SLA Met') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('Weight') }}</NeTableHeadCell>
        <NeTableHeadCell>
          <span class="sr-only">{{ t('Actions') }}</span>
        </NeTableHeadCell>
      </NeTableHead>
      <NeTableBody>
        <NeTableRow v-for="row in linkHealthRows" :key="row.name">
          <NeTableCell>{{ row.name }}</NeTableCell>
          <NeTableCell>{{ row.rtt_ms.toFixed(1) }}</NeTableCell>
          <NeTableCell>{{ row.jitter_ms.toFixed(1) }}</NeTableCell>
          <NeTableCell>{{ row.loss_pct.toFixed(2) }}%</NeTableCell>
          <NeTableCell>{{ row.mos.toFixed(1) }}</NeTableCell>
          <NeTableCell>
            <span :class="getQualityBadgeClass(row.quality)">
              {{ row.quality }}
            </span>
          </NeTableCell>
          <NeTableCell>
            <span v-if="row.sla_met" class="text-green-600 dark:text-green-400">✓</span>
            <span v-else class="text-red-600 dark:text-red-400">✗</span>
          </NeTableCell>
          <NeTableCell>
            <span v-if="row.dynamic_weight > 0" class="font-medium">{{ row.dynamic_weight }}</span>
            <span v-else class="text-gray-400">-</span>
          </NeTableCell>
          <NeTableCell>
            <NeButton
              kind="tertiary"
              size="sm"
              @click="handleRefresh"
              :title="t('Refresh')"
            >
              <FontAwesomeIcon :icon="faSync" class="h-4 w-4" />
            </NeButton>
          </NeTableCell>
        </NeTableRow>
        <NeTableRow v-if="linkHealthRows.length === 0 && !loading">
          <NeTableCell colspan="9">
            <div class="py-4 text-center text-gray-500 dark:text-gray-400">
              {{ t('No members configured') }}
            </div>
          </NeTableCell>
        </NeTableRow>
      </NeTableBody>
    </NeTable>
  </div>
</template>
