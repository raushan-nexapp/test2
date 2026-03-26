<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTabs } from '@/composables/useTabs'
import { useNsBonding } from '@/composables/useNsBonding'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import { Success, Delete } from '@/lib/tost'
import BondDrawer from '@/components/standalone/bond/bond_drawer.vue'
import BondQosTab from '@/components/standalone/bond/BondQosTab.vue'
import TunnelDrawer from '@/components/standalone/bond/TunnelDrawer.vue'
import SetupWizard from '@/components/standalone/bond/SetupWizard.vue'
import DeleteModal from '@/components/DeleteModal.vue'
import {
  NeHeading,
  NeTabs,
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
  NeTableCell
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { VNetworkGraph } from 'v-network-graph'
import 'v-network-graph/lib/style.css'
import type { Nodes, Edges, Layouts } from 'v-network-graph'

// ---- Types ----

import type { MeshStatus, ShortcutInfo } from '@/types/nsBonding'
import { REFRESH_INTERVALS } from '@/constants/nsBonding'

interface MemberItem {
  name: string
  interface: string
  ifname?: string
  gateway?: string
  port: string
  weight: string
  priority: string
  cost: string
  zone: string
  enabled: string
  section_type?: string
  dst_ip?: string
  link_type?: string
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const uciChangesStore = useUciPendingChangesStore()
const {
  getOverlayStatus,
  listMembers,
  deleteMember,
  listTunnels,
  deleteTunnel,
  editTunnel,
  testOverlayConnection,
  listPathMonitors,
  listSteeringPolicies,
  enableOverlay,
  disableOverlay,
  getAvailableInterfaces,
  getMeshStatus,
  getShortcuts,
  setMeshConfig,
  getTunnelList,
  applyConfig
} = useNsBonding()

// ---- Tabs ----

const { tabs, selectedTab } = useTabs([
  { name: 'tunnels', label: t('Overlay SDWAN Tunnel') },
  { name: 'members', label: t('Underlay Members') },
  { name: 'qos', label: t('QoS') }
])

// ---- Wizard ref + shortcut ----

const wizardRef = ref<InstanceType<typeof SetupWizard> | null>(null)

function scrollToWizardStep(key: string) {
  wizardRef.value?.expandStep(key)
  wizardRef.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ---- Guide counters (lightweight) ----

const monitorsCount = ref(0)
const policiesCount = ref(0)

async function fetchGuideCounts() {
  try {
    const [monRes, polRes] = await Promise.all([listPathMonitors(), listSteeringPolicies()])
    const monData = monRes?.result ?? monRes
    monitorsCount.value = Array.isArray(monData) ? monData.length : 0
    const polData = polRes?.result ?? polRes
    policiesCount.value = Array.isArray(polData) ? polData.length : 0
  } catch {
    // non-critical
  }
}

function handleGuideComplete() {
  fetchOverlay()
  fetchMembers()
  fetchGuideCounts()
  uciChangesStore.getChanges()
}

function handleGuideTabSwitch(tab: string) {
  selectedTab.value = tab
}

// ---- HA Status ----

const haConfigured = ref(false)
const haState = ref('')
const haRole = ref('')

async function fetchHaStatus() {
  try {
    const res = await ubusCall('ns.ha', 'status', {})
    const data = res?.data ?? res?.result ?? {}
    haConfigured.value = data.configured === true || data.enabled === true
    haState.value = data.state || ''
    haRole.value = data.role || ''
  } catch {
    haConfigured.value = false
  }
}

// ---- Overlay Config state ----

const loadingOverlay = ref(true)
const overlayError = ref({ title: '', description: '' })

const overlayHubIp = ref('')
const overlayTunMtu = ref('1400')
const overlayTunAddr = ref('')
const overlayFecMode = ref('off')
const overlayEnabled = ref('1')
const overlayRole = ref('')
const overlayWanMode = ref('single')
const overlayIpsecEnabled = ref('0')

// Overlay status info
const overlayIpsecState = ref<Record<string, any>>({})
const overlayTunnelState = ref<Record<string, any>>({})

// Tunnel details
interface TunnelDetail {
  tunnel_id: number
  tun_name: string
  tun_addr4: string
  state: string
  connected_links: number
  peer_addrs: Record<string, string>
  tx_data: number
  rx_data: number
  uptime: number
  connected_peers?: Array<{ overlay_ip: string; connected_links: number; links: Record<string, string>; wan_links?: Array<{ ip: string; status: string }>; wan_up?: number; wan_total?: number }>
}
const tunnelDetails = ref<TunnelDetail[]>([])
const tunnelCount = ref(0)
const daemonUptime = ref(0)

// Tunnel config management
interface TunnelConfigItem {
  name: string
  tunnel_id: string
  tun_name: string
  tun_addr4: string
  tun_mtu: string
  hub_ip?: string
  hub_overlay?: string
  peer_node_id?: string
  enabled: string
  is_legacy?: boolean
  metric?: string
  cost?: string
  xfrm_id?: string
}

// Tunnel health from get-tunnel-list
interface TunnelHealthInfo {
  device_exists: boolean
  device_up: boolean
  operstate: string
  active_routes: string[]
  route_count: number
}
// Unified tunnel row: config + runtime merged into single table row
interface UnifiedTunnelRow extends TunnelConfigItem {
  state?: string
  connected_links?: number
  peer_addrs?: Record<string, string>
  tx_data?: number
  rx_data?: number
  uptime?: number
  hasRuntime: boolean
  isPeerRow?: boolean
  health?: TunnelHealthInfo
}

const tunnelConfigs = ref<TunnelConfigItem[]>([])
const tunnelHealthMap = ref<Record<string, TunnelHealthInfo>>({})
const loadingTunnelConfigs = ref(false)
const showTunnelDrawer = ref(false)
const tunnelToEdit = ref<TunnelConfigItem | null>(null)
const showDeleteTunnelModal = ref(false)
const tunnelToDelete = ref<TunnelConfigItem | null>(null)

// ---- IPsec Status (read from overlay status for display) ----

const ipsecState = ref('unknown')
const ipsecAvailable = ref(false)
const ipsecIkeCipher = ref('')
const ipsecEspCipher = ref('')
const pskConfigured = ref(false)

// ---- Mesh Shortcuts state ----

const meshStatus = ref<MeshStatus | null>(null)
const meshShortcuts = ref<ShortcutInfo[]>([])
const showMeshConfig = ref(false)

async function fetchMeshData() {
  try {
    const [statusRes, shortcutsRes] = await Promise.all([getMeshStatus(), getShortcuts()])
    const mData = (statusRes?.result ?? statusRes) as any
    meshStatus.value = (mData && !mData.error) ? mData as MeshStatus : null
    const scData = shortcutsRes?.result ?? shortcutsRes
    meshShortcuts.value = Array.isArray(scData) ? scData : []
  } catch {
    // Graceful degradation — older routers without mesh RPCD methods won't break the page
  }
}

// ---- Per-row security panel visibility ----
const expandedSecurityRow = ref<string | null>(null)

function toggleSecurityRow(rowName: string) {
  expandedSecurityRow.value = expandedSecurityRow.value === rowName ? null : rowName
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    notificationsStore.createNotification({
      title: t('Copied'),
      description: t('Value copied to clipboard.'),
      kind: 'success'
    })
  } catch {
    // Fallback for non-HTTPS
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
}

// ---- Overlay Enable/Disable Toggle (mandatory encryption) ----

const togglingIpsec = ref(false)

// Overlay is operational only when IPsec is established (mandatory encryption)
function overlayOperational(): boolean {
  return ipsecState.value === 'established'
}

// Encryption badge — always shows static "IPsec" label (it's the method, not the state).
// Color indicates health: green=established, red=no PSK, gray=everything else.
function encryptionBadge(): { state: string; label: string; kind: 'success' | 'warning' | 'error' | 'secondary' } {
  if (overlayEnabled.value !== '1') {
    return { state: 'disabled', label: t('Disabled'), kind: 'secondary' }
  }
  if (!pskConfigured.value) {
    return { state: 'no_psk', label: t('PSK Required'), kind: 'error' }
  }
  if (ipsecState.value === 'established') {
    return { state: 'active', label: t('IPsec Active'), kind: 'success' }
  }
  if (ipsecState.value === 'connecting' || ipsecState.value === 'ike_only') {
    return { state: 'connecting', label: t('IPsec Connecting'), kind: 'warning' }
  }
  return { state: 'inactive', label: t('IPsec Down'), kind: 'secondary' }
}

const isPolling = ref(false)
async function pollOverlayStatus() {
  if (isPolling.value) return
  isPolling.value = true
  try {
    const maxAttempts = 15
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(resolve => setTimeout(resolve, 1000))
      await fetchOverlay(true)
      if (ipsecState.value === 'established' || ipsecState.value === 'down' || ipsecState.value === 'error') {
        break
      }
    }
  } finally {
    isPolling.value = false
  }
}

async function toggleOverlay() {
  togglingIpsec.value = true
  try {
    if (overlayOperational()) {
      const res = await disableOverlay()
      if (res?.error) {
        overlayError.value = { title: t('Error'), description: typeof res.error === 'string' ? res.error : res.error.message }
        return
      }
      notificationsStore.createNotification({
        title: t('Overlay Disabled'),
        description: t('The encrypted overlay tunnel has been disabled.'),
        kind: 'warning'
      })
    } else {
      if (!pskConfigured.value) {
        overlayError.value = {
          title: t('Configuration Required'),
          description: t('Please configure a Pre-Shared Key (PSK) before enabling the overlay tunnel.')
        }
        return
      }
      const res = await enableOverlay()
      if (res?.error) {
        overlayError.value = { title: t('Error'), description: typeof res.error === 'string' ? res.error : res.error.message }
        return
      }
      notificationsStore.createNotification({
        title: t('Overlay Enabling'),
        description: t('The encrypted overlay tunnel is being established.'),
        kind: 'success'
      })
    }
    // Poll for state change instead of fixed delay
    await pollOverlayStatus()
  } catch (err: any) {
    overlayError.value = { title: t('Error'), description: err?.message || t('Failed to toggle overlay.') }
  } finally {
    togglingIpsec.value = false
  }
}

// ---- Tunnel Active Edit Protection ----

const showEditWarning = ref(false)
const pendingEditAction = ref<'overlay' | 'tunnel'>('overlay')
const pendingTunnelToEdit = ref<TunnelConfigItem | null>(null)

function isTunnelActive(): boolean {
  return ipsecState.value === 'established'
}

function confirmEditAnyway() {
  showEditWarning.value = false
  tunnelToEdit.value = pendingTunnelToEdit.value
  showTunnelDrawer.value = true
  pendingTunnelToEdit.value = null
}

async function disableThenEdit() {
  togglingIpsec.value = true
  try {
    const res = await disableOverlay()
    if (res?.error) {
      overlayError.value = { title: t('Error'), description: typeof res.error === 'string' ? res.error : res.error.message }
      showEditWarning.value = false
      return
    }
    notificationsStore.createNotification({
      title: t('Overlay Disabled'),
      description: t('Tunnel disabled. You can now safely make changes.'),
      kind: 'warning'
    })
    await fetchOverlay()
    showEditWarning.value = false
    tunnelToEdit.value = pendingTunnelToEdit.value
    showTunnelDrawer.value = true
    pendingTunnelToEdit.value = null
  } catch (err: any) {
    overlayError.value = { title: t('Error'), description: err?.message || t('Failed to disable tunnel.') }
    showEditWarning.value = false
  } finally {
    togglingIpsec.value = false
  }
}

// ---- Per-tunnel Connection Test (popup) ----

const testingConnection = ref(false)
const testResult = ref<{ success: boolean; rtt?: string; target?: string; error?: string; packets_sent?: string; packets_received?: string; packet_loss?: string; rtt_min?: string; rtt_max?: string } | null>(null)
const showTestModal = ref(false)
const testTunnelName = ref('')

function ipsecStateBadge() {
  switch (ipsecState.value) {
    case 'established': return 'success' as const
    case 'connecting': return 'warning' as const
    case 'down': case 'error': return 'error' as const
    case 'not_configured': case 'disabled': return 'secondary' as const
    default: return 'secondary' as const
  }
}

function ipsecStateLabel(): string {
  switch (ipsecState.value) {
    case 'established': return t('IPSec')
    case 'connecting': return t('Connecting')
    case 'down': case 'error': return t('Disconnected')
    case 'not_configured': case 'disabled': return t('Not Active')
    case 'unknown': return t('Not Active')
    default: return ipsecState.value || t('Unknown')
  }
}

function fecModeLabel(): string {
  switch (overlayFecMode.value) {
    case 'off': return 'Off'
    case 'fixed': return 'Fixed'
    case 'adaptive': return 'Adaptive'
    default: return overlayFecMode.value || 'Off'
  }
}

function formatUptime(seconds: number): string {
  if (seconds <= 0) return '--'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m ${s}s`
  return `${m}m ${s}s`
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + units[i]
}

// ---- Members state ----

const loadingMembers = ref(true)
const membersError = ref({ title: '', description: '' })
const members = ref<MemberItem[]>([])
const showMemberDrawer = ref(false)
const memberToEdit = ref<MemberItem | null>(null)

// Delete member state
const showDeleteModal = ref(false)
const memberToDelete = ref<MemberItem | null>(null)

// Available interfaces for dropdown
interface AvailableInterface {
  name: string
  device: string
  proto: string
  ipaddr?: string
}
const availableInterfaces = ref<AvailableInterface[]>([])

// ---- Data fetching: Overlay Config ----

async function fetchOverlay(silent = false) {
  if (!silent) loadingOverlay.value = true
  overlayError.value = { title: '', description: '' }

  try {
    const res = await getOverlayStatus()
    const data = (res?.result ?? res) as any

    if (!data) return

    // Populate config fields
    const cfg = data.config || {}
    overlayEnabled.value = cfg.enabled || '1'
    overlayRole.value = cfg.role || ''
    overlayHubIp.value = cfg.hub_ip || ''
    overlayTunAddr.value = cfg.tun_addr4 || ''
    overlayTunMtu.value = cfg.tun_mtu || '1400'
    overlayFecMode.value = cfg.fec_mode || 'off'
    overlayIpsecEnabled.value = cfg.ipsec_enabled || '0'
    overlayWanMode.value = cfg.wan_mode || 'single'

    // Status info
    overlayIpsecState.value = data.ipsec || {}
    overlayTunnelState.value = data.tunnels || {}

    // Tunnel details
    tunnelCount.value = typeof data.tunnels === 'number' ? data.tunnels : 0
    tunnelDetails.value = Array.isArray(data.tunnel_details) ? data.tunnel_details : []
    daemonUptime.value = data.uptime || 0

    // IPsec state from overlay status
    if (data.ipsec && typeof data.ipsec === 'object') {
      ipsecAvailable.value = true
      ipsecState.value = data.ipsec.state || 'unknown'
      ipsecIkeCipher.value = data.ipsec.ike_cipher || ''
      ipsecEspCipher.value = data.ipsec.esp_cipher || ''
    } else {
      ipsecAvailable.value = false
      ipsecState.value = 'unknown'
      ipsecIkeCipher.value = ''
      ipsecEspCipher.value = ''
    }

    // PSK status from config
    pskConfigured.value = cfg.psk_configured === '1'

    // Fetch mesh data alongside overlay (non-blocking)
    fetchMeshData()
  } catch (err: any) {
    overlayError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to load overlay configuration.')
    }
  } finally {
    loadingOverlay.value = false
  }
}

async function handleOverlaySaved() {
  await fetchOverlay()
  await uciChangesStore.getChanges()
}

// ---- Connection Test ----

function openTestConnectionModal(tunnel?: { name: string } | UnifiedTunnelRow) {
  testTunnelName.value = tunnel?.name || 'overlay'
  testResult.value = null
  showTestModal.value = true
  runConnectionTest()
}

async function runConnectionTest() {
  testingConnection.value = true
  testResult.value = null

  try {
    const res = await testOverlayConnection()
    const data = (res?.result ?? res) as any

    if (data?.success) {
      testResult.value = {
        success: true,
        target: data.target || '',
        rtt: data.stats?.rtt_avg || '',
        packets_sent: data.stats?.packets_sent || '',
        packets_received: data.stats?.packets_received || '',
        packet_loss: data.stats?.packet_loss || '',
        rtt_min: data.stats?.rtt_min || '',
        rtt_max: data.stats?.rtt_max || ''
      }
    } else {
      testResult.value = {
        success: false,
        target: data?.target || '',
        error: data?.error || t('Connection failed')
      }
    }
  } catch (err: any) {
    testResult.value = {
      success: false,
      error: err?.message || t('Test failed')
    }
  } finally {
    testingConnection.value = false
  }
}

// ---- Data fetching: Members ----

async function fetchMembers() {
  loadingMembers.value = true
  membersError.value = { title: '', description: '' }

  try {
    const res = await listMembers()
    const data = res?.result ?? res

    if (Array.isArray(data)) {
      members.value = data.map((item: any) => ({
        ...item,
        interface: item.ifname || item.interface || '',
        priority: item.priority || '10',
        cost: item.cost || '0',
        zone: item.zone || 'underlay'
      }))
    } else if (data && typeof data === 'object') {
      members.value = Object.entries(data).map(([name, val]: [string, any]) => ({
        name,
        ...val,
        interface: val.ifname || val.interface || '',
        priority: val.priority || '10',
        cost: val.cost || '0',
        zone: val.zone || 'underlay'
      }))
    } else {
      members.value = []
    }
  } catch (err: any) {
    membersError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to load members.')
    }
  } finally {
    loadingMembers.value = false
  }
}

// ---- Member CRUD actions ----

function openAddMemberDrawer() {
  memberToEdit.value = null
  showMemberDrawer.value = true
}

function openEditMemberDrawer(member: MemberItem) {
  memberToEdit.value = { ...member }
  showMemberDrawer.value = true
}

function closeMemberDrawer() {
  showMemberDrawer.value = false
  memberToEdit.value = null
}

function openDeleteMemberModal(member: MemberItem) {
  memberToDelete.value = member
  showDeleteModal.value = true
}

async function doDeleteMember(): Promise<void> {
  if (!memberToDelete.value) return

  const res = await deleteMember(memberToDelete.value.name)

  if (res?.error) {
    const errMsg = typeof res.error === 'string' ? res.error : res.error.message || 'delete_failed'
    throw new Error(errMsg === 'member_in_use' ? 'Cannot delete: member is referenced by path monitors.' : errMsg)
  }

  notificationsStore.createNotification({
    title: Success,
    description: Delete,
    kind: 'success'
  })
}

function handleDeleteModalClose() {
  showDeleteModal.value = false
  memberToDelete.value = null
}

async function handleMemberSaved() {
  closeMemberDrawer()
  await fetchMembers()
  await uciChangesStore.getChanges()
}

async function handleDeleteReload() {
  memberToDelete.value = null
  await fetchMembers()
  await uciChangesStore.getChanges()
}

// ---- Data fetching: Tunnel Configs ----

async function fetchTunnelConfigs() {
  loadingTunnelConfigs.value = true
  try {
    const [tunnelRes, healthRes] = await Promise.all([listTunnels(), getTunnelList()])
    const data = tunnelRes?.result ?? tunnelRes
    tunnelConfigs.value = Array.isArray(data) ? data : []

    // Build health map from get-tunnel-list response
    const healthData = (healthRes?.result ?? healthRes) as any
    if (healthData?.tunnels && Array.isArray(healthData.tunnels)) {
      const hMap: Record<string, TunnelHealthInfo> = {}
      for (const t of healthData.tunnels) {
        hMap[String(t.tunnel_id)] = t.health
      }
      tunnelHealthMap.value = hMap
    }
  } catch {
    tunnelConfigs.value = []
  } finally {
    loadingTunnelConfigs.value = false
  }
}

// ---- Unified tunnel rows: merge config + runtime by tunnel_id ----

const unifiedTunnels = computed<UnifiedTunnelRow[]>(() => {
  const runtimeMap = new Map<string, TunnelDetail>()
  for (const td of tunnelDetails.value) {
    runtimeMap.set(String(td.tunnel_id), td)
  }

  const rows: UnifiedTunnelRow[] = []
  for (const tc of tunnelConfigs.value) {
    const runtime = runtimeMap.get(String(tc.tunnel_id))
    const health = tunnelHealthMap.value[String(tc.tunnel_id)]
    rows.push({
      ...tc,
      state: runtime?.state,
      connected_links: runtime?.connected_links,
      peer_addrs: runtime?.peer_addrs,
      tx_data: runtime?.tx_data,
      rx_data: runtime?.rx_data,
      uptime: runtime?.uptime,
      hasRuntime: !!runtime,
      health,
    })
  }
  return rows
})

// Hub only: connected spoke peers (separate table, auto-refreshed)
interface ConnectedPeer {
  overlay_ip: string
  connected_links: number
  links: Record<string, string>
  tunnel_name: string
  hub_ip: string
  wan_links?: Array<{ ip: string; status: string }>
  wan_up?: number
  wan_total?: number
}
const connectedPeers = computed<ConnectedPeer[]>(() => {
  if (overlayRole.value !== 'hub') return []
  const peers: ConnectedPeer[] = []
  for (const td of tunnelDetails.value) {
    if (td.connected_peers) {
      for (const peer of td.connected_peers) {
        peers.push({
          overlay_ip: peer.overlay_ip,
          connected_links: peer.connected_links,
          links: peer.links,
          tunnel_name: td.tun_name,
          hub_ip: td.tun_addr4?.split('/')[0] || '',
          wan_links: peer.wan_links,
          wan_up: peer.wan_up,
          wan_total: peer.wan_total,
        })
      }
    }
  }
  return peers
})

// Dynamic topology detection based on role, peers, and mesh status
const detectedTopology = computed(() => {
  if (!overlayRole.value) return '--'
  if (tunnelConfigs.value.length === 0 && tunnelDetails.value.length === 0) return t('Not configured')
  if (meshStatus.value?.mesh_enabled) return t('Full Mesh (ADVPN)')
  if (overlayRole.value === 'hub') {
    const spokeCount = connectedPeers.value.length
    if (spokeCount > 1) return t('Hub & Spoke') + ` (${spokeCount})`
    if (spokeCount === 1) return t('Hub & Spoke')
    return t('Hub (waiting)')
  }
  // Spoke
  const activeTunnels = tunnelDetails.value.filter(td => td.state === 'connected').length
  if (tunnelConfigs.value.length > 1) return t('Multi-hub Spoke')
  if (activeTunnels > 0) return t('Site-to-Site')
  return t('Spoke (connecting)')
})

// ---- Mesh Topology Computeds (v-network-graph) ----

const meshNodes = computed<Nodes>(() => {
  if (!meshStatus.value) return {}
  const nodes: Nodes = { hub: { name: 'Hub' } }
  for (const spoke of meshStatus.value.spoke_registry) {
    const key = spoke.overlay_ip.replace(/\./g, '_')
    nodes[key] = { name: spoke.overlay_ip }
  }
  if (overlayRole.value === 'spoke' && overlayTunAddr.value) {
    const selfKey = overlayTunAddr.value.replace(/\//g, '').replace(/\./g, '_') + '_self'
    if (!nodes[selfKey]) {
      nodes[selfKey] = { name: overlayTunAddr.value.split('/')[0] + ' (me)' }
    }
  }
  return nodes
})

const meshEdges = computed<Edges>(() => {
  if (!meshStatus.value) return {}
  const edges: Edges = {}
  for (const spoke of meshStatus.value.spoke_registry) {
    const key = spoke.overlay_ip.replace(/\./g, '_')
    edges[`hub_${key}`] = { source: 'hub', target: key }
  }
  for (const sc of meshStatus.value.shortcuts) {
    const peerKey = sc.peer_overlay.replace(/\./g, '_')
    if (meshNodes.value[peerKey]) {
      let localKey = 'hub'
      if (overlayRole.value === 'spoke' && overlayTunAddr.value) {
        const selfIp = overlayTunAddr.value.split('/')[0] ?? ''
        localKey = selfIp.replace(/\./g, '_')
        if (!meshNodes.value[localKey]) localKey = 'hub'
      }
      const prefix = sc.type === 'direct' ? 'sc_direct_' : 'sc_relay_'
      edges[`${prefix}${sc.id}`] = { source: localKey, target: peerKey }
    }
  }
  return edges
})

const meshLayouts = computed<Layouts>(() => {
  if (!meshStatus.value) return { nodes: {} }
  const spokes = meshStatus.value.spoke_registry
  const count = spokes.length
  const layouts: Layouts = { nodes: { hub: { x: 0, y: 0 } } }
  if (count === 0) return layouts
  const radius = 120
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count - Math.PI / 2
    const spoke = spokes[i]
    if (!spoke) continue
    const key = spoke.overlay_ip.replace(/\./g, '_')
    layouts.nodes[key] = {
      x: Math.round(radius * Math.cos(angle)),
      y: Math.round(radius * Math.sin(angle))
    }
  }
  return layouts
})

const meshGraphConfigs = computed(() => {
  const directEdgeIds = new Set<string>()
  const relayEdgeIds = new Set<string>()
  if (meshStatus.value) {
    for (const sc of meshStatus.value.shortcuts) {
      if (sc.type === 'direct') directEdgeIds.add(`sc_direct_${sc.id}`)
      else relayEdgeIds.add(`sc_relay_${sc.id}`)
    }
  }
  return {
    node: {
      normal: {
        type: 'circle' as const,
        radius: 20,
        color: (node: Record<string, any>) => node.name === 'Hub' ? '#3b82f6' : '#22c55e'
      },
      hover: { radius: 22 },
      label: { visible: true, fontSize: 11, color: '#374151' }
    },
    edge: {
      normal: {
        width: () => 2,
        color: (edge: Record<string, any>) => {
          if (edge.source !== 'hub' && edge.target !== 'hub') {
            return directEdgeIds.size > 0 ? '#22c55e' : '#f59e0b'
          }
          return '#94a3b8'
        },
        dasharray: (edge: Record<string, any>) =>
          edge.source !== 'hub' && edge.target !== 'hub' ? '6 3' : ''
      },
      hover: { width: 3 },
      marker: { target: { type: 'none' as const } }
    },
    view: { fitContentMargin: 30 }
  }
})

// ---- Tunnel CRUD actions ----

function openAddTunnelDrawer() {
  tunnelToEdit.value = null
  showTunnelDrawer.value = true
}

// Edit tunnel with protection — all tunnels open TunnelDrawer (unified form)
function handleEditTunnel(tunnel: TunnelConfigItem) {
  if (isTunnelActive()) {
    pendingEditAction.value = 'tunnel'
    pendingTunnelToEdit.value = { ...tunnel }
    showEditWarning.value = true
    return
  }
  tunnelToEdit.value = { ...tunnel }
  showTunnelDrawer.value = true
}

// Toggle tunnel enable/disable
async function handleToggleTunnel(tunnel: TunnelConfigItem) {
  const newEnabled = tunnel.enabled === '1' ? '0' : '1'
  try {
    await editTunnel(tunnel.name, { enabled: newEnabled })
    await fetchTunnelConfigs()
    notificationsStore.createNotification({
      title: newEnabled === '1' ? t('Tunnel Enabled') : t('Tunnel Disabled'),
      description: `${t('Tunnel')} "${tunnel.name}" ${newEnabled === '1' ? t('has been enabled.') : t('has been disabled.')}`,
      kind: 'info'
    })
  } catch (err: any) {
    overlayError.value = { title: t('Error'), description: err?.message || t('Failed to toggle tunnel.') }
  }
}

function closeTunnelDrawer() {
  showTunnelDrawer.value = false
  tunnelToEdit.value = null
}

function openDeleteTunnelModal(tunnel: TunnelConfigItem) {
  tunnelToDelete.value = tunnel
  showDeleteTunnelModal.value = true
}

async function doDeleteTunnel(): Promise<void> {
  if (!tunnelToDelete.value) return

  const res = await deleteTunnel(tunnelToDelete.value.name)

  if (res?.error) {
    const errMsg = typeof res.error === 'string'
      ? res.error
      : res.error.message
    throw new Error(errMsg)
  }

  notificationsStore.createNotification({
    title: Success,
    description: Delete,
    kind: 'success'
  })
}

function handleDeleteTunnelModalClose() {
  showDeleteTunnelModal.value = false
  tunnelToDelete.value = null
}

async function handleTunnelSaved() {
  closeTunnelDrawer()
  await fetchTunnelConfigs()
  await fetchOverlay()
  await uciChangesStore.getChanges()
}

async function handleDeleteTunnelReload() {
  tunnelToDelete.value = null
  await fetchTunnelConfigs()
  await fetchOverlay()
  await uciChangesStore.getChanges()
}

// ---- Tab switch: re-fetch data when switching tabs ----

watch(selectedTab, (tab) => {
  testResult.value = null
  if (tab === 'members') {
    membersError.value = { title: '', description: '' }
    fetchMembers()
  } else if (tab === 'tunnels') {
    overlayError.value = { title: '', description: '' }
    fetchOverlay()
    fetchTunnelConfigs()
  }
})

// ---- Apply Config ----

const applyingConfig = ref(false)

async function handleApplyConfig() {
  applyingConfig.value = true
  try {
    await applyConfig()
    notificationsStore.createNotification({
      id: 'apply-config-success',
      kind: 'success',
      title: t('Configuration applied — service restarting')
    })
    // Re-fetch overlay status after restart delay
    setTimeout(() => fetchOverlay(), 3000)
  } catch {
    notificationsStore.createNotification({
      id: 'apply-config-error',
      kind: 'error',
      title: t('Error applying configuration')
    })
  } finally {
    applyingConfig.value = false
  }
}

// ---- Lifecycle ----

async function fetchAvailableInterfaces() {
  try {
    const res = await getAvailableInterfaces()
    const data = res?.result ?? res
    if (Array.isArray(data)) {
      availableInterfaces.value = data as unknown as AvailableInterface[]
    }
  } catch {
    // non-critical — interface dropdown will fall back to text input
  }
}

let refreshTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  fetchOverlay()
  fetchMembers()
  fetchTunnelConfigs()
  fetchGuideCounts()
  fetchAvailableInterfaces()
  fetchHaStatus()
  // Auto-refresh overlay status every 10s for live traffic, peers, uptime
  // silent=true skips the loading skeleton so data updates seamlessly
  refreshTimer = setInterval(() => fetchOverlay(true), REFRESH_INTERVALS.overlay)
})

onUnmounted(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
})
</script>

<template>
  <NeHeading tag="h3" class="mb-2">{{ t('SD-WAN Fabric') }}</NeHeading>
  <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
    {{ t('Configure your SD-WAN bonding tunnel overlay settings and WAN link members.') }}
  </p>

  <!-- Setup Wizard (accordion wizard) -->
  <SetupWizard
    ref="wizardRef"
    :tunnel-configured="!!(overlayHubIp && overlayTunAddr && overlayRole)"
    :members-count="members.length"
    :monitors-count="monitorsCount"
    :policies-count="policiesCount"
    :tunnel-count="tunnelConfigs.length"
    class="mb-6"
    @switch-tab="handleGuideTabSwitch"
    @complete="handleGuideComplete"
  />

  <!-- HA Status Banner -->
  <div v-if="haConfigured" class="mb-4 flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 dark:border-green-800 dark:bg-green-900/20">
    <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="text-green-600 dark:text-green-400" />
    <span class="text-sm font-medium text-green-800 dark:text-green-300">
      {{ t('High Availability') }}:
      <NeBadge
        :kind="haState === 'master' ? 'success' : haState === 'backup' ? 'info' : 'warning'"
        :text="haState || 'unknown'"
        class="ml-1"
      />
      <NeBadge
        :kind="'secondary'"
        :text="haRole || 'unknown'"
        class="ml-1"
      />
    </span>
    <router-link
      to="/network/ha/ns-ha"
      class="ml-auto text-sm text-green-700 underline hover:text-green-900 dark:text-green-400"
    >
      {{ t('Manage HA') }}
    </router-link>
  </div>

  <!-- Apply Config button -->
  <div class="mb-4 flex justify-end">
    <NeButton
      kind="primary"
      :loading="applyingConfig"
      :disabled="applyingConfig"
      @click="handleApplyConfig"
    >
      <template #prefix>
        <FontAwesomeIcon :icon="['fas', 'rotate']" />
      </template>
      {{ t('Apply & Restart') }}
    </NeButton>
  </div>

  <NeTabs
    :selected="selectedTab"
    :sr-select-tab-label="t('ne_tabs.select_a_tab')"
    :sr-tabs-label="t('ne_tabs.tabs')"
    :tabs="tabs"
    class="mb-8"
    @select-tab="selectedTab = $event"
  />

  <!-- ============================= -->
  <!-- UNDERLAY MEMBERS TAB          -->
  <!-- ============================= -->
  <div v-if="selectedTab === 'members'" class="space-y-6">
    <NeInlineNotification
      v-if="membersError.title"
      kind="error"
      :title="membersError.title"
      :description="membersError.description"
    />

    <NeInlineNotification
      v-if="overlayWanMode === 'mpls_internet'"
      kind="info"
      :title="t('MPLS + Internet Mode')"
      :description="t('Tag each member as MPLS or Internet using the Link Type field. Private traffic routes via the MPLS tunnel; internet traffic can break out locally. Configure traffic steering rules in Application-Aware Routing.')"
      class="mb-2"
    />

    <NeSkeleton v-if="loadingMembers" :lines="8" size="lg" />

    <template v-else>
      <div class="flex items-center justify-between">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ t('Configure WAN link members that participate in the bonding tunnel. Each member uses a separate UDP port.') }}
        </p>
        <NeButton kind="secondary" @click="openAddMemberDrawer">
          <template #prefix>
            <font-awesome-icon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('Add Member') }}
        </NeButton>
      </div>

      <NeEmptyState
        v-if="members.length === 0"
        :title="t('No members configured')"
        :icon="['fas', 'network-wired']"
      >
        <NeButton kind="secondary" @click="openAddMemberDrawer">
          <template #prefix>
            <font-awesome-icon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('Add Member') }}
        </NeButton>
      </NeEmptyState>

      <NeTable v-else cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Interface') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Gateway') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Port') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Hub Dst IP') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Weight') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Priority') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Zone') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow
            v-for="member in members"
            :key="member.name"
            :class="{ 'opacity-50': member.enabled !== '1' }"
          >
            <NeTableCell :data-label="t('Name')">
              <div class="flex items-center gap-2">
                <font-awesome-icon
                  :icon="['fas', 'network-wired']"
                  class="h-3.5 w-3.5 text-gray-400"
                  aria-hidden="true"
                />
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ member.name }}</span>
                <NeBadge v-if="member.link_type === 'mpls'" size="xs" kind="success" text="MPLS" class="ml-1.5" />
                <NeBadge v-else-if="member.link_type === 'internet'" size="xs" kind="primary" text="Internet" class="ml-1.5" />
              </div>
            </NeTableCell>
            <NeTableCell :data-label="t('Interface')">
              <code class="text-xs">{{ member.interface }}</code>
            </NeTableCell>
            <NeTableCell :data-label="t('Gateway')">
              {{ member.gateway || '--' }}
            </NeTableCell>
            <NeTableCell :data-label="t('Port')">{{ member.port }}</NeTableCell>
            <NeTableCell :data-label="t('Hub Dst IP')">
              <code v-if="member.dst_ip" class="text-xs">{{ member.dst_ip }}</code>
              <span v-else class="text-xs text-gray-400">--</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Weight')">
              <NeBadge v-if="member.weight === '0'" size="sm" kind="warning" :text="t('Standby')" />
              <template v-else>{{ member.weight }}</template>
            </NeTableCell>
            <NeTableCell :data-label="t('Priority')">{{ member.priority }}</NeTableCell>
            <NeTableCell :data-label="t('Zone')">
              <NeBadge
                size="sm"
                :kind="member.zone === 'overlay' ? 'primary' : 'secondary'"
                :text="member.zone"
              />
            </NeTableCell>
            <NeTableCell :data-label="t('Status')">
              <NeBadge
                size="sm"
                :kind="member.enabled === '1' ? 'success' : 'secondary'"
                :text="member.enabled === '1' ? t('Enabled') : t('Disabled')"
              />
            </NeTableCell>
            <NeTableCell :data-label="t('Actions')">
              <div class="flex gap-2">
                <NeButton kind="tertiary" size="lg" @click="openEditMemberDrawer(member)">
                  <template #prefix>
                    <font-awesome-icon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                  </template>
                  {{ t('common.edit') }}
                </NeButton>
                <NeButton kind="tertiary" size="lg" @click="openDeleteMemberModal(member)">
                  <template #prefix>
                    <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4" aria-hidden="true" />
                  </template>
                  {{ t('common.delete') }}
                </NeButton>
                <NeButton kind="tertiary" size="lg" :title="t('Open in Setup Wizard')" @click="scrollToWizardStep('members')">
                  <template #prefix>
                    <font-awesome-icon :icon="['fas', 'wand-magic-sparkles']" class="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  </template>
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </template>
  </div>

  <!-- ============================= -->
  <!-- TUNNELS TAB                   -->
  <!-- ============================= -->
  <div v-if="selectedTab === 'tunnels'" class="space-y-6">

    <NeInlineNotification
      v-if="ipsecState === 'established' && tunnelDetails.some(td => td.state !== 'connected')"
      kind="info"
      :title="t('IPsec active but some tunnels disconnected')"
      :description="t('IPsec encryption is established but one or more bonding tunnels have no connected WAN links. Check WAN member status on the Members tab.')"
    />

    <!-- Configuration method selector (shown when no tunnel exists yet) -->
    <div v-if="!overlayOperational() && unifiedTunnels.length === 0 && !loadingOverlay" class="mb-2">
      <h3 class="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Choose Configuration Method') }}</h3>
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <!-- Option 1: Setup Wizard -->
        <button
          type="button"
          class="rounded-lg border-2 border-primary-200 bg-primary-50 p-4 text-left transition-colors hover:border-primary-400 dark:border-primary-800 dark:bg-primary-900/20 dark:hover:border-primary-600"
          @click="scrollToWizardStep('tunnel')"
        >
          <FontAwesomeIcon :icon="['fas', 'wand-magic-sparkles']" class="mb-2 h-6 w-6 text-primary-500" />
          <div class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Setup Wizard') }}</div>
          <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {{ t('Guided step-by-step: topology, overlay, members, SLA — recommended for first setup') }}
          </div>
        </button>
        <!-- Option 2: Manual Tunnel -->
        <button
          type="button"
          class="rounded-lg border-2 border-gray-200 bg-white p-4 text-left transition-colors hover:border-gray-400 dark:border-gray-700 dark:bg-gray-900 dark:hover:border-gray-500"
          @click="openAddTunnelDrawer()"
        >
          <FontAwesomeIcon :icon="['fas', 'plus-circle']" class="mb-2 h-6 w-6 text-gray-400" />
          <div class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Add Tunnel Manually') }}</div>
          <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {{ t('Direct configuration — for advanced users or adding extra tunnels to existing overlay') }}
          </div>
        </button>
      </div>
    </div>

    <!-- Summary cards -->
    <div v-if="!loadingOverlay" class="grid grid-cols-2 gap-4 md:grid-cols-5">
      <!-- IPSec Status -->
      <div class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
        <span class="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ t('Encryption') }}</span>
        <div class="mt-1 flex items-center gap-2">
          <FontAwesomeIcon
            :icon="['fas', encryptionBadge().state === 'active' ? 'lock' : 'shield-halved']"
            class="h-5 w-5"
            :class="{
              'text-green-500': encryptionBadge().state === 'active',
              'text-yellow-500': encryptionBadge().state === 'connecting',
              'text-gray-400': encryptionBadge().state === 'waiting' || encryptionBadge().state === 'disabled' || encryptionBadge().state === 'inactive',
              'text-red-500': encryptionBadge().state === 'no_psk'
            }"
          />
          <NeBadge :kind="encryptionBadge().kind" :text="encryptionBadge().label" />
        </div>
      </div>
      <!-- Topology -->
      <div class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
        <span class="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ t('Topology') }}</span>
        <p class="mt-1 text-lg font-bold capitalize text-gray-900 dark:text-gray-100">
          {{ overlayRole === 'hub' ? t('Hub') : overlayRole === 'spoke' ? t('Spoke') : '--' }}
        </p>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          {{ detectedTopology }}
        </p>
        <NeBadge v-if="overlayWanMode === 'dual_active'" size="xs" kind="primary" :text="t('Dual WAN (Active/Active)')" class="mt-1" />
        <NeBadge v-else-if="overlayWanMode === 'dual_standby'" size="xs" kind="warning" :text="t('Dual WAN (Active/Standby)')" class="mt-1" />
        <NeBadge v-else-if="overlayWanMode === 'mpls_internet'" size="xs" kind="success" :text="t('MPLS + Internet')" class="mt-1" />
      </div>
      <!-- Connected Tunnels / Peers -->
      <div class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
        <span class="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ overlayRole === 'hub' ? t('Peers') : t('Connected') }}</span>
        <p v-if="overlayRole === 'hub'" class="mt-1 text-2xl font-bold" :class="ipsecState === 'established' ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'">
          {{ ipsecState === 'established' ? tunnelDetails.reduce((sum, td) => sum + (td.connected_peers?.length ?? 0), 0) : 0 }}
          <span class="text-sm font-normal text-gray-400">{{ t('spokes') }}</span>
        </p>
        <p v-else class="mt-1 text-2xl font-bold" :class="ipsecState === 'established' ? 'text-green-600 dark:text-green-400' : 'text-gray-400 dark:text-gray-500'">
          {{ ipsecState === 'established' ? tunnelDetails.filter(td => td.state === 'connected').length : 0 }}
          <span class="text-sm font-normal text-gray-400">/ {{ tunnelCount }}</span>
        </p>
      </div>
      <!-- WAN Links -->
      <div class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
        <span class="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ t('WAN Links') }}</span>
        <p class="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-100">
          <span class="text-green-600 dark:text-green-400">{{ members.filter(m => m.enabled === '1').length }}</span>
          <span class="text-sm font-normal text-gray-400">/ {{ members.length }}</span>
        </p>
      </div>
      <!-- SDWAN Engine Uptime -->
      <div class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
        <div class="flex items-center gap-1.5">
          <span class="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ t('SDWAN Engine Uptime') }}</span>
          <span v-if="daemonUptime > 0" class="relative flex h-2 w-2">
            <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
            <span class="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
          </span>
        </div>
        <p class="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-100">{{ formatUptime(daemonUptime) }}</p>
      </div>
    </div>

    <!-- Overlay error notification -->
    <NeInlineNotification
      v-if="overlayError.title"
      kind="error"
      :title="overlayError.title"
      :description="overlayError.description"
    />

    <!-- ============================================= -->
    <!-- SECTION 1: HUB / SITE-TO-SITE CONFIGURATION -->
    <!-- ============================================= -->
    <div class="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
      <!-- Section header -->
      <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
        <div class="flex items-center gap-2.5">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-900/30">
            <FontAwesomeIcon :icon="['fas', 'server']" class="h-4 w-4 text-indigo-500" />
          </div>
          <div>
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {{ overlayRole === 'hub' ? t('Hub Configuration') : t('Site-to-Site Tunnel') }}
            </h4>
            <p class="text-xs text-gray-400 dark:text-gray-500">
              {{ overlayRole === 'hub' ? t('Local hub endpoint — accepts incoming spoke connections') : t('Outbound tunnel connecting to the hub') }}
            </p>
          </div>
          <NeBadge v-if="unifiedTunnels.length > 0" size="xs" kind="secondary" :text="String(unifiedTunnels.length)" class="ml-1" />
        </div>
        <NeButton kind="secondary" size="sm" @click="openAddTunnelDrawer">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'plus']" class="h-3.5 w-3.5" />
          </template>
          {{ t('Add Tunnel') }}
        </NeButton>
      </div>

      <div class="p-5">
        <NeSkeleton v-if="loadingTunnelConfigs || loadingOverlay" :lines="4" size="lg" />

        <NeEmptyState
          v-else-if="unifiedTunnels.length === 0"
          :title="t('No tunnels configured')"
          :icon="['fas', 'diagram-project']"
        >
          <p class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('Use the Setup Wizard or add a tunnel to get started.') }}
          </p>
        </NeEmptyState>

        <NeTable v-else cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Device') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Role') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Overlay IP') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ overlayRole === 'hub' ? t('Listen IP') : t('Hub IP') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Metric') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Links') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Traffic') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Uptime') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow
              v-for="(row, idx) in unifiedTunnels"
              :key="row.name"
              :class="{ 'opacity-50': row.enabled !== '1' }"
            >
              <NeTableCell :data-label="'#'">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ idx + 1 }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Name')">
                <div class="flex items-center gap-2">
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ row.name }}</span>
                  <NeBadge v-if="row.tunnel_id === '0'" size="xs" kind="secondary" :text="t('Primary')" />
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Device')">
                <code class="text-xs">{{ row.tun_name }}</code>
              </NeTableCell>
              <NeTableCell :data-label="t('Role')">
                <span class="text-xs font-medium capitalize text-gray-900 dark:text-gray-100">{{ overlayRole || '--' }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Overlay IP')">
                <span class="text-xs text-gray-900 dark:text-gray-100">{{ row.tun_addr4 ? row.tun_addr4.split('/')[0] : '--' }}</span>
              </NeTableCell>
              <NeTableCell :data-label="overlayRole === 'hub' ? t('Listen IP') : t('Hub IP')">
                <span class="text-xs text-gray-900 dark:text-gray-100">{{ row.hub_ip || overlayHubIp || '--' }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Metric')">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-medium text-gray-900 dark:text-gray-100">{{ row.metric || '10' }}</span>
                  <NeBadge v-if="row.health?.device_up" size="xs" kind="success" :text="t('Route Active')" />
                  <NeBadge v-else-if="row.health && !row.health.device_up" size="xs" kind="secondary" :text="t('No Route')" />
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('Links')">
                <div v-if="row.hasRuntime" class="flex items-center gap-1.5">
                  <span class="text-xs font-medium" :class="(row.connected_links ?? 0) > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'">
                    {{ row.connected_links ?? 0 }}
                  </span>
                  <span class="text-xs text-gray-400">/ {{ members.length }}</span>
                </div>
                <span v-else class="text-xs text-gray-400">--</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Traffic')">
                <div v-if="row.hasRuntime && ipsecState === 'established'" class="text-xs">
                  <span class="text-green-600 dark:text-green-400">{{ formatBytes(row.tx_data ?? 0) }}</span>
                  <span class="mx-0.5 text-gray-400">/</span>
                  <span class="text-blue-600 dark:text-blue-400">{{ formatBytes(row.rx_data ?? 0) }}</span>
                </div>
                <span v-else class="text-xs text-gray-400">--</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Status')">
                <!-- Disabled: manually turned off -->
                <template v-if="row.enabled !== '1'">
                  <NeBadge size="sm" kind="secondary" :text="t('Disabled')" />
                </template>
                <!-- No PSK: encryption key not configured -->
                <template v-else-if="!pskConfigured">
                  <NeBadge size="sm" kind="error" :text="t('PSK Required')" />
                </template>
                <!-- Fully operational: bonding connected + IPsec established -->
                <template v-else-if="row.hasRuntime && row.state === 'connected' && ipsecState === 'established'">
                  <NeBadge size="sm" kind="success" :text="t('Up')" />
                </template>
                <!-- Daemon running, Hub role, waiting for spokes -->
                <template v-else-if="row.hasRuntime && overlayRole === 'hub'">
                  <NeBadge size="sm" kind="secondary" :text="t('Listening')" />
                </template>
                <!-- Daemon running but IPsec not established — tunnel is down -->
                <template v-else-if="row.hasRuntime && ipsecState !== 'established'">
                  <NeBadge size="sm" kind="error" :text="t('Down')" />
                </template>
                <!-- Daemon not running -->
                <template v-else>
                  <NeBadge size="sm" kind="error" :text="t('Down')" />
                </template>
              </NeTableCell>
              <NeTableCell :data-label="t('Uptime')">
                <span v-if="row.hasRuntime && row.state === 'connected' && ipsecState === 'established' && (row.uptime ?? 0) > 0" class="text-xs font-medium text-gray-900 dark:text-gray-100">
                  {{ formatUptime(row.uptime ?? 0) }}
                </span>
                <span v-else class="text-xs text-gray-400">--</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Actions')">
                <div class="flex items-center gap-1">
                  <NeButton
                    :kind="overlayOperational() ? 'danger' : 'primary'"
                    size="xs"
                    :loading="togglingIpsec"
                    :disabled="togglingIpsec"
                    @click="toggleOverlay"
                  >
                    <template #prefix>
                      <FontAwesomeIcon :icon="['fas', 'power-off']" class="h-3 w-3" />
                    </template>
                    {{ overlayOperational() ? t('Disable') : t('Enable') }}
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" :title="t('Test Connection')" @click="openTestConnectionModal(row)">
                    <FontAwesomeIcon :icon="['fas', 'satellite-dish']" class="h-3 w-3 text-blue-500" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" :title="t('Security Info')" @click="toggleSecurityRow(row.name)">
                    <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="h-3 w-3" :class="pskConfigured ? 'text-green-500' : 'text-gray-400'" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" :title="t('common.edit')" @click="handleEditTunnel(row)">
                    <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                  </NeButton>
                  <!-- Per-tunnel toggle + delete button -->
                  <NeButton kind="tertiary" size="sm" :title="row.enabled === '1' ? t('Disable') : t('Enable')" @click="handleToggleTunnel(row)">
                    <FontAwesomeIcon
                      :icon="['fas', row.enabled === '1' ? 'toggle-on' : 'toggle-off']"
                      class="h-4 w-4"
                      :class="row.enabled === '1' ? 'text-green-500' : 'text-gray-400'"
                    />
                  </NeButton>
                  <NeButton
                    v-if="unifiedTunnels.length > 1"
                    kind="tertiary"
                    size="sm"
                    :title="t('common.delete')"
                    @click="openDeleteTunnelModal(row)"
                  >
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" :title="t('Open in Setup Wizard')" @click="scrollToWizardStep('tunnel')">
                    <FontAwesomeIcon :icon="['fas', 'wand-magic-sparkles']" class="h-3 w-3 text-indigo-500" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>

        <!-- Per-row security info panel -->
        <div v-for="row in unifiedTunnels" :key="'sec-' + row.name">
          <div
            v-if="expandedSecurityRow === row.name"
            class="mt-3 rounded-md border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800"
          >
            <div class="mb-3 flex items-center justify-between">
              <span class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {{ t('Security') }} — {{ row.name }}
              </span>
              <button type="button" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" @click="expandedSecurityRow = null">
                <FontAwesomeIcon :icon="['fas', 'xmark']" class="h-3.5 w-3.5" />
              </button>
            </div>
            <div class="grid grid-cols-1 gap-4 text-sm md:grid-cols-3">
              <div>
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('PSK') }}</span>
                <p class="mt-0.5 text-xs font-medium" :class="pskConfigured ? 'text-green-600 dark:text-green-400' : 'text-red-500'">
                  {{ pskConfigured ? t('Configured') : t('Not configured') }}
                </p>
              </div>
              <div v-if="ipsecIkeCipher">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('IKE Cipher') }}</span>
                <div class="mt-0.5 flex items-center gap-1.5">
                  <code class="break-all font-mono text-xs text-gray-900 dark:text-gray-100">{{ ipsecIkeCipher }}</code>
                  <button type="button" class="flex-shrink-0 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400" :title="t('Copy')" @click="copyToClipboard(ipsecIkeCipher)">
                    <FontAwesomeIcon :icon="['fas', 'clone']" class="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div v-if="ipsecEspCipher">
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('ESP Cipher') }}</span>
                <div class="mt-0.5 flex items-center gap-1.5">
                  <code class="break-all font-mono text-xs text-gray-900 dark:text-gray-100">{{ ipsecEspCipher }}</code>
                  <button type="button" class="flex-shrink-0 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400" :title="t('Copy')" @click="copyToClipboard(ipsecEspCipher)">
                    <FontAwesomeIcon :icon="['fas', 'clone']" class="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ============================================= -->
    <!-- SECTION 2: HUB & SPOKE — CONNECTED PEERS     -->
    <!-- ============================================= -->
    <div class="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
      <!-- Section header -->
      <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
        <div class="flex items-center gap-2.5">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30">
            <FontAwesomeIcon :icon="['fas', 'network-wired']" class="h-4 w-4 text-blue-500" />
          </div>
          <div>
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Hub & Spoke') }}</h4>
            <p class="text-xs text-gray-400 dark:text-gray-500">
              {{ overlayRole === 'hub' ? t('Remote spokes currently connected to this hub') : t('Hub this spoke is connecting to') }}
            </p>
          </div>
          <NeBadge
            v-if="connectedPeers.length > 0"
            size="xs"
            kind="success"
            :text="`${connectedPeers.length} ${t('Spoke')}${connectedPeers.length > 1 ? 's' : ''}`"
            class="ml-1"
          />
        </div>
      </div>

      <div class="p-5">
        <!-- Hub role: show connected spoke peers -->
        <template v-if="overlayRole === 'hub'">
          <NeEmptyState
            v-if="connectedPeers.length === 0"
            :title="t('No spokes connected')"
            :icon="['fas', 'circle-nodes']"
          >
            <p class="text-sm text-gray-500 dark:text-gray-400">
              {{ t('Spokes will appear here once they connect to this hub.') }}
            </p>
          </NeEmptyState>

          <NeTable v-else cardBreakpoint="md">
            <NeTableHead>
              <NeTableHeadCell>{{ t('Spoke Overlay IP') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('WAN Links') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('Connected Links') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('Peer Endpoints') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow
                v-for="peer in connectedPeers"
                :key="'peer-' + peer.overlay_ip"
              >
                <NeTableCell :data-label="t('Spoke Overlay IP')">
                  <div class="flex items-center gap-2">
                    <FontAwesomeIcon :icon="['fas', 'laptop']" class="h-4 w-4 text-cyan-500" />
                    <span class="font-mono font-medium text-gray-900 dark:text-gray-100">{{ peer.overlay_ip }}</span>
                  </div>
                </NeTableCell>
                <NeTableCell :data-label="t('WAN Links')">
                  <div class="flex flex-col gap-1">
                    <div class="flex items-center gap-2">
                      <span
                        class="text-lg font-bold"
                        :class="(peer.wan_up ?? 0) === (peer.wan_total ?? 0) && (peer.wan_total ?? 0) > 0
                          ? 'text-green-600 dark:text-green-400'
                          : (peer.wan_up ?? 0) > 0
                            ? 'text-yellow-600 dark:text-yellow-400'
                            : 'text-red-600 dark:text-red-400'"
                      >
                        {{ peer.wan_up ?? peer.connected_links }}
                      </span>
                      <span class="text-sm text-gray-500">/ {{ peer.wan_total ?? members.length }}</span>
                    </div>
                    <!-- Per-WAN IP status badges -->
                    <div v-if="peer.wan_links && peer.wan_links.length > 0" class="flex flex-wrap gap-1">
                      <span
                        v-for="wl in peer.wan_links"
                        :key="wl.ip"
                        class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs"
                        :class="wl.status === 'up'
                          ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
                          : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'"
                      >
                        <span class="h-1.5 w-1.5 rounded-full" :class="wl.status === 'up' ? 'bg-green-500' : 'bg-red-500'" />
                        {{ wl.ip }}
                      </span>
                    </div>
                  </div>
                </NeTableCell>
                <NeTableCell :data-label="t('Connected Links')">
                  <span class="font-medium">{{ peer.connected_links }}</span>
                </NeTableCell>
                <NeTableCell :data-label="t('Peer Endpoints')">
                  <div class="flex flex-wrap gap-1">
                    <span
                      v-for="(addr, linkName) in peer.links"
                      :key="linkName"
                      class="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700 dark:bg-gray-700 dark:text-gray-300"
                    >
                      {{ linkName }}: {{ addr }}
                    </span>
                    <span v-if="!peer.links || Object.keys(peer.links).length === 0" class="text-xs text-gray-400">--</span>
                  </div>
                </NeTableCell>
                <NeTableCell :data-label="t('Status')">
                  <NeBadge
                    size="sm"
                    :kind="ipsecState === 'established' ? 'success' : ipsecState === 'connecting' ? 'warning' : 'error'"
                    :text="ipsecState === 'established' ? t('Up') : ipsecState === 'connecting' ? t('Connecting') : t('Down')"
                  />
                </NeTableCell>
                <NeTableCell :data-label="t('Actions')">
                  <NeButton kind="tertiary" size="sm" :title="t('Test Connection')" @click="openTestConnectionModal({ name: peer.overlay_ip })">
                    <FontAwesomeIcon :icon="['fas', 'satellite-dish']" class="h-3 w-3 text-blue-500" />
                  </NeButton>
                </NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>
        </template>

        <!-- Spoke role: describe the hub connection -->
        <template v-else>
          <div class="flex items-start gap-3 rounded-lg bg-blue-50 p-4 dark:bg-blue-900/20">
            <FontAwesomeIcon :icon="['fas', 'circle-info']" class="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-500" />
            <div class="text-sm">
              <p class="font-medium text-blue-900 dark:text-blue-200">{{ t('Spoke mode — connecting to hub') }}</p>
              <p class="mt-1 text-blue-700 dark:text-blue-300">
                {{ t('This device acts as a spoke. The hub it connects to is shown in the Site-to-Site Tunnel section above.') }}
                <span v-if="overlayHubIp" class="ml-1 font-medium">{{ t('Hub IP:') }} {{ overlayHubIp }}</span>
              </p>
            </div>
          </div>
        </template>
      </div>
    </div>

    <!-- ============================================= -->
    <!-- SECTION 3: FULL MESH TUNNELS & SHORTCUTS      -->
    <!-- ============================================= -->
    <div class="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
      <!-- Section header -->
      <div class="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-800">
        <div class="flex items-center gap-2.5">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 dark:bg-purple-900/30">
            <FontAwesomeIcon :icon="['fas', 'diagram-project']" class="h-4 w-4 text-purple-500" />
          </div>
          <div>
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Full Mesh Tunnels & Shortcuts') }}</h4>
            <p class="text-xs text-gray-400 dark:text-gray-500">{{ t('ADVPN dynamic spoke-to-spoke shortcuts') }}</p>
          </div>
          <NeBadge
            v-if="meshStatus?.mesh_enabled && meshShortcuts.length > 0"
            size="xs"
            kind="success"
            :text="String(meshShortcuts.length)"
            class="ml-1"
          />
        </div>
        <NeButton v-if="meshStatus?.mesh_enabled" size="sm" kind="tertiary" @click="showMeshConfig = !showMeshConfig">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'gear']" class="h-3 w-3" />
          </template>
          {{ t('Mesh Settings') }}
        </NeButton>
      </div>

      <div class="p-5">
        <!-- Mesh not enabled: info state -->
        <template v-if="!meshStatus?.mesh_enabled">
          <div class="flex items-start gap-3 rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
            <FontAwesomeIcon :icon="['fas', 'circle-info']" class="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-400" />
            <div class="text-sm">
              <p class="font-medium text-gray-700 dark:text-gray-300">{{ t('Full Mesh (ADVPN) is not enabled') }}</p>
              <p class="mt-1 text-gray-500 dark:text-gray-400">
                {{ t('When enabled, spokes can build direct shortcuts to each other without routing all traffic through the hub.') }}
              </p>
            </div>
          </div>
        </template>

        <!-- Mesh enabled -->
        <template v-else>
          <!-- Mesh stats (collapsible) -->
          <div v-if="showMeshConfig" class="mb-4 rounded-lg border border-purple-100 bg-purple-50/50 p-4 dark:border-purple-800/40 dark:bg-purple-900/10">
            <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('Total Spokes') }}</span>
                <p class="mt-0.5 font-medium text-gray-900 dark:text-gray-100">{{ meshStatus?.total_spokes ?? 0 }}</p>
              </div>
              <div>
                <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('Active Shortcuts') }}</span>
                <p class="mt-0.5 font-medium text-gray-900 dark:text-gray-100">{{ meshStatus?.active_shortcuts ? meshStatus.active_shortcuts : 'N/A' }}</p>
              </div>
              <div>
                <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('Relay Count') }}</span>
                <p class="mt-0.5 font-medium text-gray-900 dark:text-gray-100">{{ meshStatus?.relay_count ?? 0 }}</p>
              </div>
              <div>
                <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('Idle Timeout') }}</span>
                <p class="mt-0.5 font-medium text-gray-900 dark:text-gray-100">{{ meshStatus?.config?.shortcut_idle_timeout ? meshStatus.config.shortcut_idle_timeout + 's' : '--' }}</p>
              </div>
            </div>
          </div>

          <!-- Mesh Topology Diagram -->
          <div v-if="meshStatus?.spoke_registry && meshStatus.spoke_registry.length > 0" class="mb-4 overflow-hidden rounded-lg border border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800" style="height: 300px">
            <VNetworkGraph
              :nodes="meshNodes"
              :edges="meshEdges"
              :layouts="meshLayouts"
              :configs="meshGraphConfigs"
            />
          </div>
          <div v-else class="mb-4 flex items-center justify-center rounded-lg border border-dashed border-gray-200 bg-white py-6 dark:border-gray-700 dark:bg-gray-800">
            <p class="text-sm text-gray-400 dark:text-gray-500">{{ t('No spokes registered in mesh yet.') }}</p>
          </div>

          <!-- Topology Legend -->
          <div class="mb-4 flex flex-wrap items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
            <div class="flex items-center gap-1.5">
              <div class="h-0.5 w-6 bg-gray-400"></div>
              <span>{{ t('Hub-Spoke tunnel') }}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <div class="h-0.5 w-6 border-t-2 border-dashed border-green-500"></div>
              <span>{{ t('Direct shortcut') }}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <div class="h-0.5 w-6 border-t-2 border-dashed border-amber-500"></div>
              <span>{{ t('Relay shortcut') }}</span>
            </div>
          </div>

          <!-- Shortcuts table -->
          <NeTable v-if="meshShortcuts.length > 0" cardBreakpoint="md">
            <NeTableHead>
              <NeTableHeadCell>{{ t('Peer') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('State') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('Type') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('RTT') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('Idle') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('NAT') }}</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow v-for="sc in meshShortcuts" :key="sc.id">
                <NeTableCell :data-label="t('Peer')">
                  <div class="flex items-center gap-2">
                    <FontAwesomeIcon :icon="['fas', 'arrow-right-arrow-left']" class="h-3 w-3 text-purple-400" />
                    <span class="text-sm font-medium text-gray-900 dark:text-gray-100">{{ sc.peer_overlay }}</span>
                  </div>
                </NeTableCell>
                <NeTableCell :data-label="t('State')">
                  <NeBadge size="sm" :kind="sc.state === 'active' ? 'success' : sc.state === 'relay_fallback' ? 'warning' : 'secondary'" :text="sc.state" />
                </NeTableCell>
                <NeTableCell :data-label="t('Type')">
                  <NeBadge size="sm" :kind="sc.type === 'direct' ? 'success' : 'secondary'" :text="sc.type" />
                </NeTableCell>
                <NeTableCell :data-label="t('RTT')">{{ sc.rtt_ms ? `${sc.rtt_ms}ms` : '--' }}</NeTableCell>
                <NeTableCell :data-label="t('Idle')">{{ sc.idle_seconds ? `${sc.idle_seconds}s` : '--' }}</NeTableCell>
                <NeTableCell :data-label="t('NAT')">{{ sc.nat_type || '--' }}</NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>

          <!-- No shortcuts yet -->
          <div v-else class="rounded-lg border border-dashed border-purple-200 p-4 dark:border-purple-800/40">
            <div class="flex items-center gap-2">
              <FontAwesomeIcon :icon="['fas', 'circle-info']" class="h-4 w-4 text-purple-400" />
              <span class="text-sm text-gray-500 dark:text-gray-400">
                {{ t('Cross-spoke traffic is relayed through the hub. Direct spoke-to-spoke shortcuts require compatible NAT traversal.') }}
              </span>
            </div>
          </div>
        </template>
      </div>
    </div>

    <!-- Dynamic Routing Quick Links -->
    <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <h3 class="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
        <FontAwesomeIcon :icon="['fas', 'route']" class="mr-1.5 h-3.5 w-3.5" />
        {{ t('Dynamic Routing') }}
      </h3>
      <p class="mb-4 text-xs text-gray-500 dark:text-gray-400">
        {{ t('Configure BGP or OSPF for dynamic route exchange between SD-WAN tunnels and external networks. Use for DC/DR failover with Administrative Distance, or peering with upstream routers.') }}
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <router-link to="/standalone/policy-engine/bgp" class="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-700 transition hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900">
          <FontAwesomeIcon :icon="['fas', 'network-wired']" class="h-4 w-4" />
          BGP Configuration
        </router-link>
        <router-link to="/standalone/policy-engine/ospf" class="inline-flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-4 py-2.5 text-sm font-medium text-green-700 transition hover:bg-green-100 dark:border-green-800 dark:bg-green-950 dark:text-green-300 dark:hover:bg-green-900">
          <FontAwesomeIcon :icon="['fas', 'diagram-project']" class="h-4 w-4" />
          OSPF Configuration
        </router-link>
      </div>
    </div>
  </div>

  <!-- ============================= -->
  <!-- QOS TAB                       -->
  <!-- ============================= -->
  <div v-if="selectedTab === 'qos'">
    <BondQosTab />
  </div>

  <!-- ============================= -->
  <!-- MEMBER DRAWER                 -->
  <!-- ============================= -->
  <BondDrawer
    :is-shown="showMemberDrawer"
    :item-to-edit="memberToEdit"
    :existing-members="members"
    :available-interfaces="availableInterfaces"
    :wan-mode="overlayWanMode"
    @close="closeMemberDrawer"
    @save="handleMemberSaved"
  />

  <!-- ============================= -->
  <!-- DELETE MEMBER MODAL           -->
  <!-- ============================= -->
  <DeleteModal
    :visible="showDeleteModal"
    :title="t('Delete Member')"
    :delete-button-label="t('Delete Member')"
    :error-notification-title="t('Cannot delete member')"
    :delete-function="doDeleteMember"
    @close="handleDeleteModalClose"
    @reload-data="handleDeleteReload"
  >
    <template v-if="memberToDelete">
      {{ t('Are you sure you want to delete member') }}
      <strong>{{ memberToDelete.name }}</strong>
      ({{ memberToDelete.interface }})?
      {{ t('This action cannot be undone.') }}
    </template>
  </DeleteModal>

  <!-- ============================= -->
  <!-- TUNNEL DRAWER                  -->
  <!-- ============================= -->
  <TunnelDrawer
    :is-shown="showTunnelDrawer"
    :item-to-edit="tunnelToEdit"
    :role="overlayRole"
    :existing-tunnels="tunnelConfigs"
    :topology="detectedTopology"
    :overlay-config="{
      hub_ip: overlayHubIp,
      tun_addr4: overlayTunAddr,
      tun_mtu: overlayTunMtu,
      fec_mode: overlayFecMode,
      psk_configured: pskConfigured ? '1' : '0'
    }"
    @close="closeTunnelDrawer"
    @save="handleTunnelSaved"
  />

  <!-- ============================= -->
  <!-- DELETE TUNNEL MODAL            -->
  <!-- ============================= -->
  <DeleteModal
    :visible="showDeleteTunnelModal"
    :title="t('Delete Tunnel')"
    :delete-button-label="t('Delete Tunnel')"
    :error-notification-title="t('Cannot delete tunnel')"
    :delete-function="doDeleteTunnel"
    @close="handleDeleteTunnelModalClose"
    @reload-data="handleDeleteTunnelReload"
  >
    <template v-if="tunnelToDelete">
      {{ t('Are you sure you want to delete tunnel') }}
      <strong>{{ tunnelToDelete.name }}</strong>
      ({{ tunnelToDelete.tun_addr4 }})?
      {{ t('This requires a daemon restart to take effect.') }}
    </template>
  </DeleteModal>

  <!-- ============================= -->
  <!-- EDIT WARNING MODAL            -->
  <!-- ============================= -->
  <Teleport to="body">
    <div
      v-if="showEditWarning"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      @click.self="showEditWarning = false"
    >
      <div class="mx-4 w-full max-w-lg rounded-lg bg-white p-6 shadow-xl dark:bg-gray-800">
        <div class="flex items-start gap-3">
          <div class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
            <FontAwesomeIcon :icon="['fas', 'triangle-exclamation']" class="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div class="flex-1">
            <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
              {{ t('Tunnel is Active') }}
            </h3>
            <p class="mt-2 text-sm text-gray-600 dark:text-gray-300">
              {{ t('The SD-WAN bonding tunnel with IPsec encryption is currently established. Modifying overlay settings while the tunnel is active may temporarily disrupt connectivity.') }}
            </p>
            <div class="mt-3 rounded-md bg-amber-50 p-3 dark:bg-amber-900/20">
              <p class="text-sm font-medium text-amber-800 dark:text-amber-300">
                {{ t('Recommended: Disable the tunnel first, make your changes, then re-enable. Schedule a maintenance window if this is a production environment.') }}
              </p>
            </div>
          </div>
        </div>
        <div class="mt-5 flex flex-wrap justify-end gap-2">
          <NeButton kind="tertiary" @click="showEditWarning = false">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton
            kind="secondary"
            :loading="togglingIpsec"
            @click="disableThenEdit"
          >
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'power-off']" class="h-3.5 w-3.5" />
            </template>
            {{ t('Disable Tunnel & Edit') }}
          </NeButton>
          <NeButton kind="danger" @click="confirmEditAnyway">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-3.5 w-3.5" />
            </template>
            {{ t('Edit Anyway') }}
          </NeButton>
        </div>
      </div>
    </div>
  </Teleport>

  <!-- ============================= -->
  <!-- TEST CONNECTION POPUP          -->
  <!-- ============================= -->
  <Teleport to="body">
    <div
      v-if="showTestModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      @click.self="showTestModal = false"
    >
      <div class="mx-4 w-full max-w-lg rounded-lg bg-white p-6 shadow-xl dark:bg-gray-800">
        <!-- Header -->
        <div class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <FontAwesomeIcon :icon="['fas', 'satellite-dish']" class="h-5 w-5 text-blue-500" />
            <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
              {{ t('Connection Test') }}
            </h3>
          </div>
          <button
            type="button"
            class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
            @click="showTestModal = false"
          >
            <FontAwesomeIcon :icon="['fas', 'xmark']" class="h-5 w-5" />
          </button>
        </div>

        <p class="mb-4 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Tunnel') }}: <strong>{{ testTunnelName }}</strong>
        </p>

        <!-- Loading -->
        <div v-if="testingConnection" class="flex flex-col items-center gap-3 py-8">
          <div class="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
          <span class="text-sm text-gray-500 dark:text-gray-400">{{ t('Pinging remote overlay...') }}</span>
        </div>

        <!-- Result -->
        <template v-else-if="testResult">
          <!-- Success -->
          <div v-if="testResult.success" class="space-y-4">
            <!-- Status + Target -->
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="inline-block h-3 w-3 rounded-full bg-green-500" />
                <span class="text-sm font-semibold text-green-600 dark:text-green-400">{{ t('Reachable') }}</span>
              </div>
              <span class="font-mono text-xs text-gray-500 dark:text-gray-400">{{ t('Target') }}: {{ testResult.target }}</span>
            </div>

            <!-- 3 Metric Cards -->
            <div class="grid grid-cols-3 gap-3">
              <!-- Avg RTT -->
              <div class="rounded-lg border p-3 text-center" :class="
                parseFloat(testResult.rtt || '0') < 10
                  ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20'
                  : parseFloat(testResult.rtt || '0') < 50
                    ? 'border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-900/20'
                    : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20'
              ">
                <p class="text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ t('Avg RTT') }}</p>
                <p class="mt-1 text-xl font-bold" :class="
                  parseFloat(testResult.rtt || '0') < 10
                    ? 'text-green-600 dark:text-green-400'
                    : parseFloat(testResult.rtt || '0') < 50
                      ? 'text-yellow-600 dark:text-yellow-400'
                      : 'text-red-600 dark:text-red-400'
                ">{{ testResult.rtt || '--' }}<span class="text-xs font-normal"> ms</span></p>
              </div>
              <!-- Packet Loss -->
              <div class="rounded-lg border p-3 text-center" :class="
                parseFloat(testResult.packet_loss || '0') === 0
                  ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20'
                  : parseFloat(testResult.packet_loss || '0') <= 3
                    ? 'border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-900/20'
                    : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20'
              ">
                <p class="text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ t('Loss') }}</p>
                <p class="mt-1 text-xl font-bold" :class="
                  parseFloat(testResult.packet_loss || '0') === 0
                    ? 'text-green-600 dark:text-green-400'
                    : parseFloat(testResult.packet_loss || '0') <= 3
                      ? 'text-yellow-600 dark:text-yellow-400'
                      : 'text-red-600 dark:text-red-400'
                ">{{ testResult.packet_loss || '0' }}<span class="text-xs font-normal">%</span></p>
              </div>
              <!-- Min / Max RTT -->
              <div class="rounded-lg border border-gray-200 bg-gray-50 p-3 text-center dark:border-gray-700 dark:bg-gray-900">
                <p class="text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{{ t('Min / Max') }}</p>
                <p class="mt-1 text-lg font-bold text-gray-900 dark:text-gray-100">
                  {{ testResult.rtt_min || '--' }}<span class="text-xs font-normal text-gray-400"> / </span>{{ testResult.rtt_max || '--' }}
                  <span class="text-xs font-normal text-gray-400"> ms</span>
                </p>
              </div>
            </div>

            <!-- Packet counts -->
            <div class="flex items-center justify-center gap-6 text-xs text-gray-500 dark:text-gray-400">
              <span>{{ t('Sent') }}: <strong class="text-gray-900 dark:text-gray-100">{{ testResult.packets_sent || '--' }}</strong></span>
              <span>{{ t('Received') }}: <strong class="text-gray-900 dark:text-gray-100">{{ testResult.packets_received || '--' }}</strong></span>
            </div>
          </div>

          <!-- Failure -->
          <div v-else class="space-y-4">
            <div class="flex items-center gap-2">
              <span class="inline-block h-3 w-3 rounded-full bg-red-500" />
              <span class="text-sm font-semibold text-red-600 dark:text-red-400">{{ t('Unreachable') }}</span>
            </div>
            <div class="rounded-md bg-red-50 p-4 dark:bg-red-900/20">
              <p class="text-sm text-red-800 dark:text-red-300">
                <strong>{{ t('Target') }}:</strong> {{ testResult.target || '--' }}
              </p>
              <p class="mt-1 text-sm text-red-700 dark:text-red-400">{{ testResult.error }}</p>
            </div>
          </div>
        </template>

        <!-- Footer -->
        <div class="mt-5 flex justify-end gap-2">
          <NeButton
            v-if="!testingConnection"
            kind="tertiary"
            size="sm"
            @click="runConnectionTest"
          >
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'rotate']" class="h-3.5 w-3.5" />
            </template>
            {{ t('Retest') }}
          </NeButton>
          <NeButton kind="secondary" size="sm" @click="showTestModal = false">
            {{ t('Close') }}
          </NeButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>
