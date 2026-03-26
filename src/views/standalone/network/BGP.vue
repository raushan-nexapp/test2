<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { Success, Saved, Add, Update, Delete } from '@/lib/tost'
import DeleteModal from '@/components/DeleteModal.vue'
import {
  NeHeading,
  NeButton,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeToggle,
  NeTextInput,
  NeInlineNotification,
  NeSkeleton,
  NeSideDrawer,
  NeEmptyState
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Types ----

interface BgpNeighbor {
  name: string
  neighbor_ip: string
  neighbor_as: string
  enabled?: string
  interface?: string
  password?: string
  description?: string
  ebgp_multihop?: string
  default_originate?: string
  local_pref?: string
  route_map_in?: string
  route_map_out?: string
  prefix_list_in?: string
  prefix_list_out?: string
  weight?: string
  next_hop_self?: string
  soft_reconfig_inbound?: string
  maximum_prefix?: string
  send_community?: string
  remove_private_as?: string
  allowas_in?: string
}

interface BgpNetwork {
  name: string
  network: string
  enabled?: string
}

interface BgpPrefixListEntry {
  name: string
  list_name: string
  seq: string
  action: string
  network: string
  ge?: string
  le?: string
}

interface BgpRouteMapEntry {
  name: string
  map_name: string
  seq: string
  action: string
  match_prefix_list?: string
  match_community?: string
  match_interface?: string
  set_local_pref?: string
  set_metric?: string
  set_weight?: string
  set_community?: string
  set_as_prepend?: string
  set_origin?: string
  set_next_hop?: string
}

interface BgpStatus {
  protocol?: string
  enabled?: boolean
  state?: string
  neighbors_summary?: string
  total_neighbors?: number
  total_prefixes?: number
  [key: string]: any
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const {
  getBgpConfig,
  setBgpConfig,
  addBgpNeighbor,
  editBgpNeighbor,
  deleteBgpNeighbor,
  addBgpNetwork,
  editBgpNetwork,
  deleteBgpNetwork,
  getBgpStatus,
  getBgpRoutes,
  listRoutingInterfaces,
  addBgpPrefixList,
  editBgpPrefixList,
  deleteBgpPrefixList,
  addBgpRouteMap,
  editBgpRouteMap,
  deleteBgpRouteMap,
  getStatus: getSdwanStatus
} = useNsBonding()

// ---- State ----

const loading = ref(true)
const savingGlobal = ref(false)
const savingNeighbor = ref(false)
const savingNetwork = ref(false)

// Global config
const bgpEnabled = ref(false)
const routerId = ref('')
const routerAs = ref('')
const redistributeConnected = ref(false)
const redistributeStatic = ref(false)
const timersKeepalive = ref('')
const timersHoldtime = ref('')
const logNeighborChanges = ref(false)
const gracefulRestart = ref(false)
const defaultLocalPref = ref('')
const deterministicMed = ref(false)

// BFD (Bidirectional Forwarding Detection)
const bfdEnabled = ref(false)
const bfdMinRx = ref('300')
const bfdMinTx = ref('300')
const bfdDetectMultiplier = ref('3')

// Lists
const neighbors = ref<BgpNeighbor[]>([])
const networks = ref<BgpNetwork[]>([])
const prefixLists = ref<BgpPrefixListEntry[]>([])
const routeMaps = ref<BgpRouteMapEntry[]>([])

// Status
const bgpStatus = ref<BgpStatus>({})
const statusLoading = ref(true)
let statusInterval: ReturnType<typeof setInterval> | null = null

// Learned Routes
interface BgpRoute {
  network: string
  nexthop: string
  peer: string
  origin: string
  metric: number
  locprf: number | string
  weight: number
  valid: boolean
  best: boolean
  path: string
  pathFrom: string
}
const bgpRoutes = ref<BgpRoute[]>([])
const routesLoading = ref(false)
const peerRoutes = computed(() => bgpRoutes.value.filter(r => r.peer && r.peer !== '(unspec)'))
const localRoutes = computed(() => bgpRoutes.value.filter(r => !r.peer || r.peer === '(unspec)'))
const showLocalRoutes = ref(false)

function originLabel(origin: string): string {
  switch (origin?.toLowerCase()) {
    case 'igp': return 'network'
    case 'egp': return 'EGP'
    case 'incomplete': return 'redistributed'
    default: return origin || '-'
  }
}

// Interface list for dropdowns
interface IfaceOption { name: string; label: string; type: string }
const routingInterfaces = ref<IfaceOption[]>([])

// Global config errors
const globalError = ref({ title: '', description: '' })
const globalErrorBag = ref<Record<string, string>>({})

// Neighbor drawer state
const showNeighborDrawer = ref(false)
const isEditingNeighbor = ref(false)
const editingNeighborName = ref('')
const neighborError = ref({ title: '', description: '' })
const neighborErrorBag = ref<Record<string, string>>({})

// Neighbor form fields
const neighborFormName = ref('')
const neighborFormIp = ref('')
const neighborFormAs = ref('')
const neighborFormInterface = ref('')
const neighborFormPassword = ref('')
const neighborFormEnabled = ref(true)
const neighborFormDescription = ref('')
const neighborFormEbgpMultihop = ref('')
const neighborFormDefaultOriginate = ref(false)
const neighborFormLocalPref = ref('')
const neighborFormRouteMapIn = ref('')
const neighborFormRouteMapOut = ref('')
const neighborFormPrefixListIn = ref('')
const neighborFormPrefixListOut = ref('')
const neighborFormWeight = ref('')
const neighborFormNextHopSelf = ref(false)
const neighborFormSoftReconfigInbound = ref(false)
const neighborFormMaximumPrefix = ref('')
const neighborFormSendCommunity = ref('')
const neighborFormRemovePrivateAs = ref(false)
const neighborFormAllowasIn = ref('')

// Prefix List drawer state
const showPrefixListDrawer = ref(false)
const isEditingPrefixList = ref(false)
const editingPrefixListName = ref('')
const prefixListError = ref({ title: '', description: '' })
const prefixListErrorBag = ref<Record<string, string>>({})
const savingPrefixList = ref(false)

// Prefix List form fields
const plFormName = ref('')
const plFormListName = ref('')
const plFormSeq = ref('')
const plFormAction = ref('permit')
const plFormNetwork = ref('')
const plFormGe = ref('')
const plFormLe = ref('')

// Route Map drawer state
const showRouteMapDrawer = ref(false)
const isEditingRouteMap = ref(false)
const editingRouteMapName = ref('')
const routeMapError = ref({ title: '', description: '' })
const routeMapErrorBag = ref<Record<string, string>>({})
const savingRouteMap = ref(false)

// Route Map form fields
const rmFormName = ref('')
const rmFormMapName = ref('')
const rmFormSeq = ref('')
const rmFormAction = ref('permit')
const rmFormMatchPrefixList = ref('')
const rmFormMatchCommunity = ref('')
const rmFormMatchInterface = ref('')
const rmFormSetLocalPref = ref('')
const rmFormSetMetric = ref('')
const rmFormSetWeight = ref('')
const rmFormSetCommunity = ref('')
const rmFormSetAsPrepend = ref('')
const rmFormSetOrigin = ref('')
const rmFormSetNextHop = ref('')

// Delete state for prefix-list and route-map
const showDeletePrefixList = ref(false)
const deletingPrefixListName = ref('')
const deletingPrefixListLabel = ref('')
const showDeleteRouteMap = ref(false)
const deletingRouteMapName = ref('')
const deletingRouteMapLabel = ref('')

// Network drawer state
const showNetworkDrawer = ref(false)
const isEditingNetwork = ref(false)
const editingNetworkName = ref('')
const networkError = ref({ title: '', description: '' })
const networkErrorBag = ref<Record<string, string>>({})

// Network form fields
const networkFormName = ref('')
const networkFormNetwork = ref('')
const networkFormEnabled = ref(true)

// Delete state
const showDeleteNeighbor = ref(false)
const deletingNeighborName = ref('')
const deletingNeighborLabel = ref('')
const showDeleteNetwork = ref(false)
const deletingNetworkName = ref('')
const deletingNetworkLabel = ref('')

// ---- Validation Helpers ----

const ipv4Regex =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

const ipv6Regex =
  /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(:[0-9a-fA-F]{1,4}){1,6}|:(:[0-9a-fA-F]{1,4}){1,7}|::)$/

const ipv4CidrRegex =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}\/([0-9]|[1-2][0-9]|3[0-2])$/

const ipv6CidrRegex =
  /^(([0-9a-fA-F]{1,4}:){1,7}[0-9a-fA-F]{0,4}|:):?\/([0-9]|[1-9][0-9]|1[0-1][0-9]|12[0-8])$/

const uciNameRegex = /^[a-zA-Z0-9_]+$/

function isValidIPv4(ip: string): boolean {
  return ipv4Regex.test(ip.trim())
}

function isValidIPv6(ip: string): boolean {
  return ipv6Regex.test(ip.trim())
}

function isValidIP(ip: string): boolean {
  return isValidIPv4(ip) || isValidIPv6(ip)
}

function isValidCIDR(network: string): boolean {
  return ipv4CidrRegex.test(network.trim()) || ipv6CidrRegex.test(network.trim())
}

function isValidAS(value: string): boolean {
  const num = parseInt(value, 10)
  return !isNaN(num) && num >= 1 && num <= 4294967295 && String(num) === value.trim()
}

function isValidUciName(name: string): boolean {
  return uciNameRegex.test(name.trim())
}

// ---- Computed ----

const statusBadgeKind = computed(() => {
  if (!bgpStatus.value.state) return 'secondary'
  const state = bgpStatus.value.state.toLowerCase()
  if (state === 'up' || state === 'running' || state === 'established' || state === 'active') return 'success'
  if (state === 'no_peers' || state === 'no_routes' || state === 'no_neighbors') return 'warning'
  if (state === 'stopped' || state === 'down' || state === 'error') return 'error'
  return 'secondary'
})

const statusLabel = computed(() => {
  return bgpStatus.value.state || 'Unknown'
})

const prefixListNames = computed(() => [...new Set(prefixLists.value.map(p => p.list_name))])
const routeMapNames = computed(() => [...new Set(routeMaps.value.map(r => r.map_name))])

