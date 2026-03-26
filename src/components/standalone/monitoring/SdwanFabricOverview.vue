<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  SD-WAN Fabric Overview — full health dashboard with status cards, traffic counters, and per-link health table.
-->

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useQosify } from '@/composables/useQosify'
import {
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import type { MeshStatus } from '@/types/nsBonding'

const { t } = useI18n()
const { getStatus, getMeshStatus, getBgpConfig, getOspfConfig } = useNsBonding()
const { getServiceStatus: getQosServiceStatus, listInterfaces: listQosInterfaces } = useQosify()

// ---- State ----

const loadingStatus = ref(true)
const statusError = ref({ title: '', description: '' })
const daemonRole = ref('')
const daemonEnabled = ref(false)
const nodeName = ref('')
const daemonUptime = ref(0)
const tunnelName = ref('')
const tunAddress = ref('')
const linkCount = ref(0)
const activeLinkCount = ref(0)
const memberCount = ref(0)

// Counters
const rxData = ref(0)
const txData = ref(0)
const dedupDrops = ref(0)
const fecRecovered = ref(0)

// IPsec
const ipsecState = ref('unknown')
const ipsecAvailable = ref(false)

// SLA / Session mode
const sessionMode = ref('unknown')

// FEC
const fecMode = ref('off')

// QoS (live from ns.qos service)
const qosRunning = ref(false)
const qosServiceEnabled = ref(false)
const qosInterfaceCount = ref(0)

// Routing (live from BGP/OSPF config)
const bgpEnabled = ref(false)
const bgpNeighborCount = ref(0)
const ospfEnabled = ref(false)
const ospfNetworkCount = ref(0)

// Resequencing
const reseqDelivered = ref(0)
const reseqReorders = ref(0)
const reseqBehindDrops = ref(0)
const reseqBuffered = ref(0)

// IPsec Traffic
const ipsecPacketsIn = ref(0)
const ipsecPacketsOut = ref(0)
const ipsecBytesIn = ref(0)
const ipsecBytesOut = ref(0)

// TX Fails
const txFails = ref(0)

// Per-link health data
const linksRaw = ref<Record<string, any>>({})
const healthChecksRaw = ref<Record<string, any>>({})

// Connected Peers (hub only)
const connectedPeers = ref<ConnectedPeer[]>([])

// DPI
const dpiAvailable = ref(false)
const dpiAppCount = ref(0)

// Steering Policies
const steeringPoliciesRaw = ref<SteeringPolicyEntry[]>([])

// System info
const nicSpeedMbps = ref(0)
const workerCount = ref(0)
const tunQueueCount = ref(0)
const burstPps = ref(0)
const burstActive = ref(false)

// Tunnel details
const tunnelCount = ref(0)
const tunnelUptime = ref(0)

// Per-link details (speed, device, congestion)
const linkDetails = ref<Record<string, any>>({})

// Mesh / ADVPN
const meshStatus = ref<MeshStatus | null>(null)

let pollTimer: ReturnType<typeof setInterval> | null = null

// ---- Types ----

interface ConnectedPeer {
  overlay_ip: string
  connected_links: number
  wan_total: number
  wan_up: number
  wan_links: { ip: string; status: string }[]
  links: Record<string, string>
}

interface SteeringPolicyEntry {
  name: string
  strategy: string
  enabled: boolean
  matches: number
  traffic_class: string
  priority: number
}

interface LinkHealth {
  name: string
  rtt_ms: number
  jitter_ms: number
  loss_pct: number
  mos: number
  quality: string
  sla_met: boolean
}

// ---- Computed ----

const linkHealthRows = computed<LinkHealth[]>(() => {
  const links = linksRaw.value
  const healthChecks = healthChecksRaw.value
  const rows: LinkHealth[] = []

  for (const [linkName, linkData] of Object.entries(links) as [string, any][]) {
    let rtt = 0, jitter = 0, loss = 0, mos = 0
    let quality = 'unknown'
    let slaMet = false

    for (const [, hcData] of Object.entries(healthChecks) as [string, any][]) {
      const memberData = hcData?.members?.[linkName] || hcData?.[linkName]
      if (memberData) {
        rtt = memberData.rtt_ms ?? memberData.latency_ms ?? memberData.rtt ?? 0
        jitter = memberData.jitter_ms ?? memberData.jitter ?? 0
        loss = memberData.loss_pct ?? memberData.loss ?? 0
        mos = memberData.mos_score ?? memberData.mos ?? 0
        quality = memberData.quality ?? memberData.tier_label ?? 'unknown'
        slaMet = memberData.sla_met ?? memberData.sla_pass ?? false
        break
      }
    }

    if (rtt === 0) rtt = linkData.health_rtt_ms || linkData.rtt_ms || 0
    if (jitter === 0) jitter = linkData.health_jitter_ms || linkData.jitter_ms || 0
    if (loss === 0) loss = linkData.health_loss_pct ?? linkData.loss_pct ?? 0
    if (mos === 0) mos = linkData.health_mos || linkData.mos_score || 0
    if (quality === 'unknown' && linkData.quality) quality = linkData.quality
    if (!slaMet) slaMet = linkData.health_sla_met ?? linkData.sla_met ?? false

    rows.push({
      name: linkName,
      rtt_ms: Number(rtt) || 0,
      jitter_ms: Number(jitter) || 0,
      loss_pct: Number(loss) || 0,
      mos: Number(mos) || 0,
      quality,
      sla_met: slaMet
    })
  }
  return rows
})

// ---- Aggregate tunnel metrics (computed from healthy links only) ----

// Filter out dead links (100% loss or quality=bad) from aggregates
const healthyLinkRows = computed(() =>
  linkHealthRows.value.filter((r) => r.loss_pct < 100)
)

const tunnelRtt = computed(() => {
  const rows = healthyLinkRows.value
  if (rows.length === 0) return 0
  const sum = rows.reduce((acc, r) => acc + r.rtt_ms, 0)
  return sum / rows.length
})

const tunnelJitter = computed(() => {
  const rows = healthyLinkRows.value
  if (rows.length === 0) return 0
  const sum = rows.reduce((acc, r) => acc + r.jitter_ms, 0)
  return sum / rows.length
})

const tunnelLoss = computed(() => {
  const rows = healthyLinkRows.value
  if (rows.length === 0) return 0
  const sum = rows.reduce((acc, r) => acc + r.loss_pct, 0)
  return sum / rows.length
})

const tunnelMos = computed(() => {
  const rows = healthyLinkRows.value
  if (rows.length === 0) return 0
  const sum = rows.reduce((acc, r) => acc + r.mos, 0)
  return sum / rows.length
})

const tunnelQuality = computed(() => {
  if (healthyLinkRows.value.length === 0) return 'unknown'
  const rtt = tunnelRtt.value
  const jit = tunnelJitter.value
  const loss = tunnelLoss.value
  if (rtt < 50 && jit < 10 && loss < 1) return 'good'
  if (rtt < 150 && jit < 30 && loss < 5) return 'acceptable'
  if (rtt < 300 && jit < 80 && loss < 15) return 'degraded'
  return 'critical'
})

const tunnelSlaMet = computed(() => {
  if (healthyLinkRows.value.length === 0) return false
  return healthyLinkRows.value.every((r) => r.sla_met)
})

// ---- Helper functions ----

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const k = 1024
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1)
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${units[i]}`
}

function formatUptime(seconds: number): string {
  if (!seconds || seconds <= 0) return '--'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m ${s}s`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

