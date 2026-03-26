//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Enhanced TypeScript types for NS-Bonding

// ===== Status Types =====

export interface LinkStatus {
  name: string
  interface: string
  device?: string
  rtt_ms?: number
  jitter_ms?: number
  loss_pct?: number
  quality?: string
  status?: string
  available?: boolean
  weight?: number
  bytes_rx?: number
  bytes_tx?: number
  packets_rx?: number
  packets_tx?: number
  health_rtt_ms?: number
  health_jitter_ms?: number
  health_loss_pct?: number
  health_sla_met?: boolean
}

export interface HealthCheckStatus {
  name: string
  enabled: boolean
  protocol: string
  server: string
  interval_ms: number
  status: string
  members?: Record<string, HealthMemberStatus>
}

export interface HealthMemberStatus {
  rtt_ms?: number
  jitter_ms?: number
  loss_pct?: number
  quality?: string
  sla_met?: boolean
}

export interface TunnelStatus {
  name: string
  tunnel_id: number
  tun_name: string
  state: string
  peer_addr?: string
  tx_bytes?: number
  rx_bytes?: number
}

export interface DaemonStatus {
  ts?: number
  uptime?: number
  node_id?: string
  mode?: 'underlay-only' | 'full' | 'overlay-only'
  role?: 'hub' | 'spoke'
  session_mode?: string
  tun?: string
  tunnels?: number
  counters?: DaemonCounters
  links?: Record<string, LinkStatus>
  health_checks?: Record<string, HealthCheckStatus>
  overlay?: OverlayStatus
  ipsec?: Record<string, any>
  qos?: QoSStats
  resequencing?: ResequencingStats
  steering_policies?: Record<string, any>
  tier_matrix?: Record<string, any>
  tunnel_details?: TunnelDetail[]
  breakout_weights?: Record<string, number>
}

export interface TunnelDetail {
  tunnel_id: number
  tun_name: string
  tun_addr4: string
  state: 'connected' | 'disconnected'
  connected_links: number
  peer_addrs: Record<string, string>
  tx_data: number
  rx_data: number
  uptime: number
  connected_peers?: ConnectedPeer[]
}

export interface ConnectedPeer {
  overlay_ip: string
  connected_links: number
  links: Record<string, string>
  wan_links?: WanLinkStatus[]
  wan_up: number
  wan_total: number
}

export interface WanLinkStatus {
  ip: string
  status: 'up' | 'down'
}

// Hub WAN failover endpoint
export interface HubWANEndpoint {
  ip: string
  ifname?: string
  priority: number
  status: 'down' | 'active' | 'standby'
}

export interface OverlayStatus {
  enabled?: boolean
  tun_name?: string
  tun_addr4?: string
  fec_mode?: string
  encryption?: string
  hub_ip?: string
}

export interface ResequencingStats {
  enabled?: boolean
  window?: number
  max_delay_ms?: number
  buffered?: number
  reorder_count?: number
  flush_count?: number
  gap_skip_count?: number
  delivered?: number
  behind_drops?: number
  reset_count?: number
}

export interface DaemonCounters {
  rx_data?: number
  tx_data?: number
  rx_packets?: number
  tx_packets?: number
  dedup_drops?: number
  fec_recovered?: number
  fec_sent?: number
  tx_retries?: number
  tx_fails?: number
  rx_bad_auth?: number
  rx_bad_proto?: number
  rx_dup?: number
}

// ===== Configuration Types =====

export interface MemberConfig {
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
}

export interface PathMonitorConfig {
  name: string
  protocol: 'ping' | 'http' | 'tcp'
  server: string
  interval: string
  failtime: string
  recovertime: string
  target: string
  enabled: string
  members: string[]
  latency_max?: string
  jitter_max?: string
  loss_max?: string
  mos_min?: string
  http_url?: string
  timeout?: string
}

export interface QualityTierConfig {
  name: string
  path_monitor: string
  tier_id: string
  latency_max: string
  jitter_max: string
  loss_max: string
  mos_min?: string
}

export interface SteeringPolicyConfig {
  name: string
  enabled: string
  priority: string
  strategy: 'manual' | 'best-quality' | 'lowest-cost' | 'priority' | 'bonded' | 'load-balance' | 'volume' | 'spillover' | 'session-hash'
  action?: 'tunnel' | 'breakout' | 'auto' | 'drop'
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
  spillover_threshold?: string
  volume_weights?: string[]
  stats?: PolicyStats
}