// ---- Data Fetching ----

async function fetchConfig() {
  loading.value = true
  try {
    const res = await getBgpConfig()

    if (res.error) {
      globalError.value = {
        title: t('Error loading BGP configuration'),
        description: typeof res.error === 'string' ? res.error : JSON.stringify(res.error)
      }
      return
    }

    const cfg = res.result
    if (cfg) {
      bgpEnabled.value = cfg.enabled === '1'
      routerAs.value = cfg.router_as || ''
      routerId.value = cfg.router_id || ''
      redistributeConnected.value = cfg.redistribute_connected === '1'
      redistributeStatic.value = cfg.redistribute_static === '1'
      timersKeepalive.value = cfg.timers_keepalive || ''
      timersHoldtime.value = cfg.timers_holdtime || ''
      logNeighborChanges.value = cfg.log_neighbor_changes === '1'
      gracefulRestart.value = cfg.graceful_restart === '1'
      defaultLocalPref.value = cfg.default_local_pref || ''
      deterministicMed.value = cfg.deterministic_med === '1'
      // BFD
      bfdEnabled.value = cfg.bfd_enabled === '1'
      bfdMinRx.value = cfg.bfd_min_rx || '300'
      bfdMinTx.value = cfg.bfd_min_tx || '300'
      bfdDetectMultiplier.value = cfg.bfd_detect_multiplier || '3'
      neighbors.value = cfg.neighbors || []
      networks.value = cfg.networks || []
      prefixLists.value = cfg.prefix_lists || []
      routeMaps.value = cfg.route_maps || []
    }
  } catch (err: any) {
    globalError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to load BGP configuration.')
    }
  } finally {
    loading.value = false
  }
}

async function fetchStatus() {
  statusLoading.value = true
  try {
    const res = await getBgpStatus()
    if (res.result && !(res.result as any).error) {
      bgpStatus.value = res.result as BgpStatus
    }
  } catch {
    // non-critical: status panel just shows stale data
  } finally {
    statusLoading.value = false
  }
}

async function fetchRoutes() {
  routesLoading.value = true
  try {
    const res = await getBgpRoutes()
    const data = (res.result || res) as any
    if (data.routes) {
      bgpRoutes.value = data.routes as BgpRoute[]
    }
  } catch {
    // non-critical
  } finally {
    routesLoading.value = false
  }
}

function startStatusPolling() {
  fetchStatus()
  fetchRoutes()
  statusInterval = setInterval(() => { fetchStatus(); fetchRoutes() }, 15000)
}

function stopStatusPolling() {
  if (statusInterval) {
    clearInterval(statusInterval)
    statusInterval = null
  }
}

// ---- Auto-Configure for SD-WAN Fabric ----

const autoConfiguring = ref(false)

async function autoConfigureSdwan() {
  globalError.value = { title: '', description: '' }
  autoConfiguring.value = true
  try {
    // Get current SD-WAN status (overlay, tunnels, ipsec, peers)
    const statusRes = await getSdwanStatus()
    const st = (statusRes.result || statusRes) as any

    const overlay = st.overlay || {}
    const ipsec = st.ipsec || {}
    const role: string = st.role || ''
    const tunnelDetails: any[] = st.tunnel_details || []

    // Determine local overlay IP
    const localAddr: string = overlay.tun_addr4 || ipsec?.overlay?.local || ''
    const localIp = localAddr.replace(/\/\d+$/, '')

    if (!localIp) {
      globalError.value = {
        title: t('Auto-Configure Failed'),
        description: t('No SD-WAN overlay detected. Ensure the bonding tunnel is connected first.')
      }
      return
    }

    // Determine best overlay interface
    const overlayInterface: string = ipsec?.xfrm_interface || overlay.tun_name || 'nsbond0'

    // Pre-fill global config
    const asNumber = routerAs.value.trim() || '65001'
    bgpEnabled.value = true
    routerId.value = localIp
    routerAs.value = asNumber
    redistributeConnected.value = true
    logNeighborChanges.value = true
    gracefulRestart.value = true

    // Save global config
    await setBgpConfig({
      enabled: '1',
      router_id: localIp,
      router_as: asNumber,
      redistribute_connected: '1',
      redistribute_static: redistributeStatic.value ? '1' : '0',
      log_neighbor_changes: '1',
      graceful_restart: '1'
    })

    // Discover peer overlay IPs
    const peerIps: string[] = []

    if (role === 'hub') {
      // Hub: get peers from tunnel_details → connected_peers
      for (const td of tunnelDetails) {
        for (const p of (td.connected_peers || [])) {
          if (p.overlay_ip && !peerIps.includes(p.overlay_ip)) {
            peerIps.push(p.overlay_ip)
          }
        }
      }
    } else {
      // Spoke: get hub overlay IP from IPsec overlay remote
      const remoteAddr: string = ipsec?.overlay?.remote || ''
      const remoteIp = remoteAddr.replace(/\/\d+$/, '')
      if (remoteIp) peerIps.push(remoteIp)
    }

    // Create neighbor for each discovered peer (skip existing)
    const existingIps = new Set(neighbors.value.map(n => n.neighbor_ip))
    let created = 0
    for (const peerIp of peerIps) {
      if (existingIps.has(peerIp)) continue
      const sanitized = peerIp.replace(/\./g, '_')
      await addBgpNeighbor(`sdwan_${sanitized}`, {
        neighbor_ip: peerIp,
        neighbor_as: asNumber,
        interface: overlayInterface,
        enabled: '1',
        description: `SD-WAN ${role === 'hub' ? 'Spoke' : 'Hub'} peer`,
        soft_reconfig_inbound: '1'
      })
      created++
    }

    notificationsStore.createNotification({
      title: Success,
      description: `BGP auto-configured: Router ID ${localIp}, AS ${asNumber}, ${created} peer(s) via ${overlayInterface}`,
      kind: 'success'
    })

    await fetchConfig()
    fetchStatus()
  } catch (err: any) {
    globalError.value = {
      title: t('Auto-Configure Failed'),
      description: err?.message || t('Failed to auto-configure BGP.')
    }
  } finally {
    autoConfiguring.value = false
  }
}

// ---- Global Config Save ----

function validateGlobalConfig(): boolean {
  globalErrorBag.value = {}

  if (!routerId.value.trim()) {
    globalErrorBag.value.routerId = t('Router ID is required.')
  } else if (!isValidIPv4(routerId.value)) {
    globalErrorBag.value.routerId = t('Router ID must be a valid IPv4 address.')
  }

  if (!routerAs.value.trim()) {
    globalErrorBag.value.routerAs = t('Router AS is required.')
  } else if (!isValidAS(routerAs.value)) {
    globalErrorBag.value.routerAs = t('Router AS must be an integer between 1 and 4294967295.')
  }

  return Object.keys(globalErrorBag.value).length === 0
}

