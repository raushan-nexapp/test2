<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import {
  NeInlineNotification,
  NeSkeleton,
  NeButton
} from '@nethesis/vue-components'

const { t } = useI18n()
const { getTierMatrix } = useNsBonding()

const loading = ref(true)
const error = ref({ title: '', description: '' })
const matrixData = ref<any>(null)
let refreshInterval: ReturnType<typeof setInterval> | null = null

interface CellData {
  tier: number
  latency_ms: number
  jitter_ms: number
  loss_pct: number
  status: string
}

const members = computed<string[]>(() => {
  if (!matrixData.value) return []
  return matrixData.value.members || []
})

const monitors = computed<string[]>(() => {
  if (!matrixData.value) return []
  return matrixData.value.monitors || []
})

const matrix = computed<Record<string, Record<string, CellData>>>(() => {
  if (!matrixData.value) return {}
  return matrixData.value.matrix || {}
})

function getCellData(member: string, monitor: string): CellData {
  const row = matrix.value[member]
  if (!row) return { tier: 0, latency_ms: 0, jitter_ms: 0, loss_pct: 0, status: 'unknown' }
  const cell = row[monitor]
  if (!cell) return { tier: 0, latency_ms: 0, jitter_ms: 0, loss_pct: 0, status: 'unknown' }
  return cell
}

function tierCellClass(tier: number): string {
  if (tier >= 1 && tier <= 2) {
    return 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300'
  } else if (tier >= 3 && tier <= 4) {
    return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300'
  } else if (tier >= 5 && tier <= 6) {
    return 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300'
  } else if (tier >= 7) {
    return 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300'
  }
  return 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'
}

function tierLabel(tier: number): string {
  if (tier === 0) return 'N/A'
  return `Tier ${tier}`
}

function tooltipText(cell: CellData): string {
  return `Latency: ${cell.latency_ms.toFixed(1)}ms | Jitter: ${cell.jitter_ms.toFixed(1)}ms | Loss: ${cell.loss_pct.toFixed(2)}% | Status: ${cell.status}`
}

async function fetchMatrix() {
  try {
    const response = await getTierMatrix()
    if (response.error) {
      error.value = {
        title: t('Error fetching tier matrix'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      error.value = { title: '', description: '' }
      matrixData.value = response.result ?? {}
    }
  } catch (err: any) {
    error.value = {
      title: t('Error fetching tier matrix'),
      description: err.toString()
    }
  } finally {
    loading.value = false
  }
}

async function handleRefresh() {
  await fetchMatrix()
}

onMounted(() => {
  fetchMatrix()
  refreshInterval = setInterval(fetchMatrix, 5000)
})

onUnmounted(() => {
  if (refreshInterval) {
    clearInterval(refreshInterval)
    refreshInterval = null
  }
})
</script>

<template>
  <div class="flex flex-col gap-y-6">
    <NeInlineNotification
      v-if="error.title"
      kind="error"
      :title="error.title"
      :description="error.description"
    />

    <div class="flex items-center justify-between">
      <p class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('Visual quality matrix showing current tier assignment for each member/monitor combination. Auto-refreshes every 5 seconds.') }}
      </p>
      <NeButton kind="tertiary" size="sm" @click="handleRefresh">
        <template #prefix>
          <font-awesome-icon :icon="['fas', 'arrows-rotate']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('Refresh') }}
      </NeButton>
    </div>

    <NeSkeleton v-if="loading" :lines="8" size="lg" />

    <template v-else>
      <div
        v-if="members.length === 0 || monitors.length === 0"
        class="py-8 text-center"
      >
        <font-awesome-icon
          :icon="['fas', 'table-cells']"
          class="mb-3 h-12 w-12 text-gray-300 dark:text-gray-600"
          aria-hidden="true"
        />
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ t('No tier matrix data available. Ensure path monitors and members are configured.') }}
        </p>
      </div>

      <div v-else class="overflow-x-auto">
        <!-- Legend -->
        <div class="mb-4 flex flex-wrap items-center gap-4 text-sm">
          <span class="font-medium text-gray-700 dark:text-gray-300">{{ t('Legend:') }}</span>
          <span class="flex items-center gap-1">
            <span class="inline-block h-4 w-4 rounded bg-green-100 dark:bg-green-900/50"></span>
            {{ t('Tier 1-2 (Good)') }}
          </span>
          <span class="flex items-center gap-1">
            <span class="inline-block h-4 w-4 rounded bg-yellow-100 dark:bg-yellow-900/50"></span>
            {{ t('Tier 3-4 (Acceptable)') }}
          </span>
          <span class="flex items-center gap-1">
            <span class="inline-block h-4 w-4 rounded bg-orange-100 dark:bg-orange-900/50"></span>
            {{ t('Tier 5-6 (Degraded)') }}
          </span>
          <span class="flex items-center gap-1">
            <span class="inline-block h-4 w-4 rounded bg-red-100 dark:bg-red-900/50"></span>
            {{ t('Tier 7+ (Critical)') }}
          </span>
          <span class="flex items-center gap-1">
            <span class="inline-block h-4 w-4 rounded bg-gray-100 dark:bg-gray-800"></span>
            {{ t('N/A') }}
          </span>
        </div>

        <!-- Matrix table -->
        <table
          class="w-full border-collapse rounded-lg border border-gray-200 text-sm dark:border-gray-700"
        >
          <thead>
            <tr>
              <th
                class="border border-gray-200 bg-gray-50 px-4 py-3 text-left font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
              >
                <div class="flex items-center gap-2">
                  <font-awesome-icon
                    :icon="['fas', 'network-wired']"
                    class="h-4 w-4 text-gray-400"
                    aria-hidden="true"
                  />
                  {{ t('Member / Monitor') }}
                </div>
              </th>
              <th
                v-for="monitor in monitors"
                :key="monitor"
                class="border border-gray-200 bg-gray-50 px-4 py-3 text-center font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
              >
                <div class="flex items-center justify-center gap-1">
                  <font-awesome-icon
                    :icon="['fas', 'stethoscope']"
                    class="h-3 w-3 text-gray-400"
                    aria-hidden="true"
                  />
                  {{ monitor }}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="member in members" :key="member">
              <td
                class="border border-gray-200 px-4 py-3 font-medium text-gray-900 dark:border-gray-700 dark:text-gray-100"
              >
                {{ member }}
              </td>
              <td
                v-for="monitor in monitors"
                :key="monitor"
                :class="[
                  'border border-gray-200 px-4 py-3 text-center dark:border-gray-700',
                  tierCellClass(getCellData(member, monitor).tier)
                ]"
                :title="tooltipText(getCellData(member, monitor))"
              >
                <div class="flex flex-col items-center gap-0.5">
                  <span class="text-sm font-bold">
                    {{ tierLabel(getCellData(member, monitor).tier) }}
                  </span>
                  <span class="text-xs opacity-75">
                    {{ getCellData(member, monitor).latency_ms.toFixed(0) }}ms /
                    {{ getCellData(member, monitor).jitter_ms.toFixed(0) }}ms /
                    {{ getCellData(member, monitor).loss_pct.toFixed(1) }}%
                  </span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- Summary info -->
        <div class="mt-4 text-xs text-gray-400 dark:text-gray-500">
          {{ t('Hover over cells for detailed metrics. Values shown as: Latency / Jitter / Loss.') }}
        </div>
      </div>
    </template>
  </div>
</template>