export interface PolicyStats {
  packets?: number
  bytes?: number
  drops?: number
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

export interface OverlayConfig {
  enabled: string
  role: string
  hub_ip: string
  tun_addr4: string
  tun_mtu: string
  fec_mode: 'off' | 'fixed' | 'adaptive'
  encryption: string
  ipsec_enabled: string
}

export interface IpsecConfig {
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

export interface IpsecStatus {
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

// ===== QoS Types =====

export interface QoSStats {
  enabled?: boolean
  mode?: string
  tun_bandwidth?: string
  dscp_marking?: boolean
  tins?: Record<string, Record<string, QoSTinStats>>
  wan_stats?: Record<string, QoSWanStats>
}

export interface QoSTinStats {
  packets: number
  bytes: number
  drops: number
  backlog_pkt: number
}

export interface QoSWanStats {
  packets: number
  bytes: number
  drops: number
}

export interface QoSConfig {
  enabled: string
  mode: string
  bandwidth: string
  dscp_marking: string
  member_bandwidth: Record<string, string>
  stats?: QoSStats
}

// ===== Tier Matrix Types =====

export interface TierMatrixResult {
  matrix: Record<string, Record<string, TierMemberStatus>>
  members: string[]
  monitors: string[]
  tiers: Record<string, QualityTierConfig[]>
}

export interface TierMemberStatus {
  tier: number
  latency_ms: number
  jitter_ms: number
  loss_pct: number
  status: string
}

// ===== Validation Types =====

export interface ValidationResult {
  valid: boolean
  errors: ValidationError[]
  summary: ValidationSummary
}

export interface ValidationError {
  field: string
  message: string
}

export interface ValidationSummary {
  members: number
  path_monitors: number
  quality_tiers: number
  steering_policies: number
}

// ===== DPI Types =====

export interface DpiApp {
  tag: string
  name?: string
  category?: string
  [key: string]: any
}

// ===== Breakout Types =====

export interface BreakoutStatus {
  enabled: boolean
  mode: string
  default_policy: string
  tunnel_rules: number
  breakout_rules: number
  rules: BreakoutRule[]
  routing: Record<string, any>
}

export interface BreakoutRule {
  name: string
  breakout_wan: string
  dst_ip: string
  dpi_app: string
  priority: string
}

// ===== VRF Types =====

export interface VRFConfig {
  name: string
  vrf_id: string
  table_id: string
  rd: string
  rt_import: string
  rt_export: string
  interfaces: string[]
  enabled: string
}

export interface VRFBGPConfig {
  name: string
  vrf_name: string
  bgp_as: string
  rd: string
  rt_import: string
  rt_export: string
}

export interface VRFStatus {
  name: string
  table_id: string
  state: string
  interfaces: string[]
  routes: number
  bgp_configured: boolean
}

// ===== BGP Types =====

export interface BGPConfig {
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
}

export interface BGPPrefixListEntry {
  name: string
  list_name: string
  seq: string
  action: string
  network: string
  ge?: string
  le?: string
}

export interface BGPRouteMapEntry {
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

export interface BGPNeighbor {
  name: string
  neighbor_ip: string
  neighbor_as: string
  interface?: string
  enabled?: string
  description?: string
  password?: string
  update_source?: string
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

export interface BGPNetwork {
  name: string
  network: string
  enabled?: string
}

// ===== OSPF Types =====

export interface OSPFConfig {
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

export interface OSPFNetwork {
  name: string
  network: string
  area: string
  enabled?: string
}

export interface OSPFInterface {
  name: string
  interface: string
  cost?: string
  network_type?: string
  hello_interval?: string
  dead_interval?: string
  area?: string
  passive?: string
  enabled?: string
}

// ===== Routing Interface Types =====

export interface RoutingInterface {
  name: string
  label: string
  type: 'wan' | 'bond'
}

// ===== Test Connection Types =====

export interface TestConnectionResult {
  success: boolean
  target: string
  stats: Record<string, string>
  error?: string
}

// ===== Mesh / ADVPN Types =====

export interface WANEndpointInfo {
  ip: string
  port: number
  link_id?: number
}

export interface SpokeEntry {
  overlay_ip: string
  nat_type: 'none' | 'eim' | 'symmetric'
  wan_endpoints: WANEndpointInfo[]
  online: boolean
  last_seen: string
}

export interface ShortcutInfo {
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

export interface MeshStatus {
  mesh_enabled: boolean
  active_shortcuts: number
  relay_count: number
  total_spokes: number
  shortcuts: ShortcutInfo[]
  spoke_registry: SpokeEntry[]
  config?: {
    mesh_enabled: string
    shortcut_idle_timeout: string
    shortcut_threshold: string
    shortcut_max_active: string
    shortcut_upnp_enabled: string
  }
}

// ---- App Traffic Counter (Phase 4.2) ----

export interface AppTrafficSnapshot {
  total_bytes: number
  total_packets: number
  app_count: number
  top_apps: AppTrafficEntry[]
  by_category: Record<string, number>
  by_class: Record<string, number>
  by_protocol: ProtoTrafficEntry[]
  top_clients: HostTrafficEntry[]
  top_destinations: HostTrafficEntry[]
}

export interface AppTrafficEntry {
  app_tag: string
  category: string
  traffic_class: string
  bytes: number
  packets: number
  link_idx: number
  policy_name: string
  sla_met: boolean
}

export interface ProtoTrafficEntry {
  protocol: string
  bytes: number
}

export interface HostTrafficEntry {
  ip: string
  bytes: number
}

// ---- DPI / Custom Apps (Phase 9) ----

export interface MatchRules {
  description?: string
  protocol?: string
  domains?: string[]
  ips?: string[]
  ports?: string[]
}

export interface CustomAppPayload {
  app_tag: string
  name: string
  category: string
  traffic_class?: string
  match_rules?: MatchRules
}
