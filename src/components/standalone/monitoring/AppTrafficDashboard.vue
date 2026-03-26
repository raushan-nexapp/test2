<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  App Traffic Dashboard — Bond-specific SD-WAN application traffic monitoring.
  Data source: ns.bonding get-status → app_traffic (Go daemon TX path counters).
-->

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import {
  NeBadge,
  NeSkeleton,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeEmptyState
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const { getStatus } = useNsBonding()

// ---- State ----

const loading = ref(true)
const bondState = ref('unknown')
const dpiAvailable = ref(false)
const dpiAppCount = ref(0)
const totalBytes = ref(0)
const totalPackets = ref(0)
const appCount = ref(0)
const topApps = ref<any[]>([])
const byCategory = ref<Record<string, number>>({})
const byClass = ref<Record<string, number>>({})
const byProtocol = ref<any[]>([])
const topClients = ref<any[]>([])
const topDests = ref<any[]>([])
const steeringPolicies = ref<Record<string, any>>({})

// ---- Formatting ----

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const k = 1024
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1)
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${units[i]}`
}

function formatNumber(n: number): string {
  if (!n) return '0'
  return n.toLocaleString()
}

function cleanAppName(tag: string): string {
  return tag.replace('netify.custom.', '').replace('netify.', '').replace(/-/g, ' ')
}

function pctOfTotal(bytes: number): string {
  if (totalBytes.value <= 0 || bytes <= 0) return '0%'
  return ((bytes / totalBytes.value) * 100).toFixed(1) + '%'
}

// Traffic class colors
function classColor(cls: string): 'success' | 'primary' | 'secondary' | 'warning' {
  switch (cls) {
    case 'voice': return 'success'
    case 'video': return 'primary'
    case 'bulk': return 'warning'
    default: return 'secondary'
  }
}

function protoBadge(proto: string): 'primary' | 'warning' | 'success' | 'secondary' {
  const p = proto.toLowerCase()
  if (p === 'tcp') return 'primary'
  if (p === 'udp') return 'success'
  if (p.includes('icmp')) return 'warning'
  return 'secondary'
}

// ---- Computed ----

const categoryEntries = computed(() => {
  return Object.entries(byCategory.value)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
})

const classEntries = computed(() => {
  return Object.entries(byClass.value)
    .sort((a, b) => b[1] - a[1])
})

const hasData = computed(() => totalBytes.value > 0 || topApps.value.length > 0)

// ---- Data fetching ----

async function fetchData() {
  try {
    const statusRes = await getStatus()
    const data = (statusRes?.result ?? statusRes) as any
    if (!data || data.error) return

    // Derive bond state from tunnel_details or tunnels_state (no top-level 'state' field)
    const td0 = data.tunnel_details?.[0]
    const ts0 = data.tunnels_state?.[0]
    const rawState = td0?.state ?? (ts0?.connected ? 'connected' : 'unknown')
    bondState.value = rawState === 'connected' ? 'active' : rawState
    dpiAvailable.value = data.dpi?.available ?? false
    dpiAppCount.value = data.dpi?.app_count ?? 0

    const at = data.app_traffic
    if (at) {
      totalBytes.value = at.total_bytes ?? 0
      totalPackets.value = at.total_packets ?? 0
      appCount.value = at.app_count ?? 0
      topApps.value = at.top_apps ?? []
      byCategory.value = at.by_category ?? {}
      byClass.value = at.by_class ?? {}
      byProtocol.value = at.by_protocol ?? []
      topClients.value = at.top_clients ?? []
      topDests.value = at.top_destinations ?? []
    }

    // Bond is active but no DPI-classified traffic yet
    if (bondState.value === 'active' && totalBytes.value === 0 && appCount.value === 0) {
      bondState.value = 'active_no_dpi'
    }

    steeringPolicies.value = data.steering_policies ?? {}
  } catch {
    // Silent — dashboard is informational
  } finally {
    loading.value = false
  }
}

let pollTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  fetchData()
  pollTimer = setInterval(fetchData, 5000)
})

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          SD-WAN Application Traffic
        </h3>
        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Application traffic flowing through the bonding tunnel. Counters since session start.
        </p>
      </div>
      <NeBadge v-if="!loading && hasData" size="sm" kind="success" text="LIVE" />
      <NeBadge v-else-if="!loading && bondState === 'active_no_dpi'" size="sm" kind="secondary" text="AWAITING DPI" />
      <NeBadge v-else-if="!loading && bondState === 'active'" size="sm" kind="secondary" text="NO TRAFFIC" />
      <NeBadge v-else-if="!loading" size="sm" kind="warning" :text="bondState.toUpperCase()" />
    </div>

    <!-- Stats Bar -->
    <div v-if="!loading" class="flex flex-wrap items-center gap-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-2.5 dark:border-gray-700 dark:bg-gray-800/50">
      <div class="flex items-center gap-1.5">
        <span class="text-xs text-gray-500 dark:text-gray-400">Bond:</span>
        <NeBadge size="xs" :kind="bondState === 'active' ? 'success' : 'warning'" :text="bondState" />
      </div>
      <div class="flex items-center gap-1.5">
        <span class="text-xs text-gray-500 dark:text-gray-400">DPI Engine:</span>
        <NeBadge size="xs" :kind="dpiAvailable ? 'success' : 'secondary'" :text="dpiAvailable ? 'Available' : 'Unavailable'" />
      </div>
      <div class="flex items-center gap-1.5">
        <span class="text-xs text-gray-500 dark:text-gray-400">Signatures:</span>
        <span class="text-xs font-semibold text-gray-900 dark:text-gray-100">{{ formatNumber(dpiAppCount) }}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <span class="text-xs text-gray-500 dark:text-gray-400">Bond Traffic:</span>
        <span class="text-xs font-semibold text-gray-900 dark:text-gray-100">{{ formatBytes(totalBytes) }}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <span class="text-xs text-gray-500 dark:text-gray-400">Packets:</span>
        <span class="text-xs font-semibold text-gray-900 dark:text-gray-100">{{ formatNumber(totalPackets) }}</span>
      </div>
    </div>

    <NeSkeleton v-if="loading" :lines="6" />

    <template v-else>
      <!-- Summary Cards -->
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <!-- Bond Traffic -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30">
              <font-awesome-icon :icon="['fas', 'chart-bar']" class="h-4 w-4 text-blue-500" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Bond Traffic</h4>
          </div>
          <p class="text-2xl font-bold text-gray-900 dark:text-gray-100">{{ formatBytes(totalBytes) }}</p>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">since session start</p>
        </div>

        <!-- Classified Apps -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-900/30">
              <font-awesome-icon :icon="['fas', 'tags']" class="h-4 w-4 text-indigo-500" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Classified Apps</h4>
          </div>
          <p class="text-2xl font-bold text-gray-900 dark:text-gray-100">{{ appCount }}</p>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">unique applications</p>
        </div>

        <!-- Traffic Classes -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50 dark:bg-green-900/30">
              <font-awesome-icon :icon="['fas', 'layer-group']" class="h-4 w-4 text-green-500" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Traffic Classes</h4>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <NeBadge
              v-for="[cls, bytes] in classEntries"
              :key="cls"
              size="xs"
              :kind="classColor(cls)"
              :text="`${cls}: ${formatBytes(bytes)}`"
            />
            <span v-if="classEntries.length === 0" class="text-sm text-gray-400">--</span>
          </div>
        </div>

        <!-- Categories -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-900/30">
              <font-awesome-icon :icon="['fas', 'folder-tree']" class="h-4 w-4 text-amber-500" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Categories</h4>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <NeBadge
              v-for="[cat] in categoryEntries.slice(0, 5)"
              :key="cat"
              size="xs"
              kind="secondary"
              :text="cat"
            />
            <span v-if="categoryEntries.length === 0" class="text-sm text-gray-400">--</span>
            <span v-else-if="categoryEntries.length > 5" class="text-xs text-gray-400">+{{ categoryEntries.length - 5 }} more</span>
          </div>
        </div>
      </div>

      <!-- Traffic by Class Breakdown -->
      <div v-if="classEntries.length > 0" class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h4 class="mb-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Traffic by Class</h4>
        <div class="space-y-2">
          <div v-for="[cls, bytes] in classEntries" :key="cls" class="flex items-center gap-3">
            <NeBadge size="xs" :kind="classColor(cls)" :text="cls" />
            <div class="flex-1">
              <div class="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div
                  class="h-2 rounded-full transition-all duration-500"
                  :class="{
                    'bg-green-500': cls === 'voice',
                    'bg-blue-500': cls === 'video',
                    'bg-amber-500': cls === 'bulk',
                    'bg-gray-400': cls === 'besteffort' || !['voice','video','bulk'].includes(cls)
                  }"
                  :style="{ width: pctOfTotal(bytes) }"
                />
              </div>
            </div>
            <span class="min-w-[80px] text-right text-xs font-medium text-gray-600 dark:text-gray-400">
              {{ formatBytes(bytes) }} ({{ pctOfTotal(bytes) }})
            </span>
          </div>
        </div>
      </div>

      <!-- Protocol Distribution -->
      <div v-if="byProtocol.length > 0" class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h4 class="mb-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Protocol Distribution</h4>
        <div class="space-y-2">
          <div v-for="proto in byProtocol" :key="proto.protocol" class="flex items-center gap-3">
            <NeBadge size="xs" :kind="protoBadge(proto.protocol)" :text="proto.protocol" />
            <div class="flex-1">
              <div class="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div
                  class="h-2 rounded-full bg-indigo-500 transition-all duration-500"
                  :style="{ width: pctOfTotal(proto.bytes) }"
                />
              </div>
            </div>
            <span class="min-w-[80px] text-right text-xs font-medium text-gray-600 dark:text-gray-400">
              {{ formatBytes(proto.bytes) }} ({{ pctOfTotal(proto.bytes) }})
            </span>
          </div>
        </div>
      </div>

      <!-- Top Applications Table -->
      <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Top Applications</h4>
          <span class="text-xs text-gray-400">Top 20 by bytes through bond</span>
        </div>

        <NeEmptyState
          v-if="topApps.length === 0"
          :title="'No application traffic detected'"
          :description="bondState === 'active_no_dpi'
            ? 'Bond is active but no DPI-classified application traffic detected yet. App-aware traffic counting will be enabled in a future update.'
            : bondState === 'active'
              ? 'Traffic will appear once DPI classifies flows through the bond tunnel.'
              : 'Bond session is not active. Start the bond to see application traffic.'"
          :icon="['fas', 'chart-pie']"
        />

        <NeTable v-else cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>Application</NeTableHeadCell>
            <NeTableHeadCell>Category</NeTableHeadCell>
            <NeTableHeadCell>Class</NeTableHeadCell>
            <NeTableHeadCell>Policy</NeTableHeadCell>
            <NeTableHeadCell>SLA</NeTableHeadCell>
            <NeTableHeadCell>Traffic</NeTableHeadCell>
            <NeTableHeadCell>Share</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(app, idx) in topApps" :key="app.app_tag">
              <NeTableCell data-label="#">{{ idx + 1 }}</NeTableCell>
              <NeTableCell data-label="Application">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-sm font-medium text-gray-900 dark:text-gray-100">
                    {{ cleanAppName(app.app_tag) }}
                  </span>
                  <NeBadge v-if="app.app_tag?.includes('custom.')" size="xs" kind="success" text="custom" />
                </div>
              </NeTableCell>
              <NeTableCell data-label="Category">
                <span class="text-xs text-gray-600 dark:text-gray-400">{{ app.category || '-' }}</span>
              </NeTableCell>
              <NeTableCell data-label="Class">
                <NeBadge v-if="app.traffic_class" size="xs" :kind="classColor(app.traffic_class)" :text="app.traffic_class" />
                <span v-else class="text-xs text-gray-400">-</span>
              </NeTableCell>
              <NeTableCell data-label="Policy">
                <span class="text-xs text-gray-600 dark:text-gray-400">{{ app.policy_name || 'default' }}</span>
              </NeTableCell>
              <NeTableCell data-label="SLA">
                <NeBadge size="xs" :kind="app.sla_met ? 'success' : 'error'" :text="app.sla_met ? 'Met' : 'Violated'" />
              </NeTableCell>
              <NeTableCell data-label="Traffic">
                <span class="font-mono text-sm">{{ formatBytes(app.bytes) }}</span>
              </NeTableCell>
              <NeTableCell data-label="Share">
                <div class="flex items-center gap-2">
                  <div class="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      class="h-1.5 rounded-full bg-indigo-500 transition-all duration-500"
                      :style="{ width: pctOfTotal(app.bytes) }"
                    />
                  </div>
                  <span class="text-xs text-gray-500">{{ pctOfTotal(app.bytes) }}</span>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- Top Users/Clients Table -->
      <div v-if="topClients.length > 0" class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Top Users / Clients</h4>
          <span class="text-xs text-gray-400">Top 10 by bond traffic</span>
        </div>
        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>Client IP</NeTableHeadCell>
            <NeTableHeadCell>Traffic</NeTableHeadCell>
            <NeTableHeadCell>Share</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(client, idx) in topClients" :key="client.ip">
              <NeTableCell data-label="#">{{ idx + 1 }}</NeTableCell>
              <NeTableCell data-label="Client IP">
                <span class="font-mono text-sm font-medium text-gray-900 dark:text-gray-100">{{ client.ip }}</span>
              </NeTableCell>
              <NeTableCell data-label="Traffic">
                <span class="font-mono text-sm">{{ formatBytes(client.bytes) }}</span>
              </NeTableCell>
              <NeTableCell data-label="Share">
                <div class="flex items-center gap-2">
                  <div class="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      class="h-1.5 rounded-full bg-green-500 transition-all duration-500"
                      :style="{ width: pctOfTotal(client.bytes) }"
                    />
                  </div>
                  <span class="text-xs text-gray-500">{{ pctOfTotal(client.bytes) }}</span>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- Top Destinations Table -->
      <div v-if="topDests.length > 0" class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">Top Destinations</h4>
          <span class="text-xs text-gray-400">Top 10 remote hosts by bond traffic</span>
        </div>
        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>Destination IP</NeTableHeadCell>
            <NeTableHeadCell>Traffic</NeTableHeadCell>
            <NeTableHeadCell>Share</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(dest, idx) in topDests" :key="dest.ip">
              <NeTableCell data-label="#">{{ idx + 1 }}</NeTableCell>
              <NeTableCell data-label="Destination IP">
                <span class="font-mono text-sm font-medium text-gray-900 dark:text-gray-100">{{ dest.ip }}</span>
              </NeTableCell>
              <NeTableCell data-label="Traffic">
                <span class="font-mono text-sm">{{ formatBytes(dest.bytes) }}</span>
              </NeTableCell>
              <NeTableCell data-label="Share">
                <div class="flex items-center gap-2">
                  <div class="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      class="h-1.5 rounded-full bg-amber-500 transition-all duration-500"
                      :style="{ width: pctOfTotal(dest.bytes) }"
                    />
                  </div>
                  <span class="text-xs text-gray-500">{{ pctOfTotal(dest.bytes) }}</span>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>
  </div>
</template>
