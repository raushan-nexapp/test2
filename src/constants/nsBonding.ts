//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Constants for NS-Bonding configuration defaults and limits

// Default UDP port for bonding
export const DEFAULT_BONDING_PORT = 5511

// Port range for multiple links
export const BONDING_PORT_RANGE = {
  min: 1024,
  max: 65535
}

// Default MTU values
export const DEFAULT_MTU = 1400
export const MTU_RANGE = {
  min: 1280,
  max: 1500
}

// Default weight values
export const DEFAULT_WEIGHT = 50
export const WEIGHT_RANGE = {
  min: 0, // 0 = standby (for hub dual-WAN active/standby mode)
  max: 100
}

// WAN mode options (shown for both hub and spoke)
export const WAN_MODES = [
  { label: 'Single WAN', id: 'single' },
  { label: 'Dual WAN — Active / Active', id: 'dual_active' },
  { label: 'Dual WAN — Active / Standby', id: 'dual_standby' },
  { label: 'MPLS + Internet — Active / Active', id: 'mpls_internet' }
]

// Link type options for members
export const LINK_TYPE_OPTIONS = [
  { label: 'Internet', id: 'internet' },
  { label: 'MPLS', id: 'mpls' },
  { label: 'Generic', id: 'generic' }
]

// Default priority values
export const DEFAULT_PRIORITY = 10
export const PRIORITY_RANGE = {
  min: 1,
  max: 255
}

// Default cost values
export const DEFAULT_COST = 0
export const COST_RANGE = {
  min: 0,
  max: 255
}

// SLA thresholds defaults
export const DEFAULT_SLA = {
  latencyMaxMs: 50,
  jitterMaxMs: 20,
  lossMaxPercent: 1,
  mosMin: 3.6
}

// Quality tier colors
export const QUALITY_COLORS = {
  good: 'text-green-600 dark:text-green-400',
  degraded: 'text-yellow-600 dark:text-yellow-400',
  bad: 'text-red-600 dark:text-red-400',
  unknown: 'text-gray-500 dark:text-gray-400'
}

// Quality tier badges
export const QUALITY_BADGES = {
  good: 'rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900 dark:text-green-300',
  degraded: 'rounded-full bg-yellow-100 px-2.5 py-0.5 text-xs font-medium text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
  bad: 'rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900 dark:text-red-300',
  unknown: 'rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-800 dark:bg-gray-700 dark:text-gray-300'
}

// Zone options
export const ZONE_OPTIONS = [
  { label: 'Underlay', id: 'underlay' },
  { label: 'Overlay', id: 'overlay' }
]

// Protocol options for path monitors
export const PROTOCOL_OPTIONS = [
  { label: 'Ping (ICMP)', id: 'ping' },
  { label: 'HTTP', id: 'http' },
  { label: 'TCP', id: 'tcp' }
]

// Session mode options
export const SESSION_MODE_OPTIONS = [
  { label: 'Auto (SLA-aware)', id: 'auto' },
  { label: 'Weighted', id: 'weighted' },
  { label: 'SLA-only', id: 'sla' },
  { label: 'Per-packet', id: 'packet' },
  { label: 'Duplicate', id: 'duplicate' }
]

// SD-WAN operating mode options (underlay-only, full, overlay-only)
export const SDWAN_MODE_OPTIONS = [
  { label: 'Internet SD-WAN Only', id: 'underlay-only' },
  { label: 'Internet + VPN (Full)', id: 'full' },
  { label: 'VPN Only (All via Hub)', id: 'overlay-only' }
]

// Default policy strategy options for internet breakout routing
export const DEFAULT_POLICY_STRATEGY_OPTIONS = [
  { label: 'Load Balance (Both WANs)', id: 'load-balance' },
  { label: 'Best Quality (Lowest Latency)', id: 'best-quality' },
  { label: 'Lowest Cost', id: 'lowest-cost' },
  { label: 'Priority', id: 'priority' },
  { label: 'Manual', id: 'manual' }
]

// FEC mode options
export const FEC_MODE_OPTIONS = [
  { label: 'Off', id: 'off' },
  { label: 'Fixed', id: 'fixed' },
  { label: 'Adaptive', id: 'adaptive' }
]

// Encryption options
export const ENCRYPTION_OPTIONS = [
  { label: 'AES-256-GCM', id: 'aes256gcm' },
  { label: 'AES-128-GCM', id: 'aes128gcm' },
  { label: 'ChaCha20-Poly1305', id: 'chacha20poly1305' }
]

// QoS mode options
export const QOS_MODE_OPTIONS = [
  { label: 'Adaptive QoS', id: 'cake' },
  { label: 'None', id: 'none' }
]

// DSCP marking options for steering policies
export const DSCP_MARK_OPTIONS = [
  { label: 'None', id: '' },
  { label: 'EF (Voice)', id: 'EF' },
  { label: 'AF41 (Video)', id: 'AF41' },
  { label: 'AF31 (Streaming)', id: 'AF31' },
  { label: 'AF21 (Transactional)', id: 'AF21' },
  { label: 'AF11 (Bulk)', id: 'AF11' },
  { label: 'CS6 (Network Control)', id: 'CS6' },
  { label: 'CS0 (Best Effort)', id: 'CS0' },
  { label: 'LE (Scavenger)', id: 'LE' }
]

// QoS Templates — pre-built steering policy sets
export const QOS_TEMPLATES = [
  {
    id: 'office',
    label: 'Office / Enterprise',
    description: 'Prioritize VoIP, video conferencing, and SaaS apps',
    policies: [
      { name: 'voip', traffic_class: 'voice', dscp_mark: 'EF', strategy: 'best-quality', priority: 10 },
      { name: 'video', traffic_class: 'video', dscp_mark: 'AF41', strategy: 'best-quality', priority: 20 },
      { name: 'saas', dpi_category: 'saas', dscp_mark: 'AF21', strategy: 'load-balance', priority: 30 },
      { name: 'bulk', traffic_class: 'bulk', dscp_mark: 'LE', strategy: 'lowest-cost', priority: 90 }
    ]
  },
  {
    id: 'retail',
    label: 'Retail / POS',
    description: 'Prioritize POS transactions and payment processing',
    policies: [
      { name: 'pos', dst_port: '443,8443', dscp_mark: 'AF41', strategy: 'best-quality', priority: 10 },
      { name: 'signage', traffic_class: 'video', dscp_mark: 'AF31', strategy: 'load-balance', priority: 30 },
      { name: 'updates', traffic_class: 'bulk', dscp_mark: 'LE', strategy: 'lowest-cost', priority: 90 }
    ]
  },
  {
    id: 'healthcare',
    label: 'Healthcare / Clinical',
    description: 'Prioritize telemedicine, PACS imaging, and EHR systems',
    policies: [
      { name: 'telemedicine', traffic_class: 'video', dscp_mark: 'EF', strategy: 'best-quality', priority: 10 },
      { name: 'pacs', traffic_class: 'bulk', dscp_mark: 'AF41', strategy: 'best-quality', priority: 20 },
      { name: 'ehr', dscp_mark: 'AF21', strategy: 'load-balance', priority: 30 }
    ]
  }
]

// Tenant defaults
export const TENANT_DEFAULTS = {
  bandwidth: '10mbit',
  priority: '50',
  enabled: '1'
}

// Refresh intervals
export const REFRESH_INTERVALS = {
  status: 5000,
  health: 3000,
  overlay: 5000,
  stats: 2000
}

// API timeouts
export const API_TIMEOUTS = {
  default: 30000,
  long: 60000
}