function qualityBadgeClass(quality: string): string {
  const q = quality.toLowerCase()
  if (q === 'good' || q === 'tier1')
    return 'rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900 dark:text-green-300'
  if (q === 'acceptable')
    return 'rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900 dark:text-blue-300'
  if (q === 'degraded' || q === 'tier2')
    return 'rounded-full bg-yellow-100 px-2.5 py-0.5 text-xs font-medium text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300'
  if (q === 'critical')
    return 'rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-medium text-orange-800 dark:bg-orange-900 dark:text-orange-300'
  if (q === 'bad' || q === 'tier3')
    return 'rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900 dark:text-red-300'
  return 'rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-800 dark:bg-gray-700 dark:text-gray-300'
}

function mosColorClass(quality: string): string {
  const q = quality.toLowerCase()
  if (q === 'good' || q === 'tier1') return 'text-green-600 dark:text-green-400'
  if (q === 'degraded' || q === 'tier2') return 'text-yellow-600 dark:text-yellow-400'
  if (q === 'bad' || q === 'tier3') return 'text-red-600 dark:text-red-400'
  return 'text-gray-500 dark:text-gray-400'
}

// ---- IPsec helpers ----

function ipsecStateBadge() {
  switch (ipsecState.value) {
    case 'established': return 'success' as const
    case 'connecting': return 'warning' as const
    case 'down': case 'error': return 'error' as const
    default: return 'secondary' as const
  }
}

function ipsecStateLabel(): string {
  switch (ipsecState.value) {
    case 'established': return t('Established')
    case 'connecting': return t('Connecting')
    case 'down': return t('Down')
    case 'error': return t('Error')
    case 'unknown': return t('Not Configured')
    default: return ipsecState.value || t('Unknown')
  }
}

// ---- SLA mode helpers ----

function sessionModeLabel(): string {
  switch (sessionMode.value) {
    case 'auto': return 'Auto'
    case 'weighted': return 'Weighted'
    case 'sla': return 'SLA-Aware'
    case 'packet': return 'Per-Packet'
    case 'duplicate': return 'Duplicate'
    default: return 'Unknown'
  }
}

function sessionModeDescription(): string {
  switch (sessionMode.value) {
    case 'auto': return t('Weighted load distribution with quality-aware migration')
    case 'weighted': return t('Deterministic hash-based session distribution by weight')
    case 'sla': return t('Best-score link selection with quality-aware session migration')
    case 'packet': return t('Deficit Weighted Round Robin per packet')
    case 'duplicate': return t('All packets sent on every link for maximum redundancy')
    default: return t('Session routing mode not detected')
  }
}

function sessionModeBadge(): 'success' | 'warning' | 'primary' | 'secondary' {
  switch (sessionMode.value) {
    case 'sla': return 'success'
    case 'auto': return 'primary'
    case 'duplicate': return 'warning'
    case 'weighted': case 'packet': return 'primary'
    default: return 'secondary'
  }
}

// ---- Health computation ----

function overallHealth(): 'healthy' | 'degraded' | 'down' | 'not_configured' | 'unknown' {
  if (!daemonEnabled.value) return 'not_configured'
  if (linkCount.value === 0) return 'unknown'
  if (activeLinkCount.value === 0) return 'down'
  if (activeLinkCount.value < linkCount.value) return 'degraded'
  if (ipsecAvailable.value && ipsecState.value !== 'established') return 'degraded'
  return 'healthy'
}