async function saveGlobalConfig() {
  globalError.value = { title: '', description: '' }

  if (!validateGlobalConfig()) return

  savingGlobal.value = true
  try {
    const data: Record<string, string> = {
      enabled: bgpEnabled.value ? '1' : '0',
      router_id: routerId.value.trim(),
      router_as: routerAs.value.trim(),
      redistribute_connected: redistributeConnected.value ? '1' : '0',
      redistribute_static: redistributeStatic.value ? '1' : '0'
    }
    if (timersKeepalive.value.trim()) data.timers_keepalive = timersKeepalive.value.trim()
    if (timersHoldtime.value.trim()) data.timers_holdtime = timersHoldtime.value.trim()
    data.log_neighbor_changes = logNeighborChanges.value ? '1' : '0'
    data.graceful_restart = gracefulRestart.value ? '1' : '0'
    if (defaultLocalPref.value.trim()) data.default_local_pref = defaultLocalPref.value.trim()
    data.deterministic_med = deterministicMed.value ? '1' : '0'
    // BFD
    data.bfd_enabled = bfdEnabled.value ? '1' : '0'
    if (bfdMinRx.value.trim()) data.bfd_min_rx = bfdMinRx.value.trim()
    if (bfdMinTx.value.trim()) data.bfd_min_tx = bfdMinTx.value.trim()
    if (bfdDetectMultiplier.value.trim()) data.bfd_detect_multiplier = bfdDetectMultiplier.value.trim()

    const res = await setBgpConfig(data)

    if (res.validation) {
      const validationErrors = res.validation.errors || []
      const messages = validationErrors.map((ve: any) => `${ve.parameter}: ${ve.message}`)
      globalError.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    if (res.error) {
      const errMsg =
        typeof res.error === 'string' ? res.error : (res.error as any)?.message || JSON.stringify(res.error)
      globalError.value = { title: t('Error'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: Saved,
      kind: 'success'
    })

    await fetchConfig()
    fetchStatus()
  } catch (err: any) {
    globalError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to save BGP configuration.')
    }
  } finally {
    savingGlobal.value = false
  }
}

// ---- Neighbor CRUD ----

function openAddNeighbor() {
  isEditingNeighbor.value = false
  editingNeighborName.value = ''
  neighborFormName.value = ''
  neighborFormIp.value = ''
  neighborFormAs.value = ''
  // Auto-default to bonding overlay interface if available
  const bondIface = routingInterfaces.value.find(i => i.type === 'bond')
  neighborFormInterface.value = bondIface?.name || ''
  neighborFormPassword.value = ''
  neighborFormEnabled.value = true
  neighborFormDescription.value = ''
  neighborFormEbgpMultihop.value = ''
  neighborFormDefaultOriginate.value = false
  neighborFormLocalPref.value = ''
  neighborFormRouteMapIn.value = ''
  neighborFormRouteMapOut.value = ''
  neighborFormPrefixListIn.value = ''
  neighborFormPrefixListOut.value = ''
  neighborFormWeight.value = ''
  neighborFormNextHopSelf.value = false
  neighborFormSoftReconfigInbound.value = false
  neighborFormMaximumPrefix.value = ''
  neighborFormSendCommunity.value = ''
  neighborFormRemovePrivateAs.value = false
  neighborFormAllowasIn.value = ''
  neighborError.value = { title: '', description: '' }
  neighborErrorBag.value = {}
  fetchInterfaces()
  showNeighborDrawer.value = true
}

function openEditNeighbor(neighbor: BgpNeighbor) {
  isEditingNeighbor.value = true
  editingNeighborName.value = neighbor.name
  neighborFormName.value = neighbor.name
  neighborFormIp.value = neighbor.neighbor_ip || ''
  neighborFormAs.value = neighbor.neighbor_as || ''
  neighborFormInterface.value = neighbor.interface || ''
  neighborFormPassword.value = neighbor.password || ''
  neighborFormEnabled.value = neighbor.enabled !== '0'
  neighborFormDescription.value = neighbor.description || ''
  neighborFormEbgpMultihop.value = neighbor.ebgp_multihop || ''
  neighborFormDefaultOriginate.value = neighbor.default_originate === '1'
  neighborFormLocalPref.value = neighbor.local_pref || ''
  neighborFormRouteMapIn.value = neighbor.route_map_in || ''
  neighborFormRouteMapOut.value = neighbor.route_map_out || ''
  neighborFormPrefixListIn.value = neighbor.prefix_list_in || ''
  neighborFormPrefixListOut.value = neighbor.prefix_list_out || ''
  neighborFormWeight.value = neighbor.weight || ''
  neighborFormNextHopSelf.value = neighbor.next_hop_self === '1'
  neighborFormSoftReconfigInbound.value = neighbor.soft_reconfig_inbound === '1'
  neighborFormMaximumPrefix.value = neighbor.maximum_prefix || ''
  neighborFormSendCommunity.value = neighbor.send_community || ''
  neighborFormRemovePrivateAs.value = neighbor.remove_private_as === '1'
  neighborFormAllowasIn.value = neighbor.allowas_in || ''
  neighborError.value = { title: '', description: '' }
  neighborErrorBag.value = {}
  fetchInterfaces()
  showNeighborDrawer.value = true
}

function validateNeighborForm(): boolean {
  neighborErrorBag.value = {}

  if (!isEditingNeighbor.value) {
    if (!neighborFormName.value.trim()) {
      neighborErrorBag.value.name = t('Name is required.')
    } else if (!isValidUciName(neighborFormName.value)) {
      neighborErrorBag.value.name = t('Name must be alphanumeric with underscores only.')
    }
  }

  if (!neighborFormIp.value.trim()) {
    neighborErrorBag.value.ip = t('Neighbor IP is required.')
  } else if (!isValidIPv4(neighborFormIp.value)) {
    neighborErrorBag.value.ip = t('Enter a valid IPv4 address.')
  }

  if (!neighborFormAs.value.trim()) {
    neighborErrorBag.value.as = t('Neighbor AS is required.')
  } else if (!isValidAS(neighborFormAs.value)) {
    neighborErrorBag.value.as = t('Neighbor AS must be an integer between 1 and 4294967295.')
  }

  return Object.keys(neighborErrorBag.value).length === 0
}

async function saveNeighbor() {
  neighborError.value = { title: '', description: '' }

  if (!validateNeighborForm()) return

  savingNeighbor.value = true
  try {
    const data: Record<string, any> = {
      neighbor_ip: neighborFormIp.value.trim(),
      neighbor_as: neighborFormAs.value.trim(),
      enabled: neighborFormEnabled.value ? '1' : '0'
    }

    if (neighborFormInterface.value.trim()) {
      data.interface = neighborFormInterface.value.trim()
    }

    if (neighborFormPassword.value.trim()) {
      data.password = neighborFormPassword.value.trim()
    }

    if (neighborFormDescription.value.trim()) {
      data.description = neighborFormDescription.value.trim()
    }

    if (neighborFormEbgpMultihop.value.trim()) {
      data.ebgp_multihop = neighborFormEbgpMultihop.value.trim()
    }

    data.default_originate = neighborFormDefaultOriginate.value ? '1' : '0'

    if (neighborFormLocalPref.value.trim()) {
      data.local_pref = neighborFormLocalPref.value.trim()
    }

    // Route filtering fields
    data.route_map_in = neighborFormRouteMapIn.value
    data.route_map_out = neighborFormRouteMapOut.value
    data.prefix_list_in = neighborFormPrefixListIn.value
    data.prefix_list_out = neighborFormPrefixListOut.value

    // Advanced peer fields
    if (neighborFormWeight.value.trim()) data.weight = neighborFormWeight.value.trim()
    data.next_hop_self = neighborFormNextHopSelf.value ? '1' : '0'
    data.soft_reconfig_inbound = neighborFormSoftReconfigInbound.value ? '1' : '0'
    if (neighborFormMaximumPrefix.value.trim()) data.maximum_prefix = neighborFormMaximumPrefix.value.trim()
    data.send_community = neighborFormSendCommunity.value || ''
    data.remove_private_as = neighborFormRemovePrivateAs.value ? '1' : '0'
    if (neighborFormAllowasIn.value.trim()) data.allowas_in = neighborFormAllowasIn.value.trim()

    const name = isEditingNeighbor.value
      ? editingNeighborName.value
      : neighborFormName.value.trim()

    const res = isEditingNeighbor.value
      ? await editBgpNeighbor(name, data)
      : await addBgpNeighbor(name, data)

    if (res.validation) {
      const validationErrors = res.validation.errors || []
      const messages = validationErrors.map((ve: any) => `${ve.parameter}: ${ve.message}`)
      neighborError.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    if (res.error) {
      const errMsg =
        typeof res.error === 'string' ? res.error : (res.error as any)?.message || JSON.stringify(res.error)
      neighborError.value = { title: t('Error'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: isEditingNeighbor.value ? Saved : Add,
      kind: 'success'
    })

    showNeighborDrawer.value = false
    await fetchConfig()
    fetchStatus()
  } catch (err: any) {
    neighborError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to save neighbor.')
    }
  } finally {
    savingNeighbor.value = false
  }
}

function confirmDeleteNeighbor(neighbor: BgpNeighbor) {
  deletingNeighborName.value = neighbor.name
  deletingNeighborLabel.value = `${neighbor.neighbor_ip} (AS ${neighbor.neighbor_as})`
  showDeleteNeighbor.value = true
}

async function doDeleteNeighbor() {
  await deleteBgpNeighbor(deletingNeighborName.value)
}

async function onNeighborDeleted() {
  notificationsStore.createNotification({
    title: Success,
    description: Delete,
    kind: 'success'
  })
  await fetchConfig()
  fetchStatus()
}

// ---- Network CRUD ----

function openAddNetwork() {
  isEditingNetwork.value = false
  editingNetworkName.value = ''
  networkFormName.value = ''
  networkFormNetwork.value = ''
  networkFormEnabled.value = true
  networkError.value = { title: '', description: '' }
  networkErrorBag.value = {}
  showNetworkDrawer.value = true
}

function openEditNetwork(net: BgpNetwork) {
  isEditingNetwork.value = true
  editingNetworkName.value = net.name
  networkFormName.value = net.name
  networkFormNetwork.value = net.network || ''
  networkFormEnabled.value = net.enabled !== '0'
  networkError.value = { title: '', description: '' }
  networkErrorBag.value = {}
  showNetworkDrawer.value = true
}

function validateNetworkForm(): boolean {
  networkErrorBag.value = {}

  if (!isEditingNetwork.value) {
    if (!networkFormName.value.trim()) {
      networkErrorBag.value.name = t('Name is required.')
    } else if (!isValidUciName(networkFormName.value)) {
      networkErrorBag.value.name = t('Name must be alphanumeric with underscores only.')
    }
  }

  if (!networkFormNetwork.value.trim()) {
    networkErrorBag.value.network = t('Network is required.')
  } else if (!ipv4CidrRegex.test(networkFormNetwork.value.trim())) {
    networkErrorBag.value.network = t('Enter a valid IPv4 CIDR (e.g. 10.0.0.0/8).')
  }

  return Object.keys(networkErrorBag.value).length === 0
}

async function saveNetwork() {
  networkError.value = { title: '', description: '' }

  if (!validateNetworkForm()) return

  savingNetwork.value = true
  try {
    const data: Record<string, any> = {
      network: networkFormNetwork.value.trim(),
      enabled: networkFormEnabled.value ? '1' : '0'
    }

    const res = isEditingNetwork.value
      ? await editBgpNetwork(editingNetworkName.value, data)
      : await addBgpNetwork(networkFormName.value.trim(), data)

    if (res.validation) {
      const validationErrors = res.validation.errors || []
      const messages = validationErrors.map((ve: any) => `${ve.parameter}: ${ve.message}`)
      networkError.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    if (res.error) {
      const errMsg =
        typeof res.error === 'string' ? res.error : (res.error as any)?.message || JSON.stringify(res.error)
      networkError.value = { title: t('Error'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: isEditingNetwork.value ? Update : Add,
      kind: 'success'
    })

    showNetworkDrawer.value = false
    await fetchConfig()
  } catch (err: any) {
    networkError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to save network.')
    }
  } finally {
    savingNetwork.value = false
  }
}

function confirmDeleteNetwork(net: BgpNetwork) {
  deletingNetworkName.value = net.name
  deletingNetworkLabel.value = net.network
  showDeleteNetwork.value = true
}

async function doDeleteNetwork() {
  await deleteBgpNetwork(deletingNetworkName.value)
}

async function onNetworkDeleted() {
  notificationsStore.createNotification({
    title: Success,
    description: Delete,
    kind: 'success'
  })
  await fetchConfig()
}

// ---- Prefix List CRUD ----

function openAddPrefixList() {
  isEditingPrefixList.value = false
  editingPrefixListName.value = ''
  plFormName.value = ''
  plFormListName.value = ''
  plFormSeq.value = '10'
  plFormAction.value = 'permit'
  plFormNetwork.value = ''
  plFormGe.value = ''
  plFormLe.value = ''
  prefixListError.value = { title: '', description: '' }
  prefixListErrorBag.value = {}
  showPrefixListDrawer.value = true
}

function openEditPrefixList(entry: BgpPrefixListEntry) {
  isEditingPrefixList.value = true
  editingPrefixListName.value = entry.name
  plFormName.value = entry.name
  plFormListName.value = entry.list_name || ''
  plFormSeq.value = entry.seq || ''
  plFormAction.value = entry.action || 'permit'
  plFormNetwork.value = entry.network || ''
  plFormGe.value = entry.ge || ''
  plFormLe.value = entry.le || ''
  prefixListError.value = { title: '', description: '' }
  prefixListErrorBag.value = {}
  showPrefixListDrawer.value = true
}

function validatePrefixListForm(): boolean {
  prefixListErrorBag.value = {}
  if (!isEditingPrefixList.value) {
    if (!plFormName.value.trim()) prefixListErrorBag.value.name = t('Name is required.')
    else if (!isValidUciName(plFormName.value)) prefixListErrorBag.value.name = t('Name must be alphanumeric with underscores only.')
  }
  if (!plFormListName.value.trim()) prefixListErrorBag.value.list_name = t('List Name is required.')
  if (!plFormSeq.value.trim()) prefixListErrorBag.value.seq = t('Sequence is required.')
  else { const n = parseInt(plFormSeq.value); if (isNaN(n) || n < 1 || n > 65535) prefixListErrorBag.value.seq = t('Sequence must be 1-65535.') }
  if (!plFormNetwork.value.trim()) prefixListErrorBag.value.network = t('Network is required.')
  else if (plFormNetwork.value.trim() !== 'any' && !ipv4CidrRegex.test(plFormNetwork.value.trim())) prefixListErrorBag.value.network = t('Enter a valid CIDR or "any".')
  return Object.keys(prefixListErrorBag.value).length === 0
}

async function savePrefixList() {
  prefixListError.value = { title: '', description: '' }
  if (!validatePrefixListForm()) return
  savingPrefixList.value = true
  try {
    const data: Record<string, any> = {
      list_name: plFormListName.value.trim(),
      seq: plFormSeq.value.trim(),
      action: plFormAction.value,
      network: plFormNetwork.value.trim()
    }
    if (plFormGe.value.trim()) data.ge = plFormGe.value.trim()
    if (plFormLe.value.trim()) data.le = plFormLe.value.trim()

    const name = isEditingPrefixList.value ? editingPrefixListName.value : plFormName.value.trim()
    const res = isEditingPrefixList.value
      ? await editBgpPrefixList(name, data)
      : await addBgpPrefixList(name, data)

    if (res.validation) {
      const msgs = (res.validation.errors || []).map((ve: any) => `${ve.parameter}: ${ve.message}`)
      prefixListError.value = { title: t('Validation Error'), description: msgs.join(', ') || t('Please check your input.') }
      return
    }
    if (res.error) {
      prefixListError.value = { title: t('Error'), description: typeof res.error === 'string' ? res.error : JSON.stringify(res.error) }
      return
    }
    notificationsStore.createNotification({ title: Success, description: isEditingPrefixList.value ? Saved : Add, kind: 'success' })
    showPrefixListDrawer.value = false
    await fetchConfig()
  } catch (err: any) {
    prefixListError.value = { title: t('Error'), description: err?.message || t('Failed to save prefix list.') }
  } finally {
    savingPrefixList.value = false
  }
}

function confirmDeletePrefixList(entry: BgpPrefixListEntry) {
  deletingPrefixListName.value = entry.name
  deletingPrefixListLabel.value = `${entry.list_name} seq ${entry.seq}`
  showDeletePrefixList.value = true
}

async function doDeletePrefixList() {
  await deleteBgpPrefixList(deletingPrefixListName.value)
}

async function onPrefixListDeleted() {
  notificationsStore.createNotification({ title: Success, description: Delete, kind: 'success' })
  await fetchConfig()
}

// ---- Route Map CRUD ----

function openAddRouteMap() {
  isEditingRouteMap.value = false
  editingRouteMapName.value = ''
  rmFormName.value = ''
  rmFormMapName.value = ''
  rmFormSeq.value = '10'
  rmFormAction.value = 'permit'
  rmFormMatchPrefixList.value = ''
  rmFormMatchCommunity.value = ''
  rmFormMatchInterface.value = ''
  rmFormSetLocalPref.value = ''
  rmFormSetMetric.value = ''
  rmFormSetWeight.value = ''
  rmFormSetCommunity.value = ''
  rmFormSetAsPrepend.value = ''
  rmFormSetOrigin.value = ''
  rmFormSetNextHop.value = ''
  routeMapError.value = { title: '', description: '' }
  routeMapErrorBag.value = {}
  showRouteMapDrawer.value = true
}

function openEditRouteMap(entry: BgpRouteMapEntry) {
  isEditingRouteMap.value = true
  editingRouteMapName.value = entry.name
  rmFormName.value = entry.name
  rmFormMapName.value = entry.map_name || ''
  rmFormSeq.value = entry.seq || ''
  rmFormAction.value = entry.action || 'permit'
  rmFormMatchPrefixList.value = entry.match_prefix_list || ''
  rmFormMatchCommunity.value = entry.match_community || ''
  rmFormMatchInterface.value = entry.match_interface || ''
  rmFormSetLocalPref.value = entry.set_local_pref || ''
  rmFormSetMetric.value = entry.set_metric || ''
  rmFormSetWeight.value = entry.set_weight || ''
  rmFormSetCommunity.value = entry.set_community || ''
  rmFormSetAsPrepend.value = entry.set_as_prepend || ''
  rmFormSetOrigin.value = entry.set_origin || ''
  rmFormSetNextHop.value = entry.set_next_hop || ''
  routeMapError.value = { title: '', description: '' }
  routeMapErrorBag.value = {}
  showRouteMapDrawer.value = true
}

function validateRouteMapForm(): boolean {
  routeMapErrorBag.value = {}
  if (!isEditingRouteMap.value) {
    if (!rmFormName.value.trim()) routeMapErrorBag.value.name = t('Name is required.')
    else if (!isValidUciName(rmFormName.value)) routeMapErrorBag.value.name = t('Name must be alphanumeric with underscores only.')
  }
  if (!rmFormMapName.value.trim()) routeMapErrorBag.value.map_name = t('Map Name is required.')
  if (!rmFormSeq.value.trim()) routeMapErrorBag.value.seq = t('Sequence is required.')
  else { const n = parseInt(rmFormSeq.value); if (isNaN(n) || n < 1 || n > 65535) routeMapErrorBag.value.seq = t('Sequence must be 1-65535.') }
  return Object.keys(routeMapErrorBag.value).length === 0
}

async function saveRouteMap() {
  routeMapError.value = { title: '', description: '' }
  if (!validateRouteMapForm()) return
  savingRouteMap.value = true
  try {
    const data: Record<string, any> = {
      map_name: rmFormMapName.value.trim(),
      seq: rmFormSeq.value.trim(),
      action: rmFormAction.value
    }
    if (rmFormMatchPrefixList.value) data.match_prefix_list = rmFormMatchPrefixList.value
    if (rmFormMatchCommunity.value.trim()) data.match_community = rmFormMatchCommunity.value.trim()
    if (rmFormMatchInterface.value) data.match_interface = rmFormMatchInterface.value
    if (rmFormSetLocalPref.value.trim()) data.set_local_pref = rmFormSetLocalPref.value.trim()
    if (rmFormSetMetric.value.trim()) data.set_metric = rmFormSetMetric.value.trim()
    if (rmFormSetWeight.value.trim()) data.set_weight = rmFormSetWeight.value.trim()
    if (rmFormSetCommunity.value.trim()) data.set_community = rmFormSetCommunity.value.trim()
    if (rmFormSetAsPrepend.value.trim()) data.set_as_prepend = rmFormSetAsPrepend.value.trim()
    if (rmFormSetOrigin.value) data.set_origin = rmFormSetOrigin.value
    if (rmFormSetNextHop.value.trim()) data.set_next_hop = rmFormSetNextHop.value.trim()

    const name = isEditingRouteMap.value ? editingRouteMapName.value : rmFormName.value.trim()
    const res = isEditingRouteMap.value
      ? await editBgpRouteMap(name, data)
      : await addBgpRouteMap(name, data)

    if (res.validation) {
      const msgs = (res.validation.errors || []).map((ve: any) => `${ve.parameter}: ${ve.message}`)
      routeMapError.value = { title: t('Validation Error'), description: msgs.join(', ') || t('Please check your input.') }
      return
    }
    if (res.error) {
      routeMapError.value = { title: t('Error'), description: typeof res.error === 'string' ? res.error : JSON.stringify(res.error) }
      return
    }
    notificationsStore.createNotification({ title: Success, description: isEditingRouteMap.value ? Saved : Add, kind: 'success' })
    showRouteMapDrawer.value = false
    await fetchConfig()
  } catch (err: any) {
    routeMapError.value = { title: t('Error'), description: err?.message || t('Failed to save route map.') }
  } finally {
    savingRouteMap.value = false
  }
}

function confirmDeleteRouteMap(entry: BgpRouteMapEntry) {
  deletingRouteMapName.value = entry.name
  deletingRouteMapLabel.value = `${entry.map_name} seq ${entry.seq}`
  showDeleteRouteMap.value = true
}

async function doDeleteRouteMap() {
  await deleteBgpRouteMap(deletingRouteMapName.value)
}

async function onRouteMapDeleted() {
  notificationsStore.createNotification({ title: Success, description: Delete, kind: 'success' })
  await fetchConfig()
}

// ---- Interface Fetching ----

async function fetchInterfaces() {
  try {
    const res = await listRoutingInterfaces()
    const data = (res?.result ?? res) as any
    routingInterfaces.value = data?.interfaces || []
  } catch {
    routingInterfaces.value = []
  }
}

// ---- Lifecycle ----

onMounted(async () => {
  await fetchConfig()
  fetchInterfaces()
  startStatusPolling()
})

onUnmounted(() => {
  stopStatusPolling()
})
</script>

<template>
  <!-- Page Header -->
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'diagram-project']" class="mr-2 h-5 w-5" aria-hidden="true" />
    BGP Configuration
  </NeHeading>
  <p class="mb-6 max-w-3xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Configure Border Gateway Protocol (BGP) settings for dynamic routing. Manage router identity,
    autonomous system numbers, neighbors, and advertised networks with full IPv4 and IPv6 dual-stack support.
  </p>

  <!-- Loading skeleton -->
  <template v-if="loading">
    <div class="space-y-4">
      <NeSkeleton :lines="4" />
    </div>
  </template>

  <template v-else>
    <!-- Status Panel -->
    <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <div class="mb-3 flex items-center gap-2">
        <FontAwesomeIcon
          :icon="['fas', 'circle-check']"
          class="h-4 w-4 text-gray-500 dark:text-gray-400"
          aria-hidden="true"
        />
        <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">BGP Runtime Status</h4>
      </div>

      <template v-if="statusLoading && !bgpStatus.state">
        <NeSkeleton :lines="2" size="sm" />
      </template>
      <template v-else>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <!-- State -->
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400">State</p>
            <NeBadge
              :kind="statusBadgeKind"
              :text="statusLabel"
              class="mt-1"
            />
          </div>
          <!-- Protocol -->
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Protocol</p>
            <p class="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
              {{ bgpStatus.protocol || 'BGP' }}
            </p>
          </div>
          <!-- Total Neighbors -->
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Total Neighbors</p>
            <p class="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
              {{ bgpStatus.total_peers ?? '-' }}
            </p>
          </div>
          <!-- Established Peers -->
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Established Peers</p>
            <p class="mt-1 text-sm font-medium text-gray-900 dark:text-gray-100">
              {{ bgpStatus.established_peers ?? '-' }}
            </p>
          </div>
        </div>
        <!-- Neighbors summary (if available) -->
        <div v-if="bgpStatus.neighbors_summary" class="mt-3">
          <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Neighbors Summary</p>
          <p class="mt-1 whitespace-pre-wrap text-xs text-gray-700 dark:text-gray-300">
            {{ bgpStatus.neighbors_summary }}
          </p>
        </div>
      </template>
    </div>

    <!-- Routes Received from Peers -->
    <div v-if="bgpEnabled && peerRoutes.length > 0" class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <div class="mb-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <FontAwesomeIcon :icon="['fas', 'route']" class="h-5 w-5 text-gray-400" aria-hidden="true" />
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Routes Received from Peers</h4>
          <NeBadge kind="success" :text="String(peerRoutes.length)" class="ml-1" />
        </div>
        <NeButton size="sm" kind="tertiary" :loading="routesLoading" @click="fetchRoutes">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="h-3.5 w-3.5" aria-hidden="true" />
          </template>
          Refresh
        </NeButton>
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full text-left text-xs">
          <thead>
            <tr class="border-b border-gray-200 dark:border-gray-700">
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Status</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Network</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Next Hop</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Received From</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Origin</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Metric</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">LocPrf</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Weight</th>
              <th class="pb-2 font-semibold text-gray-500 dark:text-gray-400">AS Path</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(route, idx) in peerRoutes" :key="'peer-'+idx"
              class="border-b border-gray-100 last:border-0 dark:border-gray-800"
              :class="{ 'bg-green-50/50 dark:bg-green-900/10': route.best }"
            >
              <td class="whitespace-nowrap py-2 pr-4">
                <div class="flex items-center gap-1">
                  <NeBadge v-if="route.best" kind="success" text="best" size="xs" />
                  <NeBadge v-if="route.valid" kind="secondary" text="valid" size="xs" />
                  <NeBadge v-if="!route.valid" kind="error" text="invalid" size="xs" />
                </div>
              </td>
              <td class="whitespace-nowrap py-2 pr-4 font-medium text-gray-900 dark:text-gray-100">{{ route.network }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ route.nexthop }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ route.peer }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ originLabel(route.origin) }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ route.metric }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ route.locprf || '-' }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ route.weight }}</td>
              <td class="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{{ route.path || '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Local/Advertised Routes (collapsed by default) -->
    <div v-if="bgpEnabled && localRoutes.length > 0" class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <div class="flex cursor-pointer items-center justify-between" @click="showLocalRoutes = !showLocalRoutes">
        <div class="flex items-center gap-3">
          <FontAwesomeIcon :icon="['fas', 'upload']" class="h-5 w-5 text-gray-400" aria-hidden="true" />
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Local / Advertised Routes</h4>
          <NeBadge kind="secondary" :text="String(localRoutes.length)" class="ml-1" />
        </div>
        <FontAwesomeIcon :icon="['fas', showLocalRoutes ? 'chevron-up' : 'chevron-down']" class="h-4 w-4 text-gray-400" aria-hidden="true" />
      </div>
      <div v-if="showLocalRoutes" class="mt-4 overflow-x-auto">
        <table class="min-w-full text-left text-xs">
          <thead>
            <tr class="border-b border-gray-200 dark:border-gray-700">
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Status</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Network</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Origin</th>
              <th class="pb-2 pr-4 font-semibold text-gray-500 dark:text-gray-400">Weight</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(route, idx) in localRoutes" :key="'local-'+idx"
              class="border-b border-gray-100 last:border-0 dark:border-gray-800"
            >
              <td class="whitespace-nowrap py-2 pr-4">
                <NeBadge v-if="route.valid" kind="secondary" text="valid" size="xs" />
                <NeBadge v-else kind="error" text="invalid" size="xs" />
              </td>
              <td class="whitespace-nowrap py-2 pr-4 font-medium text-gray-900 dark:text-gray-100">{{ route.network }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ originLabel(route.origin) }}</td>
              <td class="whitespace-nowrap py-2 pr-4 text-gray-700 dark:text-gray-300">{{ route.weight }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Auto-Configure Banner -->
    <div v-if="!bgpEnabled && !loading" class="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-5 dark:border-blue-800 dark:bg-blue-900/20">
      <div class="flex items-start gap-4">
        <FontAwesomeIcon :icon="['fas', 'wand-magic-sparkles']" class="mt-0.5 h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        <div class="flex-1">
          <h4 class="text-sm font-semibold text-blue-900 dark:text-blue-100">Quick Setup: BGP over SD-WAN Fabric</h4>
          <p class="mt-1 text-xs text-blue-700 dark:text-blue-300">
            Auto-detect your overlay tunnel, peers, and interface. One click to enable BGP with the correct Router ID, AS number, and peer configuration for your SD-WAN fabric.
          </p>
          <NeButton
            kind="primary"
            class="mt-3"
            :loading="autoConfiguring"
            :disabled="autoConfiguring"
            @click="autoConfigureSdwan"
          >
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'wand-magic-sparkles']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Auto-Configure BGP for SD-WAN
          </NeButton>
        </div>
      </div>
    </div>

    <!-- Global Configuration Section -->
    <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <div class="mb-4 flex items-center justify-between">
        <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Global Configuration</h4>
        <NeButton
          v-if="bgpEnabled"
          kind="secondary"
          size="sm"
          :loading="autoConfiguring"
          :disabled="autoConfiguring"
          @click="autoConfigureSdwan"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'wand-magic-sparkles']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Re-detect SD-WAN Peers
        </NeButton>
      </div>

      <!-- Global error notification -->
      <NeInlineNotification
        v-if="globalError.title"
        kind="error"
        :title="globalError.title"
        :description="globalError.description"
        class="mb-4"
      />

      <!-- Enable/Disable toggle -->
      <NeToggle
        v-model="bgpEnabled"
        :label="bgpEnabled ? 'Enabled' : 'Disabled'"
        :topLabel="'BGP Service'"
        class="mb-5"
      />

      <!-- Config form (only shown when enabled) -->
      <template v-if="bgpEnabled">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <!-- Router ID -->
          <NeTextInput
            v-model.trim="routerId"
            :label="t('Router ID')"
            placeholder="e.g. 10.0.0.1"
            :helperText="t('Unique router identifier in IPv4 format')"
            :invalidMessage="globalErrorBag.routerId"
          />

          <!-- Router AS -->
          <NeTextInput
            v-model.trim="routerAs"
            :label="t('Router AS')"
            placeholder="e.g. 65001"
            :helperText="t('Autonomous system number (1-4294967295)')"
            :invalidMessage="globalErrorBag.routerAs"
          />
        </div>

        <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:gap-6">
          <NeToggle
            v-model="redistributeConnected"
            :label="redistributeConnected ? 'Enabled' : 'Disabled'"
            :topLabel="'Redistribute Connected'"
          />
          <NeToggle
            v-model="redistributeStatic"
            :label="redistributeStatic ? 'Enabled' : 'Disabled'"
            :topLabel="'Redistribute Static'"
          />
        </div>

        <!-- BGP Timers -->
        <div class="mt-4">
          <h5 class="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">BGP Timers</h5>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NeTextInput
              v-model.trim="timersKeepalive"
              :label="t('Keepalive Interval (seconds)')"
              placeholder="60"
              :helperText="t('How often to send keepalive messages (default: 60s)')"
            />
            <NeTextInput
              v-model.trim="timersHoldtime"
              :label="t('Hold Time (seconds)')"
              placeholder="180"
              :helperText="t('Time before declaring peer dead (default: 180s, typically 3x keepalive)')"
            />
          </div>
        </div>

        <!-- Advanced Global Options -->
        <div class="mt-4">
          <h5 class="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Advanced Options</h5>
          <div class="flex flex-col gap-3 sm:flex-row sm:gap-6">
            <NeToggle
              v-model="logNeighborChanges"
              :label="logNeighborChanges ? 'Enabled' : 'Disabled'"
              :topLabel="'Log Neighbor Changes'"
            />
            <NeToggle
              v-model="gracefulRestart"
              :label="gracefulRestart ? 'Enabled' : 'Disabled'"
              :topLabel="'Graceful Restart'"
            />
            <NeToggle
              v-model="deterministicMed"
              :label="deterministicMed ? 'Enabled' : 'Disabled'"
              :topLabel="'Deterministic MED'"
            />
          </div>
          <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NeTextInput
              v-model.trim="defaultLocalPref"
              :label="t('Default Local Preference')"
              placeholder="100"
              :helperText="t('Default local preference for received routes (default: 100)')"
            />
          </div>
        </div>

        <!-- BFD (Bidirectional Forwarding Detection) -->
        <div class="mt-4">
          <h5 class="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            BFD (Fast Failure Detection)
          </h5>
          <p class="mb-3 text-xs text-gray-400 dark:text-gray-500">
            Sub-second BGP peer failure detection. Without BFD, peer death takes up to 180s (hold timer).
            With BFD, detection drops to ~900ms (300ms x 3 multiplier).
          </p>
          <div class="flex flex-col gap-3 sm:flex-row sm:gap-6">
            <NeToggle
              v-model="bfdEnabled"
              :label="bfdEnabled ? 'Enabled' : 'Disabled'"
              :topLabel="'BFD'"
            />
          </div>
          <div v-if="bfdEnabled" class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <NeTextInput
              v-model.trim="bfdMinRx"
              :label="t('Min Receive Interval (ms)')"
              placeholder="300"
              :helperText="t('50-60000ms, default 300')"
            />
            <NeTextInput
              v-model.trim="bfdMinTx"
              :label="t('Min Transmit Interval (ms)')"
              placeholder="300"
              :helperText="t('50-60000ms, default 300')"
            />
            <NeTextInput
              v-model.trim="bfdDetectMultiplier"
              :label="t('Detect Multiplier')"
              placeholder="3"
              :helperText="t('2-255, default 3. Detection time = interval x multiplier')"
            />
          </div>
        </div>
      </template>

      <!-- Save button -->
      <div class="mt-5 flex justify-end">
        <NeButton
          kind="primary"
          :loading="savingGlobal"
          :disabled="savingGlobal"
          @click.prevent="saveGlobalConfig"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('common.save') }}
        </NeButton>
      </div>
    </div>

    <!-- Neighbors Section (only when enabled) -->
    <template v-if="bgpEnabled">
      <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Neighbors</h4>
          <NeButton kind="primary" @click="openAddNeighbor">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Add Neighbor
          </NeButton>
        </div>

        <!-- Empty state -->
        <NeEmptyState
          v-if="neighbors.length === 0"
          :title="t('No BGP neighbors configured')"
          :description="t('Add a BGP neighbor to start peering with other routers.')"
          :icon="['fas', 'diagram-project']"
          class="py-6"
        />

        <!-- Neighbors table -->
        <NeTable v-else cardBreakpoint="md" ariaLabel="BGP Neighbors Table">
          <NeTableHead>
            <NeTableHeadCell>Name</NeTableHeadCell>
            <NeTableHeadCell>Neighbor IP</NeTableHeadCell>
            <NeTableHeadCell>Neighbor AS</NeTableHeadCell>
            <NeTableHeadCell>Interface</NeTableHeadCell>
            <NeTableHeadCell>Local Pref</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="neighbor in neighbors" :key="neighbor.name">
              <NeTableCell data-label="Name">
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ neighbor.name }}</span>
              </NeTableCell>
              <NeTableCell data-label="Neighbor IP">
                <span class="font-mono text-sm text-gray-700 dark:text-gray-300">{{ neighbor.neighbor_ip }}</span>
              </NeTableCell>
              <NeTableCell data-label="Neighbor AS">
                {{ neighbor.neighbor_as }}
              </NeTableCell>
              <NeTableCell data-label="Interface">
                {{ neighbor.interface || '-' }}
              </NeTableCell>
              <NeTableCell data-label="Local Pref">
                <span v-if="neighbor.local_pref" class="font-mono text-sm">{{ neighbor.local_pref }}</span>
                <span v-else class="text-gray-400">-</span>
              </NeTableCell>
              <NeTableCell data-label="Status">
                <NeBadge
                  :kind="neighbor.enabled !== '0' ? 'success' : 'secondary'"
                  :text="neighbor.enabled !== '0' ? 'Enabled' : 'Disabled'"
                />
              </NeTableCell>
              <NeTableCell data-label="Actions">
                <div class="flex items-center gap-2">
                  <NeButton size="sm" kind="tertiary" @click="openEditNeighbor(neighbor)">
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                  </NeButton>
                  <NeButton size="sm" kind="tertiary" @click="confirmDeleteNeighbor(neighbor)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- Networks Section -->
      <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Networks</h4>
          <NeButton kind="primary" @click="openAddNetwork">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Add Network
          </NeButton>
        </div>

        <!-- Empty state -->
        <NeEmptyState
          v-if="networks.length === 0"
          :title="t('No BGP networks configured')"
          :description="t('Add a network to advertise via BGP.')"
          :icon="['fas', 'network-wired']"
          class="py-6"
        />

        <!-- Networks table -->
        <NeTable v-else cardBreakpoint="md" ariaLabel="BGP Networks Table">
          <NeTableHead>
            <NeTableHeadCell>Name</NeTableHeadCell>
            <NeTableHeadCell>Network (CIDR)</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="net in networks" :key="net.name">
              <NeTableCell data-label="Name">
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ net.name }}</span>
              </NeTableCell>
              <NeTableCell data-label="Network">
                <span class="font-mono text-sm text-gray-700 dark:text-gray-300">{{ net.network }}</span>
              </NeTableCell>
              <NeTableCell data-label="Status">
                <NeBadge
                  :kind="net.enabled !== '0' ? 'success' : 'secondary'"
                  :text="net.enabled !== '0' ? 'Enabled' : 'Disabled'"
                />
              </NeTableCell>
              <NeTableCell data-label="Actions">
                <div class="flex items-center gap-2">
                  <NeButton size="sm" kind="tertiary" @click="openEditNetwork(net)">
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                  </NeButton>
                  <NeButton size="sm" kind="tertiary" @click="confirmDeleteNetwork(net)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- Prefix Lists Section -->
      <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <div>
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Prefix Lists</h4>
            <p class="text-xs text-gray-500 dark:text-gray-400">Filter routes by network prefix. Entries with the same List Name form one prefix-list.</p>
          </div>
          <NeButton kind="primary" @click="openAddPrefixList">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Add Entry
          </NeButton>
        </div>

        <NeEmptyState
          v-if="prefixLists.length === 0"
          :title="t('No prefix lists configured')"
          :description="t('Add prefix-list entries to filter routes by network prefix.')"
          :icon="['fas', 'filter']"
          class="py-6"
        />

        <NeTable v-else cardBreakpoint="md" ariaLabel="BGP Prefix Lists Table">
          <NeTableHead>
            <NeTableHeadCell>List Name</NeTableHeadCell>
            <NeTableHeadCell>Seq</NeTableHeadCell>
            <NeTableHeadCell>Action</NeTableHeadCell>
            <NeTableHeadCell>Network</NeTableHeadCell>
            <NeTableHeadCell>GE</NeTableHeadCell>
            <NeTableHeadCell>LE</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="pl in prefixLists" :key="pl.name">
              <NeTableCell data-label="List Name">
                <NeBadge kind="info" :text="pl.list_name" />
              </NeTableCell>
              <NeTableCell data-label="Seq">{{ pl.seq }}</NeTableCell>
              <NeTableCell data-label="Action">
                <NeBadge :kind="pl.action === 'permit' ? 'success' : 'error'" :text="pl.action" />
              </NeTableCell>
              <NeTableCell data-label="Network">
                <span class="font-mono text-sm">{{ pl.network }}</span>
              </NeTableCell>
              <NeTableCell data-label="GE">{{ pl.ge || '-' }}</NeTableCell>
              <NeTableCell data-label="LE">{{ pl.le || '-' }}</NeTableCell>
              <NeTableCell data-label="Actions">
                <div class="flex items-center gap-2">
                  <NeButton size="sm" kind="tertiary" @click="openEditPrefixList(pl)">
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                  </NeButton>
                  <NeButton size="sm" kind="tertiary" @click="confirmDeletePrefixList(pl)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- Route Maps Section -->
      <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <div>
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Route Maps</h4>
            <p class="text-xs text-gray-500 dark:text-gray-400">Flexible route policies with match conditions and set actions. Entries with the same Map Name form one route-map.</p>
          </div>
          <NeButton kind="primary" @click="openAddRouteMap">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Add Entry
          </NeButton>
        </div>

        <NeEmptyState
          v-if="routeMaps.length === 0"
          :title="t('No route maps configured')"
          :description="t('Add route-map entries to create flexible routing policies.')"
          :icon="['fas', 'route']"
          class="py-6"
        />

        <NeTable v-else cardBreakpoint="md" ariaLabel="BGP Route Maps Table">
          <NeTableHead>
            <NeTableHeadCell>Map Name</NeTableHeadCell>
            <NeTableHeadCell>Seq</NeTableHeadCell>
            <NeTableHeadCell>Action</NeTableHeadCell>
            <NeTableHeadCell>Match</NeTableHeadCell>
            <NeTableHeadCell>Set</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="rm in routeMaps" :key="rm.name">
              <NeTableCell data-label="Map Name">
                <NeBadge kind="info" :text="rm.map_name" />
              </NeTableCell>
              <NeTableCell data-label="Seq">{{ rm.seq }}</NeTableCell>
              <NeTableCell data-label="Action">
                <NeBadge :kind="rm.action === 'permit' ? 'success' : 'error'" :text="rm.action" />
              </NeTableCell>
              <NeTableCell data-label="Match">
                <span class="text-xs text-gray-600 dark:text-gray-300">
                  {{ rm.match_prefix_list ? `prefix-list: ${rm.match_prefix_list}` : '' }}
                  {{ rm.match_community ? `community: ${rm.match_community}` : '' }}
                  {{ rm.match_interface ? `interface: ${rm.match_interface}` : '' }}
                  {{ !rm.match_prefix_list && !rm.match_community && !rm.match_interface ? '-' : '' }}
                </span>
              </NeTableCell>
              <NeTableCell data-label="Set">
                <span class="text-xs text-gray-600 dark:text-gray-300">
                  {{ [
                    rm.set_local_pref ? `local-pref: ${rm.set_local_pref}` : '',
                    rm.set_metric ? `metric: ${rm.set_metric}` : '',
                    rm.set_weight ? `weight: ${rm.set_weight}` : '',
                    rm.set_as_prepend ? `as-prepend: ${rm.set_as_prepend}` : '',
                    rm.set_origin ? `origin: ${rm.set_origin}` : '',
                    rm.set_next_hop ? `next-hop: ${rm.set_next_hop}` : '',
                    rm.set_community ? `community: ${rm.set_community}` : ''
                  ].filter(Boolean).join(', ') || '-' }}
                </span>
              </NeTableCell>
              <NeTableCell data-label="Actions">
                <div class="flex items-center gap-2">
                  <NeButton size="sm" kind="tertiary" @click="openEditRouteMap(rm)">
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                  </NeButton>
                  <NeButton size="sm" kind="tertiary" @click="confirmDeleteRouteMap(rm)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>

    <!-- Neighbor Side Drawer -->
    <NeSideDrawer
      :isShown="showNeighborDrawer"
      :title="isEditingNeighbor ? t('Edit Neighbor') : t('Add Neighbor')"
      :closeAriaLabel="t('common.close')"
      @close="showNeighborDrawer = false"
    >
      <!-- Drawer error notification -->
      <NeInlineNotification
        v-if="neighborError.title"
        kind="error"
        :title="neighborError.title"
        :description="neighborError.description"
        class="mb-4"
      />

      <form class="space-y-5" @submit.prevent="saveNeighbor">
        <!-- Section Name (only for add mode) -->
        <NeTextInput
          v-if="!isEditingNeighbor"
          v-model="neighborFormName"
          :label="t('Name')"
          placeholder="e.g. peer_router1"
          :helperText="t('UCI section name (letters, numbers, underscores only)')"
          :invalidMessage="neighborErrorBag.name"
        />

        <!-- Neighbor IP -->
        <NeTextInput
          v-model="neighborFormIp"
          :label="t('Neighbor IP')"
          placeholder="e.g. 10.0.0.2 or 2001:db8::1"
          :helperText="t('IPv4 or IPv6 address of the BGP peer')"
          :invalidMessage="neighborErrorBag.ip"
        />

        <!-- Neighbor AS -->
        <NeTextInput
          v-model="neighborFormAs"
          :label="t('Neighbor AS')"
          placeholder="e.g. 65002"
          :helperText="t('Autonomous system number (1-4294967295)')"
          :invalidMessage="neighborErrorBag.as"
        />

        <!-- Interface (optional) — dropdown with bond + WAN interfaces -->
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">
            {{ t('Interface') }}
            <span class="ml-1 text-xs font-normal text-gray-400">{{ t('common.optional') }}</span>
          </label>
          <select
            v-model="neighborFormInterface"
            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="">{{ t('-- None --') }}</option>
            <optgroup v-if="routingInterfaces.filter(i => i.type === 'bond').length" :label="t('Bonding Interfaces')">
              <option v-for="iface in routingInterfaces.filter(i => i.type === 'bond')" :key="iface.name" :value="iface.name">
                {{ iface.label }}
              </option>
            </optgroup>
            <optgroup v-if="routingInterfaces.filter(i => i.type === 'wan').length" :label="t('WAN / LAN Interfaces')">
              <option v-for="iface in routingInterfaces.filter(i => i.type === 'wan')" :key="iface.name" :value="iface.name">
                {{ iface.label }}
              </option>
            </optgroup>
          </select>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {{ t('Sets update-source for the BGP peer. Use bonding interfaces for SD-WAN overlay peering.') }}
          </p>
        </div>

        <!-- Password (optional) -->
        <NeTextInput
          v-model="neighborFormPassword"
          :label="t('Password')"
          placeholder="MD5 authentication password"
          :helperText="t('MD5 authentication password for the BGP session')"
          :optionalLabel="t('common.optional')"
          optional
          type="password"
        />

        <!-- Description (optional) -->
        <NeTextInput
          v-model="neighborFormDescription"
          :label="t('Description')"
          placeholder="e.g. DC Hub Router"
          :helperText="t('Human-readable label for this peer')"
          :optionalLabel="t('common.optional')"
          optional
        />

        <!-- Advanced Options separator -->
        <h5 class="border-t border-gray-200 pt-4 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400">
          Advanced Options
        </h5>

        <!-- eBGP Multihop -->
        <NeTextInput
          v-model="neighborFormEbgpMultihop"
          :label="t('eBGP Multihop (TTL)')"
          placeholder="e.g. 2"
          :helperText="t('Number of hops to reach the neighbor (1-255). Required for non-directly-connected eBGP peers.')"
          :optionalLabel="t('common.optional')"
          optional
        />

        <!-- Local Preference (DC/DR) -->
        <NeTextInput
          v-model="neighborFormLocalPref"
          :label="t('Local Preference')"
          placeholder="e.g. 200"
          :helperText="t('Higher value = preferred path. Use 200 for DC primary, 100 for DR backup. Applied to routes received from this peer.')"
          :optionalLabel="t('common.optional')"
          optional
        />

        <!-- Default Originate -->
        <NeToggle
          v-model="neighborFormDefaultOriginate"
          :label="neighborFormDefaultOriginate ? t('Enabled') : t('Disabled')"
          :topLabel="t('Advertise Default Route')"
        />
        <p class="mt--2 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Advertise a default route (0.0.0.0/0) to this neighbor. Enable on hub routers for spoke reachability.') }}
        </p>

        <!-- Route Filtering separator -->
        <h5 class="border-t border-gray-200 pt-4 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400">
          Route Filtering
        </h5>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <!-- Route Map In -->
          <div>
            <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Route Map In</label>
            <select v-model="neighborFormRouteMapIn" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
              <option value="">-- None --</option>
              <option v-for="rm in routeMapNames" :key="rm" :value="rm">{{ rm }}</option>
            </select>
          </div>
          <!-- Route Map Out -->
          <div>
            <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Route Map Out</label>
            <select v-model="neighborFormRouteMapOut" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
              <option value="">-- None --</option>
              <option v-for="rm in routeMapNames" :key="rm" :value="rm">{{ rm }}</option>
            </select>
          </div>
          <!-- Prefix List In -->
          <div>
            <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Prefix List In</label>
            <select v-model="neighborFormPrefixListIn" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
              <option value="">-- None --</option>
              <option v-for="pl in prefixListNames" :key="pl" :value="pl">{{ pl }}</option>
            </select>
          </div>
          <!-- Prefix List Out -->
          <div>
            <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Prefix List Out</label>
            <select v-model="neighborFormPrefixListOut" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
              <option value="">-- None --</option>
              <option v-for="pl in prefixListNames" :key="pl" :value="pl">{{ pl }}</option>
            </select>
          </div>
        </div>

        <!-- Advanced Peer Options separator -->
        <h5 class="border-t border-gray-200 pt-4 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400">
          Advanced Peer Options
        </h5>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NeTextInput
            v-model="neighborFormWeight"
            :label="t('Weight')"
            placeholder="e.g. 100"
            :helperText="t('Cisco-style weight for path selection (0-65535)')"
            :optionalLabel="t('common.optional')"
            optional
          />
          <NeTextInput
            v-model="neighborFormMaximumPrefix"
            :label="t('Maximum Prefix')"
            placeholder="e.g. 1000"
            :helperText="t('Max number of prefixes accepted from this peer')"
            :optionalLabel="t('common.optional')"
            optional
          />
          <NeTextInput
            v-model="neighborFormAllowasIn"
            :label="t('Allow AS In')"
            placeholder="e.g. 3"
            :helperText="t('Allow own AS in path up to N times (1-10)')"
            :optionalLabel="t('common.optional')"
            optional
          />
          <div>
            <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Send Community</label>
            <select v-model="neighborFormSendCommunity" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
              <option value="">-- None --</option>
              <option value="standard">Standard</option>
              <option value="extended">Extended</option>
              <option value="both">Both</option>
              <option value="large">Large</option>
              <option value="all">All</option>
            </select>
          </div>
        </div>

        <div class="mt-3 flex flex-col gap-3 sm:flex-row sm:gap-6">
          <NeToggle
            v-model="neighborFormNextHopSelf"
            :label="neighborFormNextHopSelf ? t('Enabled') : t('Disabled')"
            :topLabel="t('Next-Hop Self')"
          />
          <NeToggle
            v-model="neighborFormSoftReconfigInbound"
            :label="neighborFormSoftReconfigInbound ? t('Enabled') : t('Disabled')"
            :topLabel="t('Soft Reconfig Inbound')"
          />
          <NeToggle
            v-model="neighborFormRemovePrivateAs"
            :label="neighborFormRemovePrivateAs ? t('Enabled') : t('Disabled')"
            :topLabel="t('Remove Private AS')"
          />
        </div>

        <!-- Enabled toggle -->
        <NeToggle
          v-model="neighborFormEnabled"
          :label="neighborFormEnabled ? t('Enabled') : t('Disabled')"
          :topLabel="t('Status')"
        />

        <!-- Action buttons -->
        <div class="flex justify-end gap-3 pt-2">
          <NeButton kind="tertiary" @click.prevent="showNeighborDrawer = false">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton
            kind="primary"
            :loading="savingNeighbor"
            :disabled="savingNeighbor"
            @click.prevent="saveNeighbor"
          >
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ isEditingNeighbor ? t('common.save') : t('Add Neighbor') }}
          </NeButton>
        </div>
      </form>
    </NeSideDrawer>

    <!-- Network Side Drawer -->
    <NeSideDrawer
      :isShown="showNetworkDrawer"
      :title="isEditingNetwork ? t('Edit Network') : t('Add Network')"
      :closeAriaLabel="t('common.close')"
      @close="showNetworkDrawer = false"
    >
      <!-- Drawer error notification -->
      <NeInlineNotification
        v-if="networkError.title"
        kind="error"
        :title="networkError.title"
        :description="networkError.description"
        class="mb-4"
      />

      <form class="space-y-5" @submit.prevent="saveNetwork">
        <!-- Section Name -->
        <NeTextInput
          v-model="networkFormName"
          :label="t('Name')"
          placeholder="e.g. lan_network"
          :helperText="t('UCI section name (letters, numbers, underscores only)')"
          :invalidMessage="networkErrorBag.name"
          :disabled="isEditingNetwork"
        />

        <!-- Network CIDR -->
        <NeTextInput
          v-model="networkFormNetwork"
          :label="t('Network (CIDR)')"
          placeholder="e.g. 10.0.0.0/8 or 2001:db8::/32"
          :helperText="t('IPv4 or IPv6 network in CIDR notation to advertise via BGP')"
          :invalidMessage="networkErrorBag.network"
        />

        <!-- Enabled toggle -->
        <NeToggle
          v-model="networkFormEnabled"
          :label="networkFormEnabled ? t('Enabled') : t('Disabled')"
          :topLabel="t('Status')"
        />

        <!-- Action buttons -->
        <div class="flex justify-end gap-3 pt-2">
          <NeButton kind="tertiary" @click.prevent="showNetworkDrawer = false">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton
            kind="primary"
            :loading="savingNetwork"
            :disabled="savingNetwork"
            @click.prevent="saveNetwork"
          >
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ isEditingNetwork ? t('common.save') : t('Add Network') }}
          </NeButton>
        </div>
      </form>
    </NeSideDrawer>

    <!-- Delete Neighbor Modal -->
    <DeleteModal
      :visible="showDeleteNeighbor"
      title="Delete Neighbor"
      deleteButtonLabel="Delete Neighbor"
      errorNotificationTitle="Cannot delete neighbor"
      :deleteFunction="doDeleteNeighbor"
      @close="showDeleteNeighbor = false"
      @reloadData="onNeighborDeleted"
    >
      <p class="text-sm text-gray-500 dark:text-gray-400">
        Are you sure you want to delete the BGP neighbor
        <strong class="text-gray-900 dark:text-gray-100">{{ deletingNeighborLabel }}</strong>?
        This action cannot be undone.
      </p>
    </DeleteModal>

    <!-- Delete Network Modal -->
    <DeleteModal
      :visible="showDeleteNetwork"
      title="Delete Network"
      deleteButtonLabel="Delete Network"
      errorNotificationTitle="Cannot delete network"
      :deleteFunction="doDeleteNetwork"
      @close="showDeleteNetwork = false"
      @reloadData="onNetworkDeleted"
    >
      <p class="text-sm text-gray-500 dark:text-gray-400">
        Are you sure you want to delete the BGP network
        <strong class="text-gray-900 dark:text-gray-100">{{ deletingNetworkLabel }}</strong>?
        This action cannot be undone.
      </p>
    </DeleteModal>

    <!-- Prefix List Side Drawer -->
    <NeSideDrawer
      :isShown="showPrefixListDrawer"
      :title="isEditingPrefixList ? t('Edit Prefix List Entry') : t('Add Prefix List Entry')"
      :closeAriaLabel="t('common.close')"
      @close="showPrefixListDrawer = false"
    >
      <NeInlineNotification
        v-if="prefixListError.title"
        kind="error"
        :title="prefixListError.title"
        :description="prefixListError.description"
        class="mb-4"
      />
      <form class="space-y-5" @submit.prevent="savePrefixList">
        <NeTextInput
          v-if="!isEditingPrefixList"
          v-model="plFormName"
          :label="t('UCI Name')"
          placeholder="e.g. pl_rfc1918_1"
          :helperText="t('Unique section identifier (letters, numbers, underscores)')"
          :invalidMessage="prefixListErrorBag.name"
        />
        <NeTextInput
          v-model="plFormListName"
          :label="t('List Name')"
          placeholder="e.g. ALLOW_RFC1918"
          :helperText="t('Entries with the same list name form one prefix-list')"
          :invalidMessage="prefixListErrorBag.list_name"
        />
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NeTextInput
            v-model="plFormSeq"
            :label="t('Sequence')"
            placeholder="10"
            :helperText="t('Order within the prefix-list (1-65535)')"
            :invalidMessage="prefixListErrorBag.seq"
          />
          <div>
            <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Action</label>
            <select v-model="plFormAction" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
              <option value="permit">Permit</option>
              <option value="deny">Deny</option>
            </select>
          </div>
        </div>
        <NeTextInput
          v-model="plFormNetwork"
          :label="t('Network')"
          placeholder="e.g. 10.0.0.0/8 or any"
          :helperText="t('CIDR notation or \'any\' to match all')"
          :invalidMessage="prefixListErrorBag.network"
        />
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NeTextInput
            v-model="plFormGe"
            :label="t('GE (Greater or Equal)')"
            placeholder="e.g. 16"
            :helperText="t('Minimum prefix length (0-32)')"
            :optionalLabel="t('common.optional')"
            optional
          />
          <NeTextInput
            v-model="plFormLe"
            :label="t('LE (Less or Equal)')"
            placeholder="e.g. 24"
            :helperText="t('Maximum prefix length (0-32)')"
            :optionalLabel="t('common.optional')"
            optional
          />
        </div>
        <div class="flex justify-end gap-3 pt-2">
          <NeButton kind="tertiary" @click.prevent="showPrefixListDrawer = false">{{ t('common.cancel') }}</NeButton>
          <NeButton kind="primary" :loading="savingPrefixList" :disabled="savingPrefixList" @click.prevent="savePrefixList">
            <template #prefix><FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" /></template>
            {{ isEditingPrefixList ? t('common.save') : t('Add Entry') }}
          </NeButton>
        </div>
      </form>
    </NeSideDrawer>

    <!-- Route Map Side Drawer -->
    <NeSideDrawer
      :isShown="showRouteMapDrawer"
      :title="isEditingRouteMap ? t('Edit Route Map Entry') : t('Add Route Map Entry')"
      :closeAriaLabel="t('common.close')"
      @close="showRouteMapDrawer = false"
    >
      <NeInlineNotification
        v-if="routeMapError.title"
        kind="error"
        :title="routeMapError.title"
        :description="routeMapError.description"
        class="mb-4"
      />
      <form class="space-y-5" @submit.prevent="saveRouteMap">
        <NeTextInput
          v-if="!isEditingRouteMap"
          v-model="rmFormName"
          :label="t('UCI Name')"
          placeholder="e.g. rm_set_pref_1"
          :helperText="t('Unique section identifier (letters, numbers, underscores)')"
          :invalidMessage="routeMapErrorBag.name"
        />
        <NeTextInput
          v-model="rmFormMapName"
          :label="t('Map Name')"
          placeholder="e.g. SET_LPREF_200"
          :helperText="t('Entries with the same map name form one route-map')"
          :invalidMessage="routeMapErrorBag.map_name"
        />
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NeTextInput
            v-model="rmFormSeq"
            :label="t('Sequence')"
            placeholder="10"
            :helperText="t('Order within the route-map (1-65535)')"
            :invalidMessage="routeMapErrorBag.seq"
          />
          <div>
            <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Action</label>
            <select v-model="rmFormAction" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
              <option value="permit">Permit</option>
              <option value="deny">Deny</option>
            </select>
          </div>
        </div>

        <!-- Match Conditions -->
        <h5 class="border-t border-gray-200 pt-4 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400">
          Match Conditions
        </h5>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Match Prefix List</label>
          <select v-model="rmFormMatchPrefixList" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
            <option value="">-- None --</option>
            <option v-for="pl in prefixListNames" :key="pl" :value="pl">{{ pl }}</option>
          </select>
        </div>
        <NeTextInput
          v-model="rmFormMatchCommunity"
          :label="t('Match Community')"
          placeholder="e.g. 65001:100"
          :optionalLabel="t('common.optional')"
          optional
        />
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Match Interface</label>
          <select v-model="rmFormMatchInterface" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
            <option value="">-- None --</option>
            <option v-for="iface in routingInterfaces" :key="iface.name" :value="iface.name">{{ iface.label }}</option>
          </select>
        </div>

        <!-- Set Actions -->
        <h5 class="border-t border-gray-200 pt-4 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400">
          Set Actions
        </h5>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NeTextInput v-model="rmFormSetLocalPref" :label="t('Set Local Preference')" placeholder="e.g. 200" :optionalLabel="t('common.optional')" optional />
          <NeTextInput v-model="rmFormSetMetric" :label="t('Set Metric (MED)')" placeholder="e.g. 100" :optionalLabel="t('common.optional')" optional />
          <NeTextInput v-model="rmFormSetWeight" :label="t('Set Weight')" placeholder="e.g. 200" :optionalLabel="t('common.optional')" optional />
          <NeTextInput v-model="rmFormSetCommunity" :label="t('Set Community')" placeholder="e.g. 65001:100" :optionalLabel="t('common.optional')" optional />
          <NeTextInput v-model="rmFormSetAsPrepend" :label="t('Set AS Path Prepend')" placeholder="e.g. 65001 65001" :optionalLabel="t('common.optional')" optional />
          <NeTextInput v-model="rmFormSetNextHop" :label="t('Set Next-Hop')" placeholder="e.g. 10.0.0.1" :optionalLabel="t('common.optional')" optional />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">Set Origin</label>
          <select v-model="rmFormSetOrigin" class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100">
            <option value="">-- None --</option>
            <option value="igp">IGP</option>
            <option value="egp">EGP</option>
            <option value="incomplete">Incomplete</option>
          </select>
        </div>

        <div class="flex justify-end gap-3 pt-2">
          <NeButton kind="tertiary" @click.prevent="showRouteMapDrawer = false">{{ t('common.cancel') }}</NeButton>
          <NeButton kind="primary" :loading="savingRouteMap" :disabled="savingRouteMap" @click.prevent="saveRouteMap">
            <template #prefix><FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" /></template>
            {{ isEditingRouteMap ? t('common.save') : t('Add Entry') }}
          </NeButton>
        </div>
      </form>
    </NeSideDrawer>

    <!-- Delete Prefix List Modal -->
    <DeleteModal
      :visible="showDeletePrefixList"
      title="Delete Prefix List Entry"
      deleteButtonLabel="Delete Entry"
      errorNotificationTitle="Cannot delete prefix list entry"
      :deleteFunction="doDeletePrefixList"
      @close="showDeletePrefixList = false"
      @reloadData="onPrefixListDeleted"
    >
      <p class="text-sm text-gray-500 dark:text-gray-400">
        Are you sure you want to delete the prefix-list entry
        <strong class="text-gray-900 dark:text-gray-100">{{ deletingPrefixListLabel }}</strong>?
      </p>
    </DeleteModal>

    <!-- Delete Route Map Modal -->
    <DeleteModal
      :visible="showDeleteRouteMap"
      title="Delete Route Map Entry"
      deleteButtonLabel="Delete Entry"
      errorNotificationTitle="Cannot delete route map entry"
      :deleteFunction="doDeleteRouteMap"
      @close="showDeleteRouteMap = false"
      @reloadData="onRouteMapDeleted"
    >
      <p class="text-sm text-gray-500 dark:text-gray-400">
        Are you sure you want to delete the route-map entry
        <strong class="text-gray-900 dark:text-gray-100">{{ deletingRouteMapLabel }}</strong>?
      </p>
    </DeleteModal>
  </template>
</template>
