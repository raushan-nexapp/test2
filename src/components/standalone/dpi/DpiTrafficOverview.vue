<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ubusCall } from '@/lib/standalone/ubus'
import {
  NeBadge,
  NeButton,
  NeSkeleton,
  NeInlineNotification,
  NeEmptyState,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { onMounted, ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const loading = ref(true)
const error = ref('')
const activeFlowsLoading = ref(false)

const trafficData = ref({
  total_traffic: 0,
  hourly_traffic: [] as { id: string; traffic: number }[],
  clients: [] as { id: string; label: string; traffic: number }[],
  applications: [] as { id: string; label: string; traffic: number }[],
  protocols: [] as { id: string; label: string; traffic: number }[],
  remote_hosts: [] as { id: string; traffic: number }[]
})

const activeFlows = ref<
  {
    interface: string
    protocol: string
    application: string
    src_ip: string
    src_port: number
    dst_ip: string
    dst_port: number
    bytes: number
    packets: number
    category: string
  }[]
>([])

const totalFlows = ref(0)

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

const totalTrafficFormatted = computed(() => formatBytes(trafficData.value.total_traffic))

// App category grouping
const appsByCategory = computed(() => {
  const categories: Record<string, { apps: string[]; traffic: number }> = {}
  for (const flow of activeFlows.value) {
    const cat = flow.category || 'Uncategorized'
    if (!categories[cat]) {
      categories[cat] = { apps: [], traffic: 0 }
    }
    if (!categories[cat].apps.includes(flow.application) && flow.application) {
      categories[cat].apps.push(flow.application)
    }
    categories[cat].traffic += flow.bytes
  }
  return Object.entries(categories)
    .map(([name, data]) => ({ name, ...data }))
    .sort((a, b) => b.traffic - a.traffic)
})

async function fetchTrafficData() {
  error.value = ''
  loading.value = true
  try {
    const res = await ubusCall('ns.dpireport', 'summary-v2', { limit: 20 })
    trafficData.value = res.data
  } catch (err: any) {
    error.value = t(getAxiosErrorMessage(err))
  } finally {
    loading.value = false
  }
}

async function fetchActiveFlows() {
  activeFlowsLoading.value = true
  try {
    const res = await ubusCall('ns.netifyd', 'get-flows')
    activeFlows.value = res.data.flows || []
    totalFlows.value = res.data.total || 0
  } catch {
    // optional, don't block UI
  } finally {
    activeFlowsLoading.value = false
  }
}

onMounted(() => {
  fetchTrafficData()
  fetchActiveFlows()
})
</script>

<template>
  <NeSkeleton v-if="loading" :lines="10" size="lg" />
  <div v-else class="flex flex-col gap-y-6">
    <NeInlineNotification v-if="error" kind="error" :title="error" class="my-2" />

    <NeEmptyState
      v-if="trafficData.total_traffic === 0 && activeFlows.length === 0"
      :title="t('standalone.dpi.no_traffic_data')"
      :icon="['fas', 'chart-bar']"
    />

    <template v-else>
      <!-- Summary badges -->
      <div class="flex flex-wrap items-center gap-4">
        <NeBadge
          :text="`${t('standalone.dpi.total_traffic')}: ${totalTrafficFormatted}`"
          kind="primary"
        />
        <NeBadge
          :text="`${t('standalone.dpi.top_apps')}: ${trafficData.applications?.length || 0}`"
          kind="success"
        />
        <NeBadge
          :text="`${t('standalone.dpi.active_flows')}: ${totalFlows}`"
          kind="secondary"
        />
        <NeButton kind="secondary" size="sm" :loading="activeFlowsLoading" @click="fetchActiveFlows">
          {{ t('common.refresh') }}
        </NeButton>
      </div>

      <!-- Top Applications by Bandwidth (#8) -->
      <div v-if="trafficData.applications?.length">
        <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
          {{ t('standalone.dpi.top_applications') }}
        </h4>
        <div class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead>
              <tr class="border-b border-gray-200 dark:border-gray-700">
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">#</th>
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.application') }}
                </th>
                <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.traffic') }}
                </th>
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.bar') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(app, index) in trafficData.applications.slice(0, 15)"
                :key="app.id"
                class="border-b border-gray-100 dark:border-gray-800"
              >
                <td class="px-3 py-2 text-gray-500">{{ index + 1 }}</td>
                <td class="px-3 py-2 font-medium text-gray-900 dark:text-gray-100">
                  {{ app.label }}
                </td>
                <td class="px-3 py-2 text-right text-gray-600 dark:text-gray-400">
                  {{ formatBytes(app.traffic) }}
                </td>
                <td class="px-3 py-2">
                  <div class="h-2 w-full max-w-[200px] rounded-full bg-gray-200 dark:bg-gray-700">
                    <div
                      class="h-2 rounded-full bg-primary-500"
                      :style="{
                        width:
                          Math.max(
                            2,
                            (app.traffic / (trafficData.applications[0]?.traffic || 1)) * 100
                          ) + '%'
                      }"
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Protocol Distribution (#9) -->
      <div v-if="trafficData.protocols?.length">
        <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
          {{ t('standalone.dpi.protocol_distribution') }}
        </h4>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          <div
            v-for="proto in trafficData.protocols.slice(0, 12)"
            :key="proto.id"
            class="rounded-lg border border-gray-200 p-3 dark:border-gray-700"
          >
            <div class="text-xs font-medium text-gray-500 dark:text-gray-400">
              {{ proto.label }}
            </div>
            <div class="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100">
              {{ formatBytes(proto.traffic) }}
            </div>
          </div>
        </div>
      </div>

      <!-- Active Flows (#10) -->
      <div>
        <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
          {{ t('standalone.dpi.active_flows') }} ({{ totalFlows }})
        </h4>
        <NeSkeleton v-if="activeFlowsLoading" :lines="5" size="sm" />
        <NeEmptyState
          v-else-if="activeFlows.length === 0"
          :title="t('standalone.dpi.no_active_flows')"
          :icon="['fas', 'network-wired']"
        />
        <div v-else class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead>
              <tr class="border-b border-gray-200 dark:border-gray-700">
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.source') }}
                </th>
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.destination') }}
                </th>
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.application') }}
                </th>
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.protocol_label') }}
                </th>
                <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.traffic') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(flow, index) in activeFlows.slice(0, 50)"
                :key="index"
                class="border-b border-gray-100 dark:border-gray-800"
              >
                <td class="px-3 py-2 font-mono text-xs text-gray-600 dark:text-gray-400">
                  {{ flow.src_ip }}:{{ flow.src_port }}
                </td>
                <td class="px-3 py-2 font-mono text-xs text-gray-600 dark:text-gray-400">
                  {{ flow.dst_ip }}:{{ flow.dst_port }}
                </td>
                <td class="px-3 py-2 text-gray-900 dark:text-gray-100">
                  {{ flow.application || '-' }}
                </td>
                <td class="px-3 py-2 text-gray-600 dark:text-gray-400">
                  {{ flow.protocol || '-' }}
                </td>
                <td class="px-3 py-2 text-right text-gray-600 dark:text-gray-400">
                  {{ formatBytes(flow.bytes) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- App Categories (#11) -->
      <div v-if="appsByCategory.length > 0">
        <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
          {{ t('standalone.dpi.app_categories') }}
        </h4>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="cat in appsByCategory"
            :key="cat.name"
            class="rounded-lg border border-gray-200 p-4 dark:border-gray-700"
          >
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold text-gray-900 dark:text-gray-100">
                {{ cat.name }}
              </span>
              <NeBadge :text="formatBytes(cat.traffic)" kind="secondary" size="sm" />
            </div>
            <div class="mt-2 flex flex-wrap gap-1">
              <NeBadge
                v-for="app in cat.apps.slice(0, 5)"
                :key="app"
                :text="app"
                kind="primary"
                size="sm"
              />
              <NeBadge
                v-if="cat.apps.length > 5"
                :text="`+${cat.apps.length - 5}`"
                kind="secondary"
                size="sm"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Top Clients -->
      <div v-if="trafficData.clients?.length">
        <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
          {{ t('standalone.dpi.top_clients') }}
        </h4>
        <div class="overflow-x-auto">
          <table class="min-w-full text-sm">
            <thead>
              <tr class="border-b border-gray-200 dark:border-gray-700">
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">#</th>
                <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.client') }}
                </th>
                <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">
                  {{ t('standalone.dpi.traffic') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(client, index) in trafficData.clients.slice(0, 10)"
                :key="client.id"
                class="border-b border-gray-100 dark:border-gray-800"
              >
                <td class="px-3 py-2 text-gray-500">{{ index + 1 }}</td>
                <td class="px-3 py-2">
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{
                    client.label
                  }}</span>
                  <span
                    v-if="client.label !== client.id"
                    class="ml-2 text-xs text-gray-400"
                    >({{ client.id }})</span
                  >
                </td>
                <td class="px-3 py-2 text-right text-gray-600 dark:text-gray-400">
                  {{ formatBytes(client.traffic) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