function healthIcon(): string {
  switch (overallHealth()) {
    case 'healthy': return 'circle-check'
    case 'degraded': return 'triangle-exclamation'
    case 'down': return 'circle-xmark'
    case 'not_configured': return 'gear'
    default: return 'circle-question'
  }
}

function healthColor(): string {
  switch (overallHealth()) {
    case 'healthy': return 'text-green-500'
    case 'degraded': return 'text-yellow-500'
    case 'down': return 'text-red-500'
    case 'not_configured': return 'text-gray-400'
    default: return 'text-gray-400'
  }
}

function healthLabel(): string {
  switch (overallHealth()) {
    case 'healthy': return t('All Systems Operational')
    case 'degraded': return t('Degraded Performance')
    case 'down': return t('Tunnel Down')
    case 'not_configured': return t('SD-WAN Not Configured')
    default: return t('Waiting for Status')
  }
}

function healthDescription(): string {
  switch (overallHealth()) {
    case 'healthy': return t('Bonding tunnel is active, all WAN links are healthy, and traffic is flowing normally.')
    case 'degraded': return t('Some WAN links are unhealthy or IPsec is not fully established. Traffic may be affected.')
    case 'down': return t('No active WAN links detected. The bonding tunnel cannot carry traffic.')
    case 'not_configured': return t('The SD-WAN bonding overlay is not configured. Set it up from the Policy Engine page.')
    default: return t('The daemon is starting up or no links have been configured yet.')
  }
}

// ---- Data fetching ----

async function fetchStatus() {
  try {
    const res = await getStatus()
    const data = (res?.result ?? res) as any
    if (!data) return

    daemonRole.value = data.role || ''
    nodeName.value = data.node_name || data.node_id || ''
    daemonUptime.value = data.uptime || 0

    const tunDev = data.tun || ''
    const tunCount = typeof data.tunnels === 'number' ? data.tunnels : 0
    if (tunDev || tunCount > 0) {
      tunnelName.value = tunDev || `${tunCount} tunnel(s)`
      daemonEnabled.value = true
    }

    // Tunnel address: prefer overlay.tun_addr4, fallback to ipsec.overlay.local
    tunAddress.value = data.overlay?.tun_addr4 || data.ipsec?.overlay?.local || ''

    // Tunnel count from tunnel_details array
    if (Array.isArray(data.tunnel_details)) {
      tunnelCount.value = data.tunnel_details.length
      tunnelUptime.value = data.tunnel_details[0]?.uptime || 0
      // Connected peers (hub only) — collect from ALL tunnels
      const allPeers: typeof connectedPeers.value = []
      for (const td of data.tunnel_details) {
        if (Array.isArray(td?.connected_peers)) {
          for (const p of td.connected_peers) {
            allPeers.push({
              overlay_ip: p.overlay_ip || '',
              connected_links: p.connected_links || 0,
              wan_total: p.wan_total || 0,
              wan_up: p.wan_up || 0,
              wan_links: Array.isArray(p.wan_links) ? p.wan_links : [],
              links: p.links || {}
            })
          }
        }
      }
      connectedPeers.value = allPeers
    } else {
      tunnelCount.value = tunCount
      connectedPeers.value = []
    }

    if (data.links && typeof data.links === 'object') {
      linksRaw.value = data.links
      linkDetails.value = data.links
      const entries = Object.entries(data.links) as [string, any][]
      linkCount.value = entries.length
      activeLinkCount.value = entries.filter(([, ld]) => ld?.healthy).length
    }
    healthChecksRaw.value = data.health_checks || {}

    // Member count from members array if present
    if (Array.isArray(data.members)) {
      memberCount.value = data.members.length
    } else if (data.links) {
      memberCount.value = Object.keys(data.links).length
    }

    // DPI status
    if (data.dpi && typeof data.dpi === 'object') {
      dpiAvailable.value = data.dpi.available ?? false
      dpiAppCount.value = data.dpi.app_count || 0
    }

    // Steering policies
    if (data.steering_policies && typeof data.steering_policies === 'object') {
      steeringPoliciesRaw.value = Object.entries(data.steering_policies).map(([name, p]: [string, any]) => ({
        name,
        strategy: p.strategy || '',
        enabled: p.enabled ?? true,
        matches: p.matches || 0,
        traffic_class: p.traffic_class || '',
        priority: p.priority || 0
      }))
    }

    // System info
    nicSpeedMbps.value = data.nic_speed_mbps || 0
    workerCount.value = data.workers || 0
    tunQueueCount.value = data.tun_queues || 0
    if (data.burst && typeof data.burst === 'object') {
      burstPps.value = data.burst.current_pps || 0
      burstActive.value = data.burst.in_burst ?? false
    }

    if (data.ipsec && typeof data.ipsec === 'object') {
      ipsecAvailable.value = true
      if (data.ipsec.state) {
        ipsecState.value = data.ipsec.state
      } else if (data.ipsec.overlay?.state) {
        ipsecState.value = data.ipsec.overlay.state
      } else {
        ipsecState.value = 'connecting'
      }
      // Override: if IPsec says "connecting" but no WAN links are healthy,
      // Hub is unreachable — the real state is "down", not "connecting".
      // Grace period: skip override during first 30s of daemon startup, since
      // links may not have reported health yet (monitor hasn't completed first cycle).
      if (ipsecState.value === 'connecting' && activeLinkCount.value === 0 && daemonUptime.value > 30) {
        ipsecState.value = 'down'
      }
    } else {
      ipsecAvailable.value = false
      ipsecState.value = 'unknown'
    }

    // Session / SLA mode
    sessionMode.value = data.session_mode || 'unknown'

    // FEC mode (lives under overlay object)
    fecMode.value = data.overlay?.fec_mode || 'off'

    // QoS and Routing are fetched separately via their own RPCD endpoints

    const c = data.counters || {}
    rxData.value = c.rx_data || 0
    txData.value = c.tx_data || 0
    dedupDrops.value = c.dedup_drops || 0
    fecRecovered.value = c.fec_recovered || 0
    txFails.value = c.tx_fails || 0

    // Resequencing
    const rs = data.resequencing || {}
    reseqDelivered.value = rs.delivered || 0
    reseqReorders.value = rs.reorder_count || 0
    reseqBehindDrops.value = rs.behind_drops || 0
    reseqBuffered.value = rs.buffered || 0

    // IPsec traffic
    if (data.ipsec && typeof data.ipsec === 'object') {
      ipsecPacketsIn.value = data.ipsec.packets_in || 0
      ipsecPacketsOut.value = data.ipsec.packets_out || 0
      ipsecBytesIn.value = data.ipsec.bytes_in || 0
      ipsecBytesOut.value = data.ipsec.bytes_out || 0
    }

    // Mesh status (if mesh is enabled — suppress errors quietly)
    try {
      const meshRes = await getMeshStatus()
      const meshData = (meshRes?.result ?? meshRes) as any
      if (meshData && !meshData.error && typeof meshData.mesh_enabled !== 'undefined') {
        meshStatus.value = meshData as MeshStatus
      }
    } catch {
      // Mesh not yet deployed — ignore silently
    }

    statusError.value = { title: '', description: '' }
  } catch (err: any) {
    // Suppress error when bonding is simply not configured — show empty state instead
    const errData = err?.response?.data?.data
    const errMsg = typeof errData === 'object' ? errData?.error : errData
    if (errMsg === 'status_not_available' || errMsg?.includes?.('status_not_available')) {
      // Bonding daemon not running — not an error, just not configured
      statusError.value = { title: '', description: '' }
    } else {
      statusError.value = {
        title: t('Error'),
        description: err?.message || t('Failed to fetch daemon status.')
      }
    }
  } finally {
    loadingStatus.value = false
  }
}

