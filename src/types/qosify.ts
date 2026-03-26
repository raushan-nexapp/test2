/*
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
*/

// ===== QoS Interface (qosify per-interface Adaptive QoS) =====

export interface QosifyInterface {
  interface: string // netifd interface name (e.g., "wan") or raw device (e.g., "nsbond0")
  device: string // raw device (e.g., "eth0", "nsbond0")
  disabled: boolean
  upload: number // Mbit
  download: number // Mbit
  section_type?: 'interface' | 'device' // 'interface' = netifd, 'device' = raw (bond, TUN)
}

// ===== Classification Rules =====

export type QosifyRuleType = 'tcp_port' | 'udp_port' | 'ipv4' | 'ipv6' | 'dns' | 'app'

export interface QosifyRule {
  type: QosifyRuleType
  match: string // port, IP, or DNS pattern
  dscp: string // class name or DSCP codepoint
  source: 'file' | 'user'
  timeout: number // seconds remaining, 0 = permanent
}

// ===== Priority Classes =====

export interface QosifyClass {
  name: string // besteffort, bulk, video, voice
  ingress: string // DSCP value (e.g., "CS0", "LE", "AF41", "CS6")
  egress: string
  bulk_trigger_pps?: number
  bulk_trigger_timeout?: number
  dscp_bulk?: string
}

// ===== Statistics =====

export interface QosifyClassStats {
  packets: number
}

export interface QosifyInterfaceStatus {
  active: boolean
  ifname: string
  ingress: boolean
  egress: boolean
}

export interface QosifyStatsResponse {
  stats: Record<string, QosifyClassStats>
  interfaces: Record<string, QosifyInterfaceStatus>
  error?: string
}

// ===== Defaults =====

export interface QosifyDefaults {
  dscp_prio: string
  dscp_icmp: string
  dscp_default_udp: string
  dscp_default_tcp: string
  dscp_bulk: string
  bulk_trigger_pps?: number
  bulk_trigger_timeout?: number
  prio_max_avg_pkt_len?: number
}
