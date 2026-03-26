//  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import { ubusCall } from '@/lib/standalone/ubus'

// Response wrapper types
interface ApiResponse<T> {
  result?: T
  error?: string | { message: string; references?: string[] }
  validation?: { errors: { parameter: string; message: string; value: string }[] }
}

// Status types
interface DaemonStatus {
  ts?: number
  uptime?: number
  node_id?: string
  role?: string
  session_mode?: string
  tun?: string
  tunnels?: number
  counters?: {
    rx_data?: number; tx_data?: number; tx_fails?: number; tx_retries?: number
    dedup_drops?: number; fec_recovered?: number; fec_sent?: number
    session_migrations?: number; retry_ring_drops?: number
  }
  links?: Record<string, any>
  overlay?: { enabled?: boolean; tun_name?: string; tun_addr4?: string; fec_mode?: string; encryption?: string; hub_ip?: string }
  ipsec?: Record<string, any>
  health_checks?: Record<string, any>
  qos?: QoSStats
  resequencing?: {
    enabled?: boolean; window?: number; max_delay_ms?: number; buffered?: number
    reorder_count?: number; delivered?: number; behind_drops?: number
  }
  routing?: { active_rules?: number; default_policy?: string; breakout_enabled?: boolean; rules?: Record<string, any> }
  steering_policies?: Record<string, any>
  tier_matrix?: Record<string, any>
  tunnel_details?: Array<{
    tunnel_id: number; tun_name: string; tun_addr4: string; state: string
    connected_links: number; peer_addrs: Record<string, string>
    tx_data: number; rx_data: number; uptime: number
    connected_peers?: Array<{
      overlay_ip: string; connected_links: number; links: Record<string, string>
      wan_links?: Array<{ ip: string; status: string }>; wan_up: number; wan_total: number
    }>
  }>
}

interface QoSStats {
  enabled?: boolean
  mode?: string
  tun_bandwidth?: string
  dscp_marking?: boolean
  tins?: Record<string, Record<string, { packets: number; bytes: number; drops: number; backlog_pkt: number }>>
  wan_stats?: Record<string, any>
}

interface QoSConfig {
  enabled: string
  mode: string
  bandwidth: string
  dscp_marking: string
  member_bandwidth: Record<string, string>
  stats?: QoSStats
}

interface VRFConfig {
  name: string
  vrf_id: string
  table_id: string
  rd: string
  rt_import: string
  rt_export: string
  interfaces: string[]
  enabled: string
}

interface VRFBGPConfig {
  name: string
  vrf_name: string
  bgp_as: string
  rd: string
  rt_import: string
  rt_export: string
}

interface VRFStatus {
  name: string
  table_id: string
  state: string
  interfaces: string[]
  routes: number
  bgp_configured: boolean
}

interface TenantConfig {
  id?: string
  name: string
  src_ip: string
  bandwidth: string
  priority: string
  enabled: string
  description: string
}

interface MemberConfig {
  name: string
  interface: string
  gateway?: string
  port: string
  weight: string
  priority: string
  cost: string
  zone: string
  enabled: string
  qos_bandwidth?: string
  ifname?: string
  dst_ip?: string // per-member hub destination IP (for MPLS+Internet hybrid WAN)
  link_type?: string // 'internet' | 'mpls' | 'generic'
}

interface PathMonitorConfig {
  name: string
  protocol: string
  server: string
  interval: string
  failtime: string
  recovertime: string
  target: string
  enabled: string
  members: string[]
  quality_tiers?: QualityTierConfig[]
  // SLA thresholds (0 = no limit)
  latency_max?: string
  jitter_max?: string
  loss_max?: string
  mos_min?: string
}

interface QualityTierConfig {
  name: string
  path_monitor: string
  tier_id: string
  latency_max: string
  jitter_max: string
  loss_max: string
  mos_min?: string
}