async function fetchQosStatus() {
  try {
    const res = await getQosServiceStatus() as any
    const data = res?.result ?? res
    if (data && !data.error) {
      qosRunning.value = data.running ?? false
      qosServiceEnabled.value = data.enabled ?? false
    }
  } catch {
    // qosify service not available
  }
  try {
    const res = await listQosInterfaces() as any
    const data = res?.result ?? res
    if (data?.rules) {
      qosInterfaceCount.value = data.rules.length
    }
  } catch {
    // ignore
  }
}

async function fetchRoutingStatus() {
  try {
    const res = await getBgpConfig()
    const data = (res?.result ?? res) as any
    if (data && !data.error) {
      bgpEnabled.value = data.enabled === '1' || data.enabled === true
      bgpNeighborCount.value = Array.isArray(data.neighbors) ? data.neighbors.length : 0
    }
  } catch {
    // BGP not configured
  }
  try {
    const res = await getOspfConfig()
    const data = (res?.result ?? res) as any
    if (data && !data.error) {
      ospfEnabled.value = data.enabled === '1' || data.enabled === true
      ospfNetworkCount.value = Array.isArray(data.networks) ? data.networks.length : 0
    }
  } catch {
    // OSPF not configured
  }
}

onMounted(() => {
  fetchStatus()
  fetchQosStatus()
  fetchRoutingStatus()
  pollTimer = setInterval(() => {
    fetchStatus()
    fetchQosStatus()
    fetchRoutingStatus()
  }, 5000)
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
    <NeInlineNotification
      v-if="statusError.title"
      kind="error"
      :title="statusError.title"
      :description="statusError.description"
    />

    <NeSkeleton v-if="loadingStatus" :lines="10" size="lg" />

    <template v-else>
      <!-- ======= HEALTH BANNER ======= -->
      <div class="rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
        <!-- Top section: status + refresh -->
        <div class="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <div class="flex items-center gap-3">
            <div class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg" :class="{
              'bg-green-50 dark:bg-green-900/30': overallHealth() === 'healthy',
              'bg-yellow-50 dark:bg-yellow-900/30': overallHealth() === 'degraded',
              'bg-red-50 dark:bg-red-900/30': overallHealth() === 'down',
              'bg-gray-50 dark:bg-gray-800': overallHealth() === 'unknown'
            }">
              <font-awesome-icon
                :icon="['fas', healthIcon()]"
                :class="['h-5 w-5', healthColor()]"
                aria-hidden="true"
              />
            </div>
            <div>
              <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
                {{ healthLabel() }}
              </h3>
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {{ healthDescription() }}
              </p>
            </div>
          </div>
          <NeButton kind="tertiary" size="sm" @click="fetchStatus">
            <template #prefix>
              <font-awesome-icon :icon="['fas', 'arrows-rotate']" class="h-3.5 w-3.5" aria-hidden="true" />
            </template>
            {{ t('Refresh') }}
          </NeButton>
        </div>
        <!-- Bottom section: compact inline stats -->
        <div class="flex flex-wrap items-center gap-x-6 gap-y-1 px-6 py-2.5 text-xs">
          <div class="flex items-center gap-1.5">
            <span class="font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{{ t('Status') }}</span>
            <NeBadge size="xs" :kind="daemonEnabled ? 'success' : 'secondary'" :text="daemonEnabled ? t('Running') : t('Stopped')" />
          </div>
          <div class="flex items-center gap-1.5">
            <span class="font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{{ t('Role') }}</span>
            <span class="capitalize text-gray-900 dark:text-gray-100">
              <font-awesome-icon :icon="['fas', daemonRole === 'hub' ? 'server' : 'laptop']" class="mr-0.5 h-3 w-3 text-gray-400" aria-hidden="true" />
              {{ daemonRole || '--' }}
            </span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{{ t('Uptime') }}</span>
            <span class="text-gray-900 dark:text-gray-100">{{ ipsecState === 'established' && tunnelUptime > 0 ? formatUptime(tunnelUptime) : '--' }}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{{ t('Node') }}</span>
            <span class="text-gray-900 dark:text-gray-100">{{ nodeName || '--' }}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{{ t('SLA') }}</span>
            <NeBadge v-if="sessionMode !== 'unknown'" size="xs" :kind="sessionModeBadge()" :text="sessionModeLabel()" />
            <span v-else class="text-gray-900 dark:text-gray-100">--</span>
          </div>
          <div v-if="fecMode !== 'off'" class="flex items-center gap-1.5">
            <span class="font-medium uppercase tracking-wide text-gray-400 dark:text-gray-500">{{ t('FEC') }}</span>
            <NeBadge size="xs" kind="success" :text="fecMode === 'adaptive' ? t('Adaptive') : t('Fixed')" />
          </div>
        </div>
      </div>

      <!-- ======= STATUS CARDS ROW ======= -->
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <!-- Card 1: Overlay Tunnel -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30">
              <font-awesome-icon :icon="['fas', 'link']" class="h-4 w-4 text-blue-500" aria-hidden="true" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">{{ t('Overlay Tunnel') }}</h4>
          </div>
          <div class="space-y-2 text-sm">
            <div class="flex items-center justify-between">
              <span class="text-gray-500 dark:text-gray-400">{{ t('Device') }}</span>
              <span class="font-medium text-gray-900 dark:text-gray-100">
                <code v-if="tunnelName" class="text-xs">{{ tunnelName }}</code>
                <span v-else class="text-gray-400">--</span>
              </span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-gray-500 dark:text-gray-400">{{ t('Address') }}</span>
              <span class="font-medium text-gray-900 dark:text-gray-100">{{ tunAddress || '--' }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-gray-500 dark:text-gray-400">{{ t('Members') }}</span>
              <span class="font-medium text-gray-900 dark:text-gray-100">{{ memberCount }}</span>
            </div>
          </div>
        </div>

        <!-- Card 2: WAN Links -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50 dark:bg-green-900/30">
              <font-awesome-icon :icon="['fas', 'network-wired']" class="h-4 w-4 text-green-500" aria-hidden="true" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">{{ t('WAN Links') }}</h4>
          </div>
          <div v-if="linkCount > 0" class="flex items-end gap-3">
            <span class="text-3xl font-bold" :class="activeLinkCount === linkCount ? 'text-green-600 dark:text-green-400' : activeLinkCount > 0 ? 'text-yellow-600 dark:text-yellow-400' : 'text-red-600 dark:text-red-400'">
              {{ activeLinkCount }}
            </span>
            <span class="mb-1 text-sm text-gray-500 dark:text-gray-400">
              / {{ linkCount }} {{ t('active') }}
            </span>
          </div>
          <div v-else class="text-sm text-gray-400 dark:text-gray-500">
            {{ t('No active links') }}
          </div>
          <div v-if="linkCount > 0" class="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            <div
              class="h-full rounded-full transition-all duration-500"
              :class="activeLinkCount === linkCount ? 'bg-green-500' : activeLinkCount > 0 ? 'bg-yellow-500' : 'bg-red-500'"
              :style="{ width: `${(activeLinkCount / linkCount) * 100}%` }"
            />
          </div>
        </div>

        <!-- Card 3: IPsec Encryption -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 dark:bg-purple-900/30">
              <font-awesome-icon :icon="['fas', 'lock']" class="h-4 w-4 text-purple-500" aria-hidden="true" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">{{ t('IPsec Encryption') }}</h4>
          </div>
          <template v-if="ipsecAvailable">
            <div class="flex items-center gap-3">
              <NeBadge size="sm" :kind="ipsecStateBadge()" :text="ipsecStateLabel()" />
            </div>
            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {{ ipsecState === 'established' ? t('All tunnel traffic is encrypted') : ipsecState === 'down' ? t('IPsec tunnel is down') : t('Waiting for IPsec connection') }}
            </p>
          </template>
          <template v-else>
            <div class="flex items-center gap-3">
              <NeBadge size="sm" kind="secondary" :text="t('Not Configured')" />
            </div>
            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {{ t('IPsec overlay is not configured.') }}
            </p>
          </template>
        </div>

        <!-- Card 4: SLA Mode -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-900/30">
              <font-awesome-icon :icon="['fas', 'gauge-high']" class="h-4 w-4 text-indigo-500" aria-hidden="true" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">{{ t('SLA Mode') }}</h4>
          </div>
          <div class="flex items-center gap-3">
            <NeBadge size="sm" :kind="sessionModeBadge()" :text="sessionModeLabel()" />
          </div>
          <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {{ sessionModeDescription() }}
          </p>
        </div>

        <!-- Card 5: Adaptive QoS -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-900/30">
              <font-awesome-icon :icon="['fas', 'sliders']" class="h-4 w-4 text-amber-500" aria-hidden="true" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">{{ t('Adaptive QoS') }}</h4>
          </div>
          <template v-if="qosRunning">
            <div class="flex items-center gap-2">
              <NeBadge size="sm" kind="success" :text="t('Running')" />
            </div>
            <div class="mt-2 space-y-1 text-xs text-gray-500 dark:text-gray-400">
              <p>{{ t('Interfaces') }}: <span class="font-medium text-gray-700 dark:text-gray-300">{{ qosInterfaceCount }}</span></p>
              <p>{{ t('DSCP Classes') }}: <span class="font-medium text-gray-700 dark:text-gray-300">4</span></p>
            </div>
          </template>
          <template v-else-if="qosServiceEnabled">
            <div class="flex items-center gap-2">
              <NeBadge size="sm" kind="warning" :text="t('Stopped')" />
            </div>
            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {{ t('QoS service is enabled but not running.') }}
            </p>
          </template>
          <template v-else>
            <div class="flex items-center gap-2">
              <NeBadge size="sm" kind="secondary" :text="t('Disabled')" />
            </div>
            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {{ t('Adaptive QoS traffic shaping is not enabled.') }}
            </p>
          </template>
        </div>

        <!-- Card 6: Routing Protocols -->
        <div class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <div class="mb-3 flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 dark:bg-teal-900/30">
              <font-awesome-icon :icon="['fas', 'route']" class="h-4 w-4 text-teal-500" aria-hidden="true" />
            </div>
            <h4 class="text-sm font-semibold text-gray-700 dark:text-gray-300">{{ t('Routing') }}</h4>
          </div>
          <template v-if="bgpEnabled || ospfEnabled">
            <div class="flex flex-wrap items-center gap-2">
              <NeBadge v-if="bgpEnabled" size="sm" kind="success" text="BGP" />
              <NeBadge v-if="ospfEnabled" size="sm" kind="success" text="OSPF" />
            </div>
            <div class="mt-2 space-y-1 text-xs text-gray-500 dark:text-gray-400">
              <p v-if="bgpEnabled">{{ t('BGP Neighbors') }}: <span class="font-medium text-gray-700 dark:text-gray-300">{{ bgpNeighborCount }}</span></p>
              <p v-if="ospfEnabled">{{ t('OSPF Networks') }}: <span class="font-medium text-gray-700 dark:text-gray-300">{{ ospfNetworkCount }}</span></p>
            </div>
          </template>
          <template v-else>
            <div class="flex items-center gap-2">
              <NeBadge size="sm" kind="secondary" :text="t('Not Configured')" />
            </div>
            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {{ t('No routing protocols are configured.') }}
            </p>
          </template>
        </div>
      </div>

      <!-- Mesh Topology moved into Overlay Tunnel Quality section -->

      <!-- DPI, Steering, and System Info cards removed — DPI/Steering available in SLA page, System Info in dashboard -->

      <!-- ======= TRAFFIC COUNTERS — only show when daemon is running ======= -->
      <div v-if="daemonEnabled" class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h4 class="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {{ t('Traffic Counters') }}
        </h4>
        <div class="grid grid-cols-2 gap-4 md:grid-cols-3" :class="fecMode !== 'off' ? 'lg:grid-cols-6' : 'lg:grid-cols-5'">
          <div class="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
            <div class="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <font-awesome-icon :icon="['fas', 'arrow-up']" class="h-3.5 w-3.5 text-green-500" aria-hidden="true" />
              <span class="text-xs font-medium uppercase">{{ t('TX Packets') }}</span>
            </div>
            <p class="mt-2 text-xl font-bold text-gray-900 dark:text-gray-100">{{ txData.toLocaleString() }}</p>
          </div>
          <div class="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
            <div class="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <font-awesome-icon :icon="['fas', 'arrow-down']" class="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
              <span class="text-xs font-medium uppercase">{{ t('RX Packets') }}</span>
            </div>
            <p class="mt-2 text-xl font-bold text-gray-900 dark:text-gray-100">{{ rxData.toLocaleString() }}</p>
          </div>
          <div class="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
            <div class="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <font-awesome-icon :icon="['fas', 'clone']" class="h-3.5 w-3.5 text-yellow-500" aria-hidden="true" />
              <span class="text-xs font-medium uppercase">{{ t('Dedup Drops') }}</span>
            </div>
            <p class="mt-2 text-xl font-bold" :class="dedupDrops > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-gray-900 dark:text-gray-100'">{{ dedupDrops.toLocaleString() }}</p>
          </div>
          <div v-if="fecMode !== 'off'" class="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
            <div class="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <font-awesome-icon :icon="['fas', 'shield-halved']" class="h-3.5 w-3.5 text-purple-500" aria-hidden="true" />
              <span class="text-xs font-medium uppercase">{{ t('FEC Recovered') }}</span>
            </div>
            <p class="mt-2 text-xl font-bold text-green-600 dark:text-green-400">{{ fecRecovered.toLocaleString() }}</p>
          </div>
          <div class="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
            <div class="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <font-awesome-icon :icon="['fas', 'circle-xmark']" class="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
              <span class="text-xs font-medium uppercase">{{ t('TX Fails') }}</span>
            </div>
            <p class="mt-2 text-xl font-bold" :class="txFails > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-gray-100'">{{ txFails.toLocaleString() }}</p>
          </div>
          <div class="rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
            <div class="flex items-center gap-2 text-gray-500 dark:text-gray-400">
              <font-awesome-icon :icon="['fas', 'tower-broadcast']" class="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
              <span class="text-xs font-medium uppercase">{{ t('Active Tunnels') }}</span>
            </div>
            <p class="mt-2 text-xl font-bold text-gray-900 dark:text-gray-100">{{ tunnelCount || (tunnelName ? 1 : 0) }}</p>
          </div>
        </div>
      </div>

      <!-- ======= OVERLAY TUNNEL QUALITY (NeTable — same format as Link Health) ======= -->
      <div class="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50/50 to-white p-5 dark:border-indigo-800/50 dark:from-indigo-950/20 dark:to-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 dark:bg-indigo-900/40">
              <font-awesome-icon :icon="['fas', 'tower-broadcast']" class="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            </div>
            <div>
              <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Overlay Tunnel Quality') }}</h4>
              <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('Aggregate quality across all bonded WAN links') }}</p>
            </div>
          </div>
          <span class="text-xs text-gray-400 dark:text-gray-500">
            {{ t('Auto-refreshes every 5 seconds') }}
          </span>
        </div>

        <div v-if="linkHealthRows.length === 0" class="py-6 text-center">
          <font-awesome-icon :icon="['fas', 'tower-broadcast']" class="mb-2 h-8 w-8 text-gray-300 dark:text-gray-600" aria-hidden="true" />
          <p class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('No tunnel health data available. Waiting for health check results.') }}
          </p>
        </div>

        <NeTable v-else cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('Tunnel') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('RTT (ms)') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Jitter (ms)') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Loss (%)') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('MOS') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Quality') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('SLA') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow>
              <NeTableCell :data-label="t('Tunnel')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon :icon="['fas', 'tower-broadcast']" class="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ tunnelName || 'nsbond0' }}</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('RTT (ms)')">
                <span :class="tunnelRtt > 150 ? 'font-medium text-red-600 dark:text-red-400' : tunnelRtt > 50 ? 'text-amber-600 dark:text-amber-400' : ''">
                  {{ tunnelRtt.toFixed(1) }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('Jitter (ms)')">
                <span :class="tunnelJitter > 30 ? 'font-medium text-red-600 dark:text-red-400' : tunnelJitter > 10 ? 'text-amber-600 dark:text-amber-400' : ''">
                  {{ tunnelJitter.toFixed(1) }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('Loss (%)')">
                <span :class="tunnelLoss > 5 ? 'font-medium text-red-600 dark:text-red-400' : tunnelLoss > 1 ? 'text-amber-600 dark:text-amber-400' : ''">
                  {{ tunnelLoss.toFixed(2) }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('MOS')">
                <span :class="mosColorClass(tunnelQuality)">
                  {{ tunnelMos > 0 ? tunnelMos.toFixed(2) : '--' }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('Quality')">
                <span :class="qualityBadgeClass(tunnelQuality)">
                  {{ tunnelQuality }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('SLA')">
                <div class="flex items-center gap-1">
                  <font-awesome-icon
                    :icon="['fas', tunnelSlaMet ? 'circle-check' : 'circle-xmark']"
                    :class="['h-5 w-5', tunnelSlaMet ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400']"
                    aria-hidden="true"
                  />
                  <span>{{ tunnelSlaMet ? t('Yes') : t('No') }}</span>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>

        <!-- Connected Spokes and Mesh Topology now live in BondView (SD-WAN Fabric config page) -->
      </div>

      <!-- ======= TUNNEL INTERNALS (Resequencing + IPsec) — only show when daemon is running ======= -->
      <div v-if="daemonEnabled" class="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-50 dark:bg-purple-900/30">
              <font-awesome-icon :icon="['fas', 'microchip']" class="h-4 w-4 text-purple-500" aria-hidden="true" />
            </div>
            <div>
              <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Tunnel Internals') }}</h4>
              <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('Packet resequencing and IPsec encryption counters') }}</p>
            </div>
          </div>
          <span class="text-xs text-gray-400 dark:text-gray-500">
            {{ t('Auto-refreshes every 5 seconds') }}
          </span>
        </div>

        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('Metric') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Value') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow>
              <NeTableCell :data-label="t('Metric')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon :icon="['fas', 'arrow-down-up-across-line']" class="h-4 w-4 text-purple-400" aria-hidden="true" />
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ t('Resequencing — Delivered') }}</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Value')">{{ reseqDelivered.toLocaleString() }}</NeTableCell>
              <NeTableCell :data-label="t('Status')"><NeBadge size="sm" kind="success" :text="t('OK')" /></NeTableCell>
            </NeTableRow>
            <NeTableRow>
              <NeTableCell :data-label="t('Metric')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon :icon="['fas', 'shuffle']" class="h-4 w-4 text-purple-400" aria-hidden="true" />
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ t('Resequencing — Reorders') }}</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Value')">
                <span :class="reseqReorders > 0 ? 'font-medium text-amber-600 dark:text-amber-400' : ''">{{ reseqReorders.toLocaleString() }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Status')"><NeBadge size="sm" :kind="reseqReorders > 0 ? 'warning' : 'success'" :text="reseqReorders > 0 ? t('Reordering') : t('OK')" /></NeTableCell>
            </NeTableRow>
            <NeTableRow>
              <NeTableCell :data-label="t('Metric')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon :icon="['fas', 'arrow-down']" class="h-4 w-4 text-purple-400" aria-hidden="true" />
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ t('Resequencing — Behind Drops') }}</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Value')">
                <span :class="reseqBehindDrops > 0 ? 'font-medium text-red-600 dark:text-red-400' : ''">{{ reseqBehindDrops.toLocaleString() }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Status')"><NeBadge size="sm" :kind="reseqBehindDrops > 0 ? 'error' : 'success'" :text="reseqBehindDrops > 0 ? t('Drops') : t('OK')" /></NeTableCell>
            </NeTableRow>
            <NeTableRow>
              <NeTableCell :data-label="t('Metric')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon :icon="['fas', 'hourglass-half']" class="h-4 w-4 text-purple-400" aria-hidden="true" />
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ t('Resequencing — Buffered') }}</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Value')">{{ reseqBuffered.toLocaleString() }}</NeTableCell>
              <NeTableCell :data-label="t('Status')"><NeBadge size="sm" :kind="reseqBuffered > 10 ? 'warning' : 'success'" :text="reseqBuffered > 10 ? t('Buffering') : t('OK')" /></NeTableCell>
            </NeTableRow>
            <NeTableRow v-if="ipsecAvailable">
              <NeTableCell :data-label="t('Metric')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon :icon="['fas', 'lock']" class="h-4 w-4 text-purple-400" aria-hidden="true" />
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ t('IPsec — Packets In / Out') }}</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Value')">{{ ipsecPacketsIn.toLocaleString() }} / {{ ipsecPacketsOut.toLocaleString() }}</NeTableCell>
              <NeTableCell :data-label="t('Status')"><NeBadge size="sm" :kind="ipsecStateBadge()" :text="ipsecStateLabel()" /></NeTableCell>
            </NeTableRow>
            <NeTableRow v-if="ipsecAvailable">
              <NeTableCell :data-label="t('Metric')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon :icon="['fas', 'lock']" class="h-4 w-4 text-purple-400" aria-hidden="true" />
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ t('IPsec — Bytes In / Out') }}</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Value')">{{ formatBytes(ipsecBytesIn) }} / {{ formatBytes(ipsecBytesOut) }}</NeTableCell>
              <NeTableCell :data-label="t('Status')"><NeBadge size="sm" kind="success" :text="t('OK')" /></NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- ======= PER-LINK HEALTH TABLE (Underlay WAN Links) ======= -->
      <div class="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50/50 to-white p-5 dark:border-emerald-800/50 dark:from-emerald-950/20 dark:to-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40">
              <font-awesome-icon :icon="['fas', 'network-wired']" class="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <div>
              <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Underlay WAN Link Health') }}</h4>
              <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('Per-link quality metrics from health checks') }}</p>
            </div>
          </div>
          <span class="text-xs text-gray-400 dark:text-gray-500">
            {{ t('Auto-refreshes every 5 seconds') }}
          </span>
        </div>

        <div v-if="linkHealthRows.length === 0" class="py-6 text-center">
          <font-awesome-icon
            :icon="['fas', 'heart-pulse']"
            class="mb-2 h-8 w-8 text-gray-300 dark:text-gray-600"
            aria-hidden="true"
          />
          <p class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('No link health data available. Ensure the bonding daemon is running and health checks are configured.') }}
          </p>
        </div>

        <NeTable v-else cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('Link') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('RTT (ms)') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Jitter (ms)') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Loss (%)') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('MOS') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Quality') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('SLA') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="row in linkHealthRows" :key="row.name">
              <NeTableCell :data-label="t('Link')">
                <div class="flex items-center gap-2">
                  <font-awesome-icon
                    :icon="['fas', 'network-wired']"
                    class="h-4 w-4 text-gray-400"
                    aria-hidden="true"
                  />
                  <div>
                    <span class="font-medium text-gray-900 dark:text-gray-100">{{ row.name }}</span>
                    <div v-if="linkDetails[row.name]" class="flex gap-2 text-xs text-gray-400 dark:text-gray-500">
                      <span v-if="linkDetails[row.name].device">{{ linkDetails[row.name].device }}</span>
                      <span v-if="linkDetails[row.name].speed_mbps">{{ linkDetails[row.name].speed_mbps >= 1000 ? `${linkDetails[row.name].speed_mbps / 1000}G` : `${linkDetails[row.name].speed_mbps}M` }}</span>
                      <span v-if="linkDetails[row.name].congested" class="text-amber-500">congested</span>
                    </div>
                  </div>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('RTT (ms)')">
                {{ row.rtt_ms.toFixed(1) }}
              </NeTableCell>
              <NeTableCell :data-label="t('Jitter (ms)')">
                {{ row.jitter_ms.toFixed(1) }}
              </NeTableCell>
              <NeTableCell :data-label="t('Loss (%)')">
                <span :class="row.loss_pct > 1 ? 'font-medium text-red-600 dark:text-red-400' : ''">
                  {{ row.loss_pct.toFixed(2) }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('MOS')">
                <span :class="mosColorClass(row.quality)">
                  {{ row.mos.toFixed(2) }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('Quality')">
                <span :class="qualityBadgeClass(row.quality)">
                  {{ row.quality }}
                </span>
              </NeTableCell>
              <NeTableCell :data-label="t('SLA')">
                <div class="flex items-center gap-1">
                  <font-awesome-icon
                    :icon="['fas', row.sla_met ? 'circle-check' : 'circle-xmark']"
                    :class="[
                      'h-5 w-5',
                      row.sla_met
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-red-600 dark:text-red-400'
                    ]"
                    aria-hidden="true"
                  />
                  <span>{{ row.sla_met ? t('Yes') : t('No') }}</span>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>
  </div>
</template>