interface SteeringPolicyConfig {
  name: string
  enabled: string
  priority: string
  strategy: string
  action?: string
  src_ip?: string
  dst_ip?: string
  src_port?: string
  dst_port?: string
  protocol?: string
  dpi_app?: string
  dpi_category?: string
  traffic_class?: string
  dscp_mark?: string
  dscp_match?: string
  path_monitor?: string
  tier_id?: string
  path_preference: string[]
  min_trust_level?: string
  duplicate?: string
  fec?: string
  hold_down_time?: string
  link_cost_factor?: string
  sla_latency_max?: string
  sla_jitter_max?: string
  sla_loss_max?: string
  sla_mos_min?: string
  stats?: Record<string, any>
}

interface BGPPrefixListEntry {
  name: string
  list_name: string
  seq: string
  action: string
  network: string
  ge?: string
  le?: string
}

interface BGPRouteMapEntry {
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

interface BGPConfig {
  name: string
  enabled?: string
  router_as?: string
  router_id?: string
  redistribute_connected?: string
  redistribute_static?: string
  timers_keepalive?: string
  timers_holdtime?: string
  log_neighbor_changes?: string
  graceful_restart?: string
  default_local_pref?: string
  deterministic_med?: string
  neighbors: BGPNeighbor[]
  networks: BGPNetwork[]
  prefix_lists?: BGPPrefixListEntry[]
  route_maps?: BGPRouteMapEntry[]
  bfd_enabled?: string
  bfd_min_rx?: string
  bfd_min_tx?: string
  bfd_detect_multiplier?: string
}

interface BGPNeighbor {
  name: string
  neighbor_ip: string
  neighbor_as: string
  interface?: string
  password?: string
  enabled?: string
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

interface BGPNetwork {
  name: string
  network: string
  enabled?: string
}

interface OSPFConfig {
  name: string
  enabled?: string
  router_id?: string
  redistribute_connected?: string
  redistribute_static?: string
  redistribute_kernel?: string
  default_information_originate?: string
  default_information_always?: string
  default_information_metric?: string
  networks: OSPFNetwork[]
  interfaces: OSPFInterface[]
}

interface OSPFNetwork {
  name: string
  network: string
  area: string
  enabled?: string
}

interface OSPFInterface {
  name: string
  interface: string
  cost?: string
  network_type?: string
  hello_interval?: string
  dead_interval?: string
  passive?: string
  enabled?: string
}

interface RoutingInterface {
  name: string
  label: string
  type: 'wan' | 'bond'
}

interface IpsecConfig {
  name: string
  enabled?: string
  ike_encryption?: string
  ike_hash?: string
  ike_dh_group?: string
  esp_encryption?: string
  esp_hash?: string
  esp_dh_group?: string
  psk?: string
  overlay_hub?: string
  overlay_spoke?: string
  overlay_mask?: string
  xfrm_id?: string
  dpd_delay?: string
  rekey_time?: string
  status?: IpsecStatus
}

interface IpsecStatus {
  enabled?: boolean
  state?: string
  ike_sa?: string
  bytes_in?: number
  bytes_out?: number
  packets_in?: number
  packets_out?: number
  rekey_in?: number
  xfrm_interface?: string
  xfrm_mtu?: number
  overlay?: { local: string; remote: string }
  message?: string
}

export interface TunnelConfig {
  name: string
  tunnel_id: string
  tun_name: string
  tun_addr4: string
  tun_mtu: string
  hub_ip?: string
  hub_overlay?: string
  peer_node_id?: string
  auth_psk?: string
  enabled: string
  is_legacy?: boolean
  session_mode?: string
  fec_enabled?: string
  fec_adaptive?: string
  metric?: string
  cost?: string
  xfrm_id?: string
}

export interface TunnelListEntry {
  name: string
  tunnel_id: string
  tun_name: string
  tun_addr4: string
  hub_ip: string
  hub_overlay: string
  xfrm_id: string
  metric: string
  cost: string
  enabled: string
  is_legacy?: boolean
  health: {
    device_exists: boolean
    device_up: boolean
    operstate: string
    active_routes: string[]
    route_count: number
  }
}

interface OverlayStatus {
  ipsec: Record<string, any>
  tunnels: Record<string, any>
  config: {
    enabled: string
    role: string
    hub_ip: string
    tun_addr4: string
    tun_mtu: string
    fec_mode: string
    encryption: string
    ipsec_enabled: string
    wan_ips?: string[]
    wan_mode?: string // 'single' | 'dual' | 'mpls_internet'
  }
}

interface TierMatrixResult {
  matrix: Record<string, Record<string, { tier: number; latency_ms: number; jitter_ms: number; loss_pct: number; status: string }>>
  members: string[]
  monitors: string[]
  tiers: Record<string, any[]>
}

interface ValidationResult {
  valid: boolean
  errors: { field: string; message: string }[]
  summary: { members: number; path_monitors: number; quality_tiers: number; steering_policies: number }
}

interface DpiApp {
  tag: string
  [key: string]: any
}

// ===== Mesh / ADVPN types (local to composable) =====

interface WANEndpointInfo {
  ip: string
  port: number
  link_id?: number
}

interface SpokeEntry {
  overlay_ip: string
  nat_type: 'none' | 'eim' | 'symmetric'
  wan_endpoints: WANEndpointInfo[]
  online: boolean
  last_seen: string
}

interface ShortcutInfo {
  id: number
  peer_overlay: string
  state: 'offering' | 'negotiating' | 'punching' | 'establishing' | 'active' | 'tearing_down' | 'relay_fallback'
  type: 'direct' | 'relay'
  nat_type: string
  rtt_ms: number
  idle_seconds: number
  established_at: string
  links: Array<{ wan_ip: string; port: number; quality: string }>
}

interface MeshStatus {
  mesh_enabled: boolean
  active_shortcuts: number
  relay_count: number
  total_spokes: number
  shortcuts: ShortcutInfo[]
  spoke_registry: SpokeEntry[]
}

interface MeshConfig {
  mesh_enabled?: boolean
  shortcut_idle_timeout?: number
  shortcut_threshold?: number
  shortcut_max_active?: number
  shortcut_upnp_enabled?: boolean
}

export function useNsBonding() {
  // ubusCall returns the Axios res.data which is { code, data, message }
  // The actual RPCD output (with result/error) is inside .data
  // Unwrap so callers get { result: ... } or { error: ... } directly
  const call = <T = any>(method: string, payload: Record<string, any> = {}): Promise<ApiResponse<T>> =>
    ubusCall('ns.bonding', method, payload).then((res: any) => {
      // res = { code: 200, data: { result: ... }, message: "..." }
      return (res.data ?? res) as ApiResponse<T>
    })

  // ---- Status ----
  const getStatus = () => call<DaemonStatus>('get-status')
  const getConfiguration = () => call<Record<string, string>>('get-configuration')

  // ---- Overlay ----
  const getOverlayStatus = () => call<OverlayStatus>('get-overlay-status')
  const setOverlay = (data: Record<string, any>) => call('set-overlay', { data })

  // ---- Members ----
  const listMembers = () => call<MemberConfig[]>('list-members')
  const addMember = (name: string, data: Partial<MemberConfig>) => call('add-member', { name, data })
  const editMember = (name: string, data: Partial<MemberConfig>) => call('edit-member', { name, data })
  const deleteMember = (name: string) => call('delete-member', { name })

  // ---- Tunnels ----
  const listTunnels = () => call<TunnelConfig[]>('list-tunnels')
  const addTunnel = (name: string, data: Partial<TunnelConfig>) => call('add-tunnel', { name, data })
  const editTunnel = (name: string, data: Partial<TunnelConfig>) => call('edit-tunnel', { name, data })
  const deleteTunnel = (name: string) => call('delete-tunnel', { name })
  const getTunnelList = () => call<{ tunnels: TunnelListEntry[]; count: number }>('get-tunnel-list')

  // ---- Path Monitors ----
  const listPathMonitors = () => call<PathMonitorConfig[]>('list-path-monitors')
  const addPathMonitor = (name: string, data: Partial<PathMonitorConfig>) => call('add-path-monitor', { name, data })
  const editPathMonitor = (name: string, data: Partial<PathMonitorConfig>) => call('edit-path-monitor', { name, data })
  const deletePathMonitor = (name: string) => call('delete-path-monitor', { name })

  // ---- Quality Tiers ----
  const addQualityTier = (name: string, data: Partial<QualityTierConfig>) => call('add-quality-tier', { name, data })
  const editQualityTier = (name: string, data: Partial<QualityTierConfig>) => call('edit-quality-tier', { name, data })
  const deleteQualityTier = (name: string) => call('delete-quality-tier', { name })

  // ---- Steering Policies ----
  const listSteeringPolicies = () => call<SteeringPolicyConfig[]>('list-steering-policies')
  const addSteeringPolicy = (name: string, data: Partial<SteeringPolicyConfig>) => call('add-steering-policy', { name, data })
  const editSteeringPolicy = (name: string, data: Partial<SteeringPolicyConfig>) => call('edit-steering-policy', { name, data })
  const deleteSteeringPolicy = (name: string) => call('delete-steering-policy', { name })
  const reorderPolicies = (order: { name: string; priority: number }[]) => call('reorder-policies', { order })

  // ---- Tier Matrix ----
  const getTierMatrix = () => call<TierMatrixResult>('get-tier-matrix')

  // ---- Default Policy ----
  const setDefaultPolicy = (action: string, strategy?: string) => call('set-default-policy', { action, strategy: strategy || '' })

  // ---- DPI ----
  const getDpiApps = (query?: string) => call<DpiApp[]>('get-dpi-apps', { query: query || '' })

  // ---- Validation ----
  const validateConfig = () => call<ValidationResult>('validate-config')

  // ---- QoS ----
  const getQosStatus = () => call<QoSConfig>('get-qos-status')
  const setQosConfig = (data: Partial<QoSConfig>) => call('set-qos-config', { data })
  const getQosStats = () => call<QoSStats>('get-qos-stats')
  const applyQosTemplate = (template_id: string, policies: any[]) =>
    call('apply-qos-template', { data: { template_id, policies } })

  // ---- Tenants (Multi-tenant QoS) ----
  const listTenants = () => call<TenantConfig[]>('list-tenants')
  const addTenant = (data: Partial<TenantConfig>) => call('add-tenant', { data })
  const editTenant = (data: Partial<TenantConfig>) => call('edit-tenant', { data })
  const deleteTenant = (id: string) => call('delete-tenant', { data: { id } })
  const applyTenantQos = () => call<{ success: boolean; allocations: Record<string, string>; total: string }>('apply-tenant-qos')

  // ---- VRF ----
  const listVrf = () => call<VRFConfig[]>('list-vrf')
  const setVrf = (data: Partial<VRFConfig>) => call('set-vrf', { data })
  const deleteVrf = (name: string) => call('delete-vrf', { data: { name } })
  const getVrfStatus = () => call<VRFStatus[]>('get-vrf-status')
  const setBgpAddressFamily = (data: Partial<VRFBGPConfig>) => call('set-bgp-address-family', { data })
  const getBgpVrfList = () => call<VRFBGPConfig[]>('get-bgp-vrf-list')

  // ---- BGP ----
  const getBgpConfig = () => call<BGPConfig>('get-bgp-config')
  const setBgpConfig = (data: Partial<BGPConfig>) => call('set-bgp-config', { data })
  const addBgpNeighbor = (name: string, data: Partial<BGPNeighbor>) => call('add-bgp-neighbor', { name, data })
  const editBgpNeighbor = (name: string, data: Partial<BGPNeighbor>) => call('edit-bgp-neighbor', { name, data })
  const deleteBgpNeighbor = (name: string) => call('delete-bgp-neighbor', { name })
  const addBgpNetwork = (name: string, data: Partial<BGPNetwork>) => call('add-bgp-network', { name, data })
  const editBgpNetwork = (name: string, data: Partial<BGPNetwork>) => call('edit-bgp-network', { name, data })
  const deleteBgpNetwork = (name: string) => call('delete-bgp-network', { name })
  const getBgpStatus = () => call('get-bgp-status')
  const getBgpRoutes = () => call('get-bgp-routes')
  const getRoutingTable = () => call('get-routing-table')

  // ---- BGP Prefix Lists ----
  const listBgpPrefixLists = () => call<BGPPrefixListEntry[]>('list-bgp-prefix-lists')
  const addBgpPrefixList = (name: string, data: Partial<BGPPrefixListEntry>) => call('add-bgp-prefix-list', { name, data })
  const editBgpPrefixList = (name: string, data: Partial<BGPPrefixListEntry>) => call('edit-bgp-prefix-list', { name, data })
  const deleteBgpPrefixList = (name: string) => call('delete-bgp-prefix-list', { name })

  // ---- BGP Route Maps ----
  const listBgpRouteMaps = () => call<BGPRouteMapEntry[]>('list-bgp-route-maps')
  const addBgpRouteMap = (name: string, data: Partial<BGPRouteMapEntry>) => call('add-bgp-route-map', { name, data })
  const editBgpRouteMap = (name: string, data: Partial<BGPRouteMapEntry>) => call('edit-bgp-route-map', { name, data })
  const deleteBgpRouteMap = (name: string) => call('delete-bgp-route-map', { name })

  // ---- OSPF ----
  const getOspfConfig = () => call<OSPFConfig>('get-ospf-config')
  const setOspfConfig = (data: Partial<OSPFConfig>) => call('set-ospf-config', { data })
  const addOspfNetwork = (name: string, data: Partial<OSPFNetwork>) => call('add-ospf-network', { name, data })
  const editOspfNetwork = (name: string, data: Partial<OSPFNetwork>) => call('edit-ospf-network', { name, data })
  const deleteOspfNetwork = (name: string) => call('delete-ospf-network', { name })
  const addOspfInterface = (name: string, data: Partial<OSPFInterface>) => call('add-ospf-interface', { name, data })
  const editOspfInterface = (name: string, data: Partial<OSPFInterface>) => call('edit-ospf-interface', { name, data })
  const deleteOspfInterface = (name: string) => call('delete-ospf-interface', { name })
  const getOspfStatus = () => call('get-ospf-status')

  // ---- Routing Interface List ----
  const listRoutingInterfaces = () => call<{ interfaces: RoutingInterface[] }>('list-routing-interfaces')

  // ---- IPsec / Overlay ----
  const getIpsecConfig = () => call<IpsecConfig>('get-ipsec-config')
  const setIpsecConfig = (data: Partial<IpsecConfig>) => call('set-ipsec-config', { data })
  const enableIpsec = () => call('enable-ipsec')
  const disableIpsec = () => call('disable-ipsec')
  const enableOverlay = () => call('enable-overlay')
  const disableOverlay = () => call('disable-overlay')
  const testOverlayConnection = () => call<{ success: boolean; target: string; stats: Record<string, string>; error?: string }>('test-overlay-connection')
  const getAvailableInterfaces = () => call<string[]>('get-available-interfaces')

  // Join Token (hub shares PSK/config with spoke)
  const getJoinToken = () => call<{ psk: string; role: string; hub_ip: string; tun_addr4: string }>('get-join-token')
  const setJoinToken = (data: { psk: string; hub_ip: string }) => call('set-join-token', { data })

  // Internet Breakout
  const createMplsInternetPolicies = (internetMember?: string) =>
    call<{ created: string[]; skipped: string[] }>('create-mpls-internet-policies', { internet_member: internetMember || '' })
  const getBreakoutStatus = () => call<{
    enabled: boolean
    mode: string
    default_policy: string
    default_policy_strategy: string
    tunnel_rules: number
    breakout_rules: number
    rules: { name: string; breakout_wan: string; dst_ip: string; dpi_app: string; priority: string }[]
    routing: Record<string, any>
  }>('get-breakout-status')

  // ---- Mesh / ADVPN ----
  const getSpokeRegistry = () => call<SpokeEntry[]>('get-spoke-registry')
  const getShortcuts = () => call<ShortcutInfo[]>('get-shortcuts')
  const getMeshStatus = () => call<MeshStatus>('get-mesh-status')
  const setMeshConfig = (config: MeshConfig) => call('set-mesh-config', { data: config })

  // ---- DPI Stats & App Database ----
  const getDpiStats = () => call<{
    app_count: number; custom_count: number; categories: string[]
  }>('get-dpi-stats', {})

  const listDiscoveredApps = (source?: string, category?: string, limit?: number) =>
    call<{ apps: { app_tag: string; app_name: string; category: string; source: string; app_id?: number }[] }>(
      'list-discovered-apps', { source: source || '', category: category || '', limit: limit || 50 })

  const addCustomApp = (payload: { app_tag: string; name: string; category: string; traffic_class?: string; match_rules?: Record<string, any> }) =>
    call<{ success: boolean }>('add-custom-app', payload)

  const deleteCustomApp = (appTag: string) =>
    call<{ success: boolean; deleted: number }>('delete-custom-app', { app_tag: appTag })

  const listDpiCategories = () =>
    call<{ categories: string[] }>('list-dpi-categories', {})

  const applyConfig = () =>
    call<{ status: string }>('apply-config', {})

  return {
    // Status
    getStatus, getConfiguration,
    // Overlay
    getOverlayStatus, setOverlay,
    // Members
    listMembers, addMember, editMember, deleteMember,
    // Tunnels
    listTunnels, addTunnel, editTunnel, deleteTunnel, getTunnelList,
    // Path Monitors
    listPathMonitors, addPathMonitor, editPathMonitor, deletePathMonitor,
    // Quality Tiers
    addQualityTier, editQualityTier, deleteQualityTier,
    // Steering Policies
    listSteeringPolicies, addSteeringPolicy, editSteeringPolicy, deleteSteeringPolicy, reorderPolicies,
    // Tier Matrix
    getTierMatrix,
    // Default Policy
    setDefaultPolicy,
    // DPI
    getDpiApps,
    // Validation
    validateConfig,
    // QoS
    getQosStatus, setQosConfig, getQosStats, applyQosTemplate,
    listTenants, addTenant, editTenant, deleteTenant, applyTenantQos,
    // VRF
    listVrf, setVrf, deleteVrf, getVrfStatus, setBgpAddressFamily, getBgpVrfList,
    // BGP
    getBgpConfig, setBgpConfig, addBgpNeighbor, editBgpNeighbor, deleteBgpNeighbor, addBgpNetwork, editBgpNetwork, deleteBgpNetwork, getBgpStatus, getBgpRoutes, getRoutingTable,
    listBgpPrefixLists, addBgpPrefixList, editBgpPrefixList, deleteBgpPrefixList,
    listBgpRouteMaps, addBgpRouteMap, editBgpRouteMap, deleteBgpRouteMap,
    // OSPF
    getOspfConfig, setOspfConfig, addOspfNetwork, editOspfNetwork, deleteOspfNetwork, addOspfInterface, editOspfInterface, deleteOspfInterface, getOspfStatus,
    // Routing Interfaces
    listRoutingInterfaces,
    // IPsec / Overlay
    getIpsecConfig, setIpsecConfig, enableIpsec, disableIpsec, enableOverlay, disableOverlay, testOverlayConnection, getAvailableInterfaces,
    // Join Token
    getJoinToken, setJoinToken,
    // Internet Breakout
    createMplsInternetPolicies, getBreakoutStatus,
    // Mesh / ADVPN
    getSpokeRegistry, getShortcuts, getMeshStatus, setMeshConfig,
    // DPI Stats & App Database
    getDpiStats, listDiscoveredApps,
    addCustomApp, deleteCustomApp, listDpiCategories,
    // Apply Config
    applyConfig,
  }
}
