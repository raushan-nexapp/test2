<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  SD-WAN Controller — DC/DR configuration with real-time status
-->

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationsStore } from '@/stores/notifications'
import {
  NeToggle,
  NeTextInput,
  NeCheckbox,
  NeButton,
  NeCombobox,
  NeHeading,
  NeInlineNotification,
  NeTooltip,
  NeBadge,
  NeSkeleton,
  NeSideDrawer
} from '@nethesis/vue-components'
import axios from 'axios'
import { getSDControllerApiEndpoint } from '@/lib/config'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import DeleteModal from '@/components/DeleteModal.vue'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

// ---- Constants ----
const POLL_INTERVAL = 15000
const DEFAULT_CONTROLLER_URL = 'https://demo.nexapp.co.in'
// Allow wg0 and zt0 (single ZT interface for both DC and DR)
const isAllowedIface = (iface: string) =>
  iface === 'wg0' || iface === 'zt0'
// Interface options for dropdown — single ZT interface architecture
// Both DC and DR use zt0 (controller.d replication, same network)
const interfaceOptions = ref([
  { label: 'wg0', id: 'wg0' },
  { label: 'zt0', id: 'zt0' }
])

// ---- State ----
const loading = ref(true)
const saving = ref(false)
const pollTimer = ref<number | null>(null)
const lastRefresh = ref<Date | null>(null)

// Live status
const connected = ref(false)
const backendStatus = ref('') // raw status from get-config API
const activeModel = ref('')
const serviceEnabled = ref(false)
const failoverEnabled = ref(false)
const formFailover = ref(false)
const formService = ref(false)
const togglingService = ref(false)
const initialFetchDone = ref(false)
const writeInFlight = ref(false)
const componentAlive = ref(true)

// Live config (read-only display)
const mainUrl = ref('')
const mainSharedSecret = ref('')
const mainManagementInterface = ref('')
const mainVerifySSL = ref(false)

const backupUrl = ref('')
const backupSharedSecret = ref('')
const backupManagementInterface = ref('')
const backupVerifySSL = ref(false)

const fetchError = ref('')

// Secret visibility toggles
const showMainSecret = ref(false)
const showBackupSecret = ref(false)

// Management IPs (read-only, fetched from interfaces)
const managementIp = ref('')
const mainMgmtIp = ref('')
const backupMgmtIp = ref('')
const registrationTime = ref('')
// Whether the controller actually recognizes this device (checksum file exists)
const checksumVerified = ref(false)
// Management plane reachability (ping via ZT, not WAN)
const mgmtReachable = ref(false)

// ---- Delete modal state ----
const showDeleteModal = ref(false)
const deleteTarget = ref<'main' | 'backup'>('main')

// ---- Drawer state ----
const drawerOpen = ref(false)
const drawerMode = ref<'add' | 'edit'>('edit')
const drawerTarget = ref<'main' | 'backup'>('main')
const drawerUrl = ref('')
const drawerSecret = ref('')
const drawerInterface = ref('')
const drawerVerifySSL = ref(false)
// Snapshot of non-edited server at drawer open time (prevents TOCTOU from polling)
const drawerSnapshot = ref<{
  url: string
  shared_secret: string
  management_interface: string
  verify_ssl: string
} | null>(null)

// ---- Computed ----
// Management plane health: zt0/wg0 must have an IP AND be reachable
// If GoAhead already confirmed status=connected, trust it immediately
// (async IP fetch + ping haven't completed yet on initial page load)
const mgmtPlaneUp = computed(() => {
  if (backendStatus.value === 'connected') return true
  const ip = activeModel.value === 'backup' ? backupMgmtIp.value : mainMgmtIp.value
  return !!ip && mgmtReachable.value
})

// Effective connection: combine ping + management plane IP
// Both must be true for real "Connected" — curl to controller URL can succeed
// over WAN even when zt0 is ACCESS_DENIED (no management plane)
const effectiveConnected = computed(() => {
  const activePing = activeModel.value === 'backup' ? backupPingResult : mainPingResult
  const fc = activeModel.value === 'backup' ? backupFailCount : mainFailCount
  if (activePing.value === 'fail' && fc.value >= FAIL_THRESHOLD) return false
  const pingOk = activePing.value === 'ok' || backendStatus.value === 'connected'
  return pingOk && mgmtPlaneUp.value
})

// Check if any server is configured
const hasConfig = computed(() => !!mainUrl.value || !!backupUrl.value)
const mainConfigured = computed(() => !!mainUrl.value)
const backupConfigured = computed(() => !!backupUrl.value)

const connectionLabel = computed(() => {
  if (!hasConfig.value) return 'Not Configured'
  if (!serviceEnabled.value) return 'Disabled'
  const activePing = activeModel.value === 'backup' ? backupPingResult : mainPingResult
  const fc = activeModel.value === 'backup' ? backupFailCount : mainFailCount
  if (activePing.value === 'fail' && fc.value >= FAIL_THRESHOLD) return 'Unreachable'
  const reachable = activePing.value === 'ok' || backendStatus.value === 'connected'
  if (reachable && !mgmtPlaneUp.value) return 'No Mgmt IP'
  if (reachable && mgmtPlaneUp.value) return 'Connected'
  return 'Disconnected'
})

const connectionBadge = computed(() => {
  if (!hasConfig.value || !serviceEnabled.value) return 'secondary' as const
  if (effectiveConnected.value) return 'success' as const
  if (connectionLabel.value === 'No Mgmt IP') return 'warning' as const
  return 'error' as const
})

const activeServerLabel = computed(() => {
  if (!serviceEnabled.value) return 'Service Disabled'
  if (!checksumVerified.value) return 'Not Registered'
  if (!effectiveConnected.value) return 'Disconnected'
  if (activeModel.value === 'main') return 'DC (Main)'
  if (activeModel.value === 'backup') return 'DR (Backup)'
  return 'Unknown'
})

const activeServerBadge = computed(() => {
  if (!serviceEnabled.value) return 'secondary' as const
  if (!checksumVerified.value) return 'secondary' as const
  if (!effectiveConnected.value) return 'error' as const
  if (activeModel.value === 'main') return 'success' as const
  if (activeModel.value === 'backup') return 'warning' as const
  return 'secondary' as const
})

const mainIsActive = computed(() => effectiveConnected.value && activeModel.value === 'main')
// When failover is disabled, DR should never show as active — even if backend reports model=backup
const backupIsActive = computed(() => effectiveConnected.value && activeModel.value === 'backup' && failoverEnabled.value)

// Real device status from controller perspective
// checksumVerified = controller recognizes this device (checksum file exists)
const deviceStatus = computed(() => {
  if (!hasConfig.value || !serviceEnabled.value) return 'Not Configured'
  if (!registrationTime.value) return 'Not Registered'
  // Controller doesn't recognize device (stale UUID from DB wipe, 404 on checksum)
  if (!checksumVerified.value) return 'Not Registered'
  // Controller recognizes device + connected + management plane up
  if (effectiveConnected.value) return 'Online'
  // Controller recognizes device but can't reach it
  if (connectionLabel.value === 'Unreachable') return 'Offline'
  return 'Registered'
})

const deviceStatusBadge = computed(() => {
  switch (deviceStatus.value) {
    case 'Online': return 'success' as const
    case 'Registered': return 'warning' as const
    case 'Offline': return 'error' as const
    default: return 'secondary' as const
  }
})

const lastRefreshText = computed(() => {
  if (!lastRefresh.value) return ''
  return lastRefresh.value.toLocaleTimeString()
})

const drawerTitle = computed(() => {
  const prefix = drawerMode.value === 'add' ? 'Add' : 'Edit'
  return drawerTarget.value === 'main'
    ? `${prefix} DC (Main) Server`
    : `${prefix} DR (Backup) Server`
})
const drConfigEditable = computed(() => failoverEnabled.value)
const DR_CONFIG_DISABLED_MSG =
  'Enable DC/DR Automatic Failover to configure DR (Backup) server.'

function friendlyIfaceName(iface: string): string {
  const opt = interfaceOptions.value.find((o) => o.id === iface)
  return opt ? opt.label : iface || '—'
}

// ---- Helper: build full config payload for set-config ----
function buildServerPayload(
  url: string,
  secret: string,
  iface: string,
  verifySSL: boolean
) {
  return {
    url,
    shared_secret: secret,
    management_interface: iface,
    verify_ssl: verifySSL ? '1' : '0'
  }
}

// Build full set-config payload with both servers + service + failover
function buildFullPayload(overrides: Record<string, unknown> = {}) {
  return {
    service: serviceEnabled.value ? 'enable' : 'disable',
    failover_enabled: failoverEnabled.value ? '1' : '0',
    main: buildServerPayload(
      mainUrl.value,
      mainSharedSecret.value,
      mainManagementInterface.value,
      mainVerifySSL.value
    ),
    backup: buildServerPayload(
      backupUrl.value,
      backupSharedSecret.value,
      backupManagementInterface.value,
      backupVerifySSL.value
    ),
    ...overrides
  }
}

// ---- Ping / Connectivity Check ----
const pingInProgress = ref(false)
const pingingMain = ref(false)
const pingingBackup = ref(false)
const mainPingResult = ref<'ok' | 'fail' | null>(null)
const backupPingResult = ref<'ok' | 'fail' | null>(null)
// Consecutive failure counters — don't flip to "Unreachable" on a single transient ubus error
const mainFailCount = ref(0)
const backupFailCount = ref(0)
const FAIL_THRESHOLD = 3 // require 3 consecutive failures (~45s) before marking unreachable
const mainPingLatency = ref('')
const backupPingLatency = ref('')

function extractHost(url: string): string {
  try {
    const parsed = new URL(url)
    return parsed.hostname
  } catch {
    return url.replace(/^https?:\/\//, '').split('/')[0]?.split(':')[0] || ''
  }
}

async function pingServer(target: 'main' | 'backup', silent = false) {
  if (pingInProgress.value) return
  const url = target === 'main' ? mainUrl.value : backupUrl.value
  if (!url) return

  const host = extractHost(url)
  if (!host) return

  pingInProgress.value = true
  const pinging = target === 'main' ? pingingMain : pingingBackup
  const result = target === 'main' ? mainPingResult : backupPingResult
  const latency = target === 'main' ? mainPingLatency : backupPingLatency
  const failCount = target === 'main' ? mainFailCount : backupFailCount

  if (!silent) {
    pinging.value = true
    result.value = null
    latency.value = ''
  }

  try {
    // Test real management plane connectivity (WireGuard or ZeroTier)
    const mgmtIface = target === 'main' ? mainManagementInterface.value : backupManagementInterface.value
    const mgmtIp = target === 'main' ? mainMgmtIp.value : backupMgmtIp.value

    let curlRes: any
    if (mgmtIface && (mgmtIface.startsWith('wg') || mgmtIface.startsWith('zt')) && mgmtIp) {
      // WireGuard/ZeroTier: ICMP ping to peer VPN IP via management interface
      // Read the actual server VPN IP from UCI (not hardcoded)
      let peerGw = ''
      if (mgmtIface.startsWith('wg')) {
        // WireGuard: read allowed_ips from UCI peer config (contains server VPN IP)
        try {
          const uciRes = await ubusCall('uci', 'get', { config: 'network', type: 'wireguard_' + mgmtIface })
          const peers = uciRes?.data?.values || {}
          for (const [, peer] of Object.entries(peers)) {
            const allowed = (peer as Record<string, any>)?.allowed_ips
            if (typeof allowed === 'string' && allowed.includes('/32')) {
              // /32 entry is the server's VPN IP
              peerGw = allowed.replace('/32', '')
              break
            }
            if (Array.isArray(allowed)) {
              const serverIp = allowed.find((a: string) => a.includes('/32'))
              if (serverIp) { peerGw = serverIp.replace('/32', ''); break }
            }
          }
        } catch { /* fallback below */ }
      }
      if (!peerGw) {
        // ZeroTier or fallback: derive from route table
        const routeRes = await ubusCall('file', 'exec', {
          command: '/sbin/ip',
          params: ['route', 'show', 'dev', mgmtIface]
        })
        const routeOut = (routeRes?.data?.stdout || '').trim()
        // Route: "10.0.1.0/24 proto kernel scope link src 10.0.1.2"
        // Try to find a gateway, otherwise use .1 of the subnet
        const gwMatch = routeOut.match(/via\s+(\d+\.\d+\.\d+\.\d+)/)
        if (gwMatch) {
          peerGw = gwMatch[1]
        } else {
          const subnetMatch = routeOut.match(/(\d+\.\d+\.\d+)\.\d+\//)
          if (subnetMatch) peerGw = subnetMatch[1] + '.1'
        }
      }
      if (peerGw) {
        const pingRes = await ubusCall('file', 'exec', {
          command: '/bin/ping',
          params: ['-c', '1', '-W', '3', '-I', mgmtIp, peerGw]
        })
        if (!componentAlive.value) return
        const pingOut = (pingRes?.data?.stdout || '')
        const rttMatch = pingOut.match(/time[=<](\d+\.?\d*)/)
        const pingOk = pingRes?.data?.code === 0
        curlRes = {
          data: {
            stdout: pingOk ? `200 ${rttMatch ? (parseFloat(rttMatch[1]) / 1000).toFixed(3) : '0.005'}` : '000 0.000'
          }
        }
      } else {
        // Fallback: curl without interface binding
        curlRes = await ubusCall('file', 'exec', {
          command: '/usr/bin/curl',
          params: ['-sk', '--connect-timeout', '5', '--max-time', '8', '-o', '/dev/null', '-w', '%{http_code} %{time_total}', url]
        })
      }
    } else {
      // No management interface: curl via default route
      curlRes = await ubusCall('file', 'exec', {
        command: '/usr/bin/curl',
        params: ['-sk', '--connect-timeout', '5', '--max-time', '8', '-o', '/dev/null', '-w', '%{http_code} %{time_total}', url]
      })
    }
    if (!componentAlive.value) return
    const stdout = (curlRes?.data?.stdout || '').trim()
    const parts = stdout.split(' ')
    const httpCode = parseInt(parts[0] || '0')
    const curlTime = parseFloat(parts[1] || '0')
    if (httpCode > 0 && curlTime > 0) {
      result.value = 'ok'
      latency.value = `${(curlTime * 1000).toFixed(0)}ms`
      failCount.value = 0
    } else {
      failCount.value++
      if (failCount.value >= FAIL_THRESHOLD) {
        result.value = 'fail'
        latency.value = ''
      }
    }
  } catch {
    if (componentAlive.value) {
      failCount.value++
      if (failCount.value >= FAIL_THRESHOLD) {
        result.value = 'fail'
        latency.value = ''
      }
    }
  } finally {
    if (componentAlive.value) {
      pinging.value = false
    }
    pingInProgress.value = false
  }
}

// ---- Management IP ----
async function getInterfaceIp(iface: string): Promise<string> {
  if (!isAllowedIface(iface)) return ''
  try {
    const res = await ubusCall('file', 'exec', {
      command: '/sbin/ip',
      params: ['-4', 'addr', 'show', iface]
    })
    const stdout = res?.data?.stdout || ''
    const match = stdout.match(/inet\s+([\d.]+)\//)
    return match ? match[1] : ''
  } catch {
    return ''
  }
}

async function fetchManagementIps(mainIface: string, backupIface: string) {
  // Resolve the actual runtime management interface from UCI
  // Single interface architecture: both DC and DR use zt0
  let resolvedBackupIface = backupIface
  try {
    const runtimeRes = await ubusCall('uci', 'get', {
      config: 'openwisp',
      section: 'http',
      option: 'management_interface'
    })
    const runtimeIface = runtimeRes?.data?.value || ''
    if (runtimeIface && runtimeIface !== mainIface && runtimeIface !== backupIface) {
      // Runtime has a different interface (dynamic ZT name) — use it for backup
      resolvedBackupIface = runtimeIface
    }
  } catch {
    // Ignore — use profile value
  }

  const [mIp, bIp] = await Promise.all([
    mainIface ? getInterfaceIp(mainIface) : Promise.resolve(''),
    resolvedBackupIface ? getInterfaceIp(resolvedBackupIface) : Promise.resolve('')
  ])
  if (!componentAlive.value) return
  mainMgmtIp.value = mIp
  backupMgmtIp.value = bIp
  managementIp.value =
    activeModel.value === 'backup' ? bIp : mIp

  // Check actual reachability via management interface
  // For WireGuard: ping the WG peer gateway (e.g., 10.20.0.1) not the public IP
  // For ZeroTier: ping the controller hostname from the ZT IP
  const activeIp = activeModel.value === 'backup' ? bIp : mIp
  const activeIface = activeModel.value === 'backup' ? resolvedBackupIface : mainIface
  if (activeIp) {
    try {
      // Use the same result as pingServer — if ping via management plane succeeded,
      // management plane is reachable. No need for a separate check.
      const activePing = activeModel.value === 'backup' ? backupPingResult : mainPingResult
      // On initial load, ping hasn't completed yet (null). If GoAhead already
      // confirmed status=connected, trust it to avoid brief "Disconnected" flash.
      if (activePing.value === null && backendStatus.value === 'connected') {
        mgmtReachable.value = true
      } else {
        mgmtReachable.value = activePing.value === 'ok'
      }
    } catch {
      mgmtReachable.value = false
    }
  } else {
    mgmtReachable.value = false
  }
}

async function fetchRegistrationTime() {
  try {
    const res = await ubusCall('file', 'exec', {
      command: '/bin/sh',
      params: [
        '-c',
        'if [ -f /tmp/openwisp/registration_parameters ]; then ' +
          "ls -la /tmp/openwisp/registration_parameters 2>/dev/null | awk '{print $6, $7, $8}'; " +
          'elif [ -n "$(uci -q get openwisp.http.uuid)" ]; then echo "Registered"; fi'
      ]
    })
    if (!componentAlive.value) return
    const stdout = (res?.data?.stdout || '').trim()
    registrationTime.value = stdout || ''
  } catch {
    // Preserve last known registration time on ubus failure (don't blank it)
    if (!registrationTime.value) registrationTime.value = ''
  }

  // Verify controller actually recognizes this device by checking for checksum file
  // The checksum file only exists when the controller returns 200 on the checksum endpoint
  try {
    const csRes = await ubusCall('file', 'exec', {
      command: '/bin/sh',
      params: [
        '-c',
        '[ -f /tmp/openwisp/checksum ] && echo "verified" || echo "unverified"'
      ]
    })
    if (!componentAlive.value) return
    const csOut = (csRes?.data?.stdout || '').trim()
    checksumVerified.value = csOut === 'verified'
  } catch {
    checksumVerified.value = false
  }
}

// ---- Data Fetching ----
async function fetchConfiguration(silent = false) {
  if (silent && writeInFlight.value) return
  if (silent && drawerOpen.value) return
  if (!silent) loading.value = true
  fetchError.value = ''
  try {
    const res = await axios.post(`${getSDControllerApiEndpoint()}/sd_controller`, {
      method: 'get-config',
      payload: {}
    })
    if (res.data.code === 200) {
      if (!componentAlive.value) return
      const cfg = res.data.data

      serviceEnabled.value = cfg.service === 'enable'
      formService.value = serviceEnabled.value

      backendStatus.value = cfg.status || ''
      connected.value = cfg.status === 'connected'
      activeModel.value = cfg.model || 'none'

      if ('failover_enabled' in cfg) {
        const foVal = cfg.failover_enabled === '1'
        failoverEnabled.value = foVal
        formFailover.value = foVal
        localStorage.setItem('ns-failover-enabled', foVal ? '1' : '0')
      } else if (!silent) {
        const stored = localStorage.getItem('ns-failover-enabled')
        const foVal = stored === '1'
        failoverEnabled.value = foVal
        formFailover.value = foVal
      }

      mainUrl.value = cfg.main?.url || ''
      mainSharedSecret.value = cfg.main?.shared_secret || ''
      mainManagementInterface.value = cfg.main?.management_interface || ''
      mainVerifySSL.value = cfg.main?.verify_ssl === '1'

      backupUrl.value = cfg.backup?.url || ''
      backupSharedSecret.value = cfg.backup?.shared_secret || ''
      backupManagementInterface.value = cfg.backup?.management_interface || ''
      backupVerifySSL.value = cfg.backup?.verify_ssl === '1'

      // Use runtime management IP from GoAhead
      if (cfg.runtime_management_ip) {
        managementIp.value = cfg.runtime_management_ip
        if (activeModel.value === 'backup') {
          backupMgmtIp.value = cfg.runtime_management_ip
        } else {
          mainMgmtIp.value = cfg.runtime_management_ip
        }
        mgmtReachable.value = true
      }

      // When GoAhead confirms connected, trust it immediately to avoid
      // "Disconnected" / "Not Registered" flash while async checks complete
      if (cfg.status === 'connected') {
        checksumVerified.value = true
        mgmtReachable.value = true
      }

      lastRefresh.value = new Date()
      fetchManagementIps(mainManagementInterface.value, backupManagementInterface.value)
      if (connected.value) fetchRegistrationTime()
    }
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } })?.response?.status
    if (status === 401 || status === 403) {
      fetchError.value = 'Session expired. Please re-login to the router.'
    } else {
      fetchError.value =
        'Failed to fetch SD Controller configuration. The service may not be installed.'
    }
  } finally {
    loading.value = false
  }
}

// ---- Drawer open/save ----
function openDrawer(target: 'main' | 'backup', mode: 'add' | 'edit' = 'edit') {
  if (target === 'backup' && !drConfigEditable.value) {
    notificationsStore.createNotification({
      title: 'Failover Disabled',
      description: DR_CONFIG_DISABLED_MSG,
      kind: 'warning'
    })
    return
  }
  drawerTarget.value = target
  drawerMode.value = mode

  if (mode === 'add') {
    // Empty defaults for a new server config
    drawerUrl.value = ''
    drawerSecret.value = ''
    drawerInterface.value = 'zt0'
    drawerVerifySSL.value = false
  } else if (target === 'main') {
    drawerUrl.value = mainUrl.value || DEFAULT_CONTROLLER_URL
    drawerSecret.value = mainSharedSecret.value || ''
    drawerInterface.value = mainManagementInterface.value
    drawerVerifySSL.value = mainVerifySSL.value
  } else {
    drawerUrl.value = backupUrl.value || DEFAULT_CONTROLLER_URL
    drawerSecret.value = backupSharedSecret.value || ''
    drawerInterface.value = backupManagementInterface.value
    drawerVerifySSL.value = backupVerifySSL.value
  }

  // Snapshot the OTHER server to prevent TOCTOU from polling
  drawerSnapshot.value =
    target === 'main'
      ? buildServerPayload(
          backupUrl.value,
          backupSharedSecret.value,
          backupManagementInterface.value,
          backupVerifySSL.value
        )
      : buildServerPayload(
          mainUrl.value,
          mainSharedSecret.value,
          mainManagementInterface.value,
          mainVerifySSL.value
        )
  drawerOpen.value = true
}

function closeDrawer() {
  drawerOpen.value = false
  drawerSnapshot.value = null
}

async function saveDrawer() {
  if (writeInFlight.value) return
  if (drawerTarget.value === 'backup' && !drConfigEditable.value) {
    notificationsStore.createNotification({
      title: 'Failover Disabled',
      description: DR_CONFIG_DISABLED_MSG,
      kind: 'warning'
    })
    return
  }
  // FIX #4: Guard null snapshot
  if (!drawerSnapshot.value) return

  // Validate required fields
  const urlVal = drawerUrl.value.trim()
  if (!urlVal) {
    notificationsStore.createNotification({
      title: 'Validation Error',
      description: 'Controller URL is required.',
      kind: 'error'
    })
    return
  }
  // Accept https:// URLs or bare IP/hostname (auto-prefix https://)
  const urlPattern = /^https?:\/\/[a-zA-Z0-9._\-]+(:\d{1,5})?(\/.*)?$/
  const ipPattern = /^(\d{1,3}\.){3}\d{1,3}(:\d{1,5})?$/
  const hostnamePattern = /^[a-zA-Z0-9][a-zA-Z0-9._\-]+(:\d{1,5})?$/
  if (!urlPattern.test(urlVal) && !ipPattern.test(urlVal) && !hostnamePattern.test(urlVal)) {
    notificationsStore.createNotification({
      title: 'Validation Error',
      description: 'Enter a valid URL (e.g. https://controller.example.com) or IP address.',
      kind: 'error'
    })
    return
  }
  if (urlVal.length > 256) {
    notificationsStore.createNotification({
      title: 'Validation Error',
      description: 'URL is too long (max 256 characters).',
      kind: 'error'
    })
    return
  }
  // Auto-prefix https:// if user entered bare IP or hostname
  if (!urlVal.startsWith('http://') && !urlVal.startsWith('https://')) {
    drawerUrl.value = `https://${urlVal}`
  }
  if (!drawerSecret.value.trim()) {
    notificationsStore.createNotification({
      title: 'Validation Error',
      description: 'Shared secret is required.',
      kind: 'error'
    })
    return
  }

  saving.value = true
  writeInFlight.value = true
  try {
    const editedPayload = {
      url: drawerUrl.value,
      shared_secret: drawerSecret.value,
      management_interface: drawerInterface.value,
      verify_ssl: drawerVerifySSL.value ? '1' : '0'
    }

    const mainPayload = drawerTarget.value === 'main' ? editedPayload : drawerSnapshot.value
    const backupPayload = drawerTarget.value === 'backup' ? editedPayload : drawerSnapshot.value

    const res = await axios.post(`${getSDControllerApiEndpoint()}/sd_controller`, {
      method: 'set-config',
      payload: {
        service: serviceEnabled.value ? 'enable' : 'disable',
        failover_enabled: failoverEnabled.value ? '1' : '0',
        main: mainPayload,
        backup: backupPayload
      }
    })

    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: 'Success',
        description: `${drawerTarget.value === 'main' ? 'DC (Main)' : 'DR (Backup)'} server configuration saved.`,
        kind: 'success'
      })
      closeDrawer()
      await fetchConfiguration()  // writeInFlight stays true to block polling during this fetch
    } else {
      notificationsStore.createNotification({
        title: 'Error',
        description: 'Failed to save configuration.',
        kind: 'error'
      })
    }
  } catch {
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to save configuration.',
      kind: 'error'
    })
  } finally {
    saving.value = false
    writeInFlight.value = false
  }
}

// ---- Delete Server ----
function openDeleteConfirmation(target: 'main' | 'backup') {
  deleteTarget.value = target
  showDeleteModal.value = true
}

async function performDelete() {
  const res = await axios.post(`${getSDControllerApiEndpoint()}/sd_controller`, {
    method: 'delete-config',
    payload: { target: deleteTarget.value }
  })
  if (res.data.code !== 200) throw new Error('Failed to delete server configuration')
  notificationsStore.createNotification({
    title: 'Success',
    description: `${deleteTarget.value === 'main' ? 'DC (Main)' : 'DR (Backup)'} server configuration removed.`,
    kind: 'success'
  })
  await fetchConfiguration()
}

// ---- Failover Toggle ----
const togglingFailover = ref(false)

async function toggleFailover(newVal: boolean) {
  if (writeInFlight.value) return
  togglingFailover.value = true
  writeInFlight.value = true
  try {
    // FIX #2: Send full payload to prevent backend from wiping config
    const res = await axios.post(`${getSDControllerApiEndpoint()}/sd_controller`, {
      method: 'set-config',
      payload: buildFullPayload({ failover_enabled: newVal ? '1' : '0' })
    })
    if (res.data.code === 200) {
      failoverEnabled.value = newVal
      localStorage.setItem('ns-failover-enabled', newVal ? '1' : '0')
      notificationsStore.createNotification({
        title: 'Success',
        description: `Failover ${newVal ? 'enabled' : 'disabled'}.`,
        kind: 'success'
      })
    } else {
      formFailover.value = !newVal
      notificationsStore.createNotification({
        title: 'Error',
        description: 'Failed to toggle failover.',
        kind: 'error'
      })
    }
  } catch {
    formFailover.value = !newVal
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to toggle failover.',
      kind: 'error'
    })
  } finally {
    togglingFailover.value = false
    writeInFlight.value = false
  }
}

// ---- Service Toggle ----
async function toggleService(newVal: boolean) {
  if (writeInFlight.value) return
  togglingService.value = true
  writeInFlight.value = true
  try {
    // FIX #2: Send full payload to prevent backend from wiping config
    const res = await axios.post(`${getSDControllerApiEndpoint()}/sd_controller`, {
      method: 'set-config',
      payload: buildFullPayload({ service: newVal ? 'enable' : 'disable' })
    })
    if (res.data.code === 200) {
      serviceEnabled.value = newVal
      notificationsStore.createNotification({
        title: 'Success',
        description: `Controller service ${newVal ? 'enabled' : 'disabled'}.`,
        kind: 'success'
      })
      // FIX #1: Reset writeInFlight before fetching so the call isn't skipped
      togglingService.value = false
      writeInFlight.value = false
      await fetchConfiguration(true)
      return // skip finally (already reset)
    } else {
      formService.value = !newVal
      notificationsStore.createNotification({
        title: 'Error',
        description: 'Failed to toggle service.',
        kind: 'error'
      })
    }
  } catch {
    formService.value = !newVal
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to toggle service.',
      kind: 'error'
    })
  } finally {
    togglingService.value = false
    writeInFlight.value = false
  }
}

// ---- Polling ----
function startPolling() {
  stopPolling()
  pollTimer.value = window.setInterval(() => {
    fetchConfiguration(true)
    autoPingActiveServer()
  }, POLL_INTERVAL)
}

// Auto-ping the active (or main) server for real-time status
function autoPingActiveServer() {
  if (!serviceEnabled.value || pingInProgress.value || !hasConfig.value) return
  const target = activeModel.value === 'backup' ? 'backup' : 'main'
  const url = target === 'main' ? mainUrl.value : backupUrl.value
  if (url) pingServer(target, true)
}

function stopPolling() {
  if (pollTimer.value) {
    clearInterval(pollTimer.value)
    pollTimer.value = null
  }
}

// ---- Verify TLS Toggle ----
async function toggleVerifySSL(target: 'main' | 'backup', newVal: boolean) {
  if (!initialFetchDone.value) return
  if (target === 'backup' && !drConfigEditable.value) {
    backupVerifySSL.value = !newVal
    notificationsStore.createNotification({
      title: 'Failover Disabled',
      description: DR_CONFIG_DISABLED_MSG,
      kind: 'warning'
    })
    return
  }
  if (writeInFlight.value) {
    // FIX #6: Revert UI immediately if write blocked
    if (target === 'main') mainVerifySSL.value = !newVal
    else backupVerifySSL.value = !newVal
    return
  }
  writeInFlight.value = true
  try {
    // FIX #2: Send full payload with masked sentinel for secrets
    const payload = buildFullPayload()
    // Override the target server's verify_ssl
    if (target === 'main') {
      ;(payload.main as Record<string, string>).verify_ssl = newVal ? '1' : '0'
    } else {
      ;(payload.backup as Record<string, string>).verify_ssl = newVal ? '1' : '0'
    }
    const res = await axios.post(`${getSDControllerApiEndpoint()}/sd_controller`, {
      method: 'set-config',
      payload
    })
    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: 'Success',
        description: `TLS verification ${newVal ? 'enabled' : 'disabled'} for ${target === 'main' ? 'DC' : 'DR'}.`,
        kind: 'success'
      })
    } else {
      if (target === 'main') mainVerifySSL.value = !newVal
      else backupVerifySSL.value = !newVal
    }
  } catch {
    if (target === 'main') mainVerifySSL.value = !newVal
    else backupVerifySSL.value = !newVal
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to update TLS setting.',
      kind: 'error'
    })
  } finally {
    writeInFlight.value = false
  }
}

// ---- Toggle handlers (called by template, NOT by watch) ----
function onServiceToggle(newVal: boolean) {
  if (!initialFetchDone.value) return
  toggleService(newVal)
}

function onFailoverToggle(newVal: boolean) {
  if (!initialFetchDone.value) return
  toggleFailover(newVal)
}

// ---- Lifecycle ----
onMounted(async () => {
  await fetchConfiguration()
  initialFetchDone.value = true
  // Auto-ping active server for real-time connection status
  autoPingActiveServer()
  startPolling()
})

onUnmounted(() => {
  componentAlive.value = false
  stopPolling()
})
</script>

<template>
  <div>
    <NeHeading tag="h3" class="mb-2">SD-WAN Controller</NeHeading>
    <p class="mb-6 max-w-2xl text-sm text-gray-500 dark:text-gray-400">
      Connect this device to an SD-WAN controller for centralized management. Configure DC
      (primary) and DR (backup) servers to ensure high availability and automatic failover with
      out-of-band management plane.
    </p>

    <NeSkeleton v-if="loading" :lines="10" size="lg" />

    <NeInlineNotification
      v-else-if="fetchError"
      kind="warning"
      :title="'Configuration Unavailable'"
      :description="fetchError"
      class="mb-4"
    />

    <template v-else>
      <!-- ========== REAL-TIME STATUS OVERVIEW ========== -->
      <div
        class="mb-6 rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
      >
        <div
          class="flex items-center justify-between border-b border-gray-100 px-5 py-3 dark:border-gray-700"
        >
          <div class="flex items-center gap-2">
            <FontAwesomeIcon
              :icon="['fas', 'tower-broadcast']"
              class="h-4 w-4 text-indigo-500"
            />
            <span class="text-sm font-semibold text-gray-900 dark:text-gray-100"
              >Live Status</span
            >
          </div>
          <div class="flex items-center gap-3">
            <span v-if="lastRefreshText" class="text-xs text-gray-400">
              Updated {{ lastRefreshText }}
            </span>
            <div
              class="h-2 w-2 rounded-full"
              :class="
                effectiveConnected
                  ? 'animate-pulse bg-green-500'
                  : connectionLabel === 'No Mgmt IP'
                    ? 'animate-pulse bg-amber-400'
                    : 'bg-red-400'
              "
            />
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-6">
          <div
            class="flex flex-col items-center rounded-md border border-gray-100 p-3 dark:border-gray-700"
          >
            <span
              class="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >Service</span
            >
            <NeBadge
              :kind="serviceEnabled ? 'success' : 'secondary'"
              :text="serviceEnabled ? 'Enabled' : 'Disabled'"
            />
          </div>
          <div
            class="flex flex-col items-center rounded-md border border-gray-100 p-3 dark:border-gray-700"
          >
            <span
              class="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >Connection</span
            >
            <NeBadge
              :kind="connectionBadge"
              :text="connectionLabel"
            />
          </div>
          <div
            class="flex flex-col items-center rounded-md border border-gray-100 p-3 dark:border-gray-700"
          >
            <span
              class="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >Active Server</span
            >
            <NeBadge :kind="activeServerBadge" :text="activeServerLabel" />
          </div>
          <div
            class="flex flex-col items-center rounded-md border border-gray-100 p-3 dark:border-gray-700"
          >
            <span
              class="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >Failover</span
            >
            <NeBadge
              :kind="serviceEnabled && failoverEnabled ? 'success' : 'secondary'"
              :text="serviceEnabled && failoverEnabled ? 'Active' : 'Inactive'"
            />
          </div>
          <div
            class="flex flex-col items-center rounded-md border border-gray-100 p-3 dark:border-gray-700"
          >
            <span
              class="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >Management IP</span
            >
            <span
              class="text-sm font-semibold"
              :class="
                managementIp
                  ? 'text-gray-900 dark:text-gray-100'
                  : 'text-red-500 dark:text-red-400'
              "
            >{{ managementIp || 'No IP' }}</span>
          </div>
          <div
            class="flex flex-col items-center rounded-md border border-gray-100 p-3 dark:border-gray-700"
          >
            <span
              class="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >Device Status</span
            >
            <NeBadge :kind="deviceStatusBadge" :text="deviceStatus" />
          </div>
        </div>
      </div>

      <!-- ========== SERVICE TOGGLE ========== -->
      <div
        class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900"
      >
        <NeToggle
          v-model="formService"
          :topLabel="'Controller Service'"
          :label="togglingService ? 'Saving...' : formService ? 'Enabled' : 'Disabled'"
          :disabled="togglingService || writeInFlight"
          @update:modelValue="onServiceToggle"
        />
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          Enable or disable the SD-WAN controller connection service on this device.
        </p>
      </div>

      <template v-if="serviceEnabled">
        <!-- ========== SERVER CARDS ========== -->
        <div class="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <!-- DC (Main) Server -->
          <div
            class="rounded-lg border bg-white p-6 dark:bg-gray-900"
            :class="
              mainIsActive
                ? 'border-green-300 ring-1 ring-green-200 dark:border-green-700 dark:ring-green-800'
                : 'border-gray-200 dark:border-gray-700'
            "
          >
            <div class="mb-4 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <FontAwesomeIcon :icon="['fas', 'server']" class="h-4 w-4 text-indigo-500" />
                <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  DC (Main Server)
                </h5>
              </div>
              <div class="flex items-center gap-2">
                <NeBadge v-if="mainIsActive" kind="success" text="ACTIVE" />
                <!-- Add button (shown when slot is empty) -->
                <NeButton
                  v-if="!mainConfigured"
                  size="sm"
                  kind="primary"
                  :disabled="writeInFlight"
                  @click="openDrawer('main', 'add')"
                >
                  <template #prefix>
                    <FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" />
                  </template>
                  Add
                </NeButton>
                <!-- Edit button (shown when configured) -->
                <NeButton
                  v-if="mainConfigured"
                  size="sm"
                  kind="tertiary"
                  :disabled="writeInFlight"
                  @click="openDrawer('main', 'edit')"
                >
                  <template #prefix>
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-3 w-3" />
                  </template>
                  Edit
                </NeButton>
                <!-- Delete button (shown when configured) -->
                <NeButton
                  v-if="mainConfigured"
                  size="sm"
                  kind="tertiary"
                  :disabled="writeInFlight"
                  @click="openDeleteConfirmation('main')"
                >
                  <template #prefix>
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                  </template>
                </NeButton>
              </div>
            </div>

            <div
              v-if="mainConfigured"
              class="mb-3 flex items-center justify-between rounded-md px-3 py-2"
              :class="
                mainIsActive
                  ? 'bg-green-50 dark:bg-green-900/20'
                  : mainPingResult === 'ok'
                    ? 'bg-green-50 dark:bg-green-900/10'
                    : mainPingResult === 'fail'
                      ? 'bg-red-50 dark:bg-red-900/20'
                      : 'bg-gray-50 dark:bg-gray-800/50'
              "
            >
              <div class="flex items-center gap-2">
                <div
                  class="h-2 w-2 rounded-full"
                  :class="
                    mainIsActive
                      ? 'animate-pulse bg-green-500'
                      : mainPingResult === 'ok'
                        ? 'bg-green-500'
                        : mainPingResult === 'fail'
                          ? 'bg-red-400'
                          : 'bg-gray-400'
                  "
                />
                <span
                  class="text-xs font-medium"
                  :class="
                    mainIsActive
                      ? 'text-green-700 dark:text-green-400'
                      : mainPingResult === 'ok'
                        ? 'text-green-600 dark:text-green-400'
                        : mainPingResult === 'fail'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-gray-500'
                  "
                >
                  {{
                    mainIsActive
                      ? 'Connected — Active'
                      : mainPingResult === 'ok'
                        ? `Reachable ${mainPingLatency}`
                        : mainPingResult === 'fail'
                          ? 'Unreachable'
                          : connected
                            ? 'Standby'
                            : 'Not checked'
                  }}
                </span>
              </div>
              <NeButton
                size="xs"
                kind="tertiary"
                :loading="pingingMain"
                :disabled="pingInProgress || !mainUrl"
                @click="pingServer('main')"
              >
                Ping
              </NeButton>
            </div>

            <div v-if="mainConfigured" class="space-y-3 text-sm">
              <div class="flex justify-between">
                <span class="text-gray-500 dark:text-gray-400">URL</span>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{
                  mainUrl || '—'
                }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-gray-500 dark:text-gray-400">Shared Secret</span>
                <div class="flex items-center gap-1">
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{
                    mainSharedSecret
                      ? showMainSecret
                        ? mainSharedSecret
                        : '********'
                      : '—'
                  }}</span>
                  <button
                    v-if="mainSharedSecret"
                    class="ml-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    @click="showMainSecret = !showMainSecret"
                  >
                    <FontAwesomeIcon
                      :icon="['fas', showMainSecret ? 'eye-slash' : 'eye']"
                      class="h-3.5 w-3.5"
                    />
                  </button>
                </div>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500 dark:text-gray-400">Management Interface</span>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{
                  friendlyIfaceName(mainManagementInterface)
                }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500 dark:text-gray-400">Management IP</span>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{
                  mainMgmtIp || '—'
                }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-gray-500 dark:text-gray-400">Verify TLS</span>
                <NeToggle
                  v-model="mainVerifySSL"
                  :label="mainVerifySSL ? 'Yes' : 'No'"
                  :disabled="writeInFlight"
                  @update:modelValue="(v: boolean) => toggleVerifySSL('main', v)"
                />
              </div>
            </div>
            <div v-else class="flex flex-col items-center py-8 text-center">
              <FontAwesomeIcon :icon="['fas', 'server']" class="mb-3 h-8 w-8 text-gray-300 dark:text-gray-600" />
              <p class="text-sm text-gray-500 dark:text-gray-400">No server configured</p>
              <p class="mt-1 text-xs text-gray-400 dark:text-gray-500">Click "Add" to configure the DC (Main) server.</p>
            </div>
          </div>

          <!-- DR (Backup) Server -->
          <div
            class="rounded-lg border bg-white p-6 dark:bg-gray-900"
            :class="
              backupIsActive
                ? 'border-amber-300 ring-1 ring-amber-200 dark:border-amber-700 dark:ring-amber-800'
                : drConfigEditable
                  ? 'border-gray-200 dark:border-gray-700'
                  : 'border-gray-200 dark:border-gray-700 opacity-70'
            "
          >
            <div class="mb-4 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <FontAwesomeIcon
                  :icon="['fas', 'shield-halved']"
                  class="h-4 w-4 text-amber-500"
                />
                <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  DR (Backup Server)
                </h5>
                <span
                  v-if="!drConfigEditable"
                  class="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                >
                  Enable Failover To Edit
                </span>
              </div>
              <div class="flex items-center gap-2">
                <NeBadge v-if="backupIsActive" kind="warning" text="ACTIVE" />
                <!-- Add button (shown when slot is empty) -->
                <NeButton
                  v-if="!backupConfigured"
                  size="sm"
                  kind="primary"
                  :disabled="writeInFlight || !drConfigEditable"
                  @click="openDrawer('backup', 'add')"
                >
                  <template #prefix>
                    <FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" />
                  </template>
                  Add
                </NeButton>
                <!-- Edit button (shown when configured) -->
                <NeButton
                  v-if="backupConfigured"
                  size="sm"
                  kind="tertiary"
                  :disabled="writeInFlight || !drConfigEditable"
                  @click="openDrawer('backup', 'edit')"
                >
                  <template #prefix>
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-3 w-3" />
                  </template>
                  Edit
                </NeButton>
                <!-- Delete button (shown when configured) -->
                <NeButton
                  v-if="backupConfigured"
                  size="sm"
                  kind="tertiary"
                  :disabled="writeInFlight"
                  @click="openDeleteConfirmation('backup')"
                >
                  <template #prefix>
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                  </template>
                </NeButton>
              </div>
            </div>

            <div
              v-if="backupConfigured"
              class="mb-3 flex items-center justify-between rounded-md px-3 py-2"
              :class="
                backupIsActive
                  ? 'bg-amber-50 dark:bg-amber-900/20'
                  : backupPingResult === 'ok'
                    ? 'bg-green-50 dark:bg-green-900/10'
                    : backupPingResult === 'fail'
                      ? 'bg-red-50 dark:bg-red-900/20'
                      : 'bg-gray-50 dark:bg-gray-800/50'
              "
            >
              <div class="flex items-center gap-2">
                <div
                  class="h-2 w-2 rounded-full"
                  :class="
                    backupIsActive
                      ? 'animate-pulse bg-amber-500'
                      : backupPingResult === 'ok'
                        ? 'bg-green-500'
                        : backupPingResult === 'fail'
                          ? 'bg-red-400'
                          : 'bg-gray-400'
                  "
                />
                <span
                  class="text-xs font-medium"
                  :class="
                    backupIsActive
                      ? 'text-amber-700 dark:text-amber-400'
                      : backupPingResult === 'ok'
                        ? 'text-green-600 dark:text-green-400'
                        : backupPingResult === 'fail'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-gray-500'
                  "
                >
                  {{
                    backupIsActive
                      ? 'Connected — Active'
                      : backupPingResult === 'ok'
                        ? `Reachable ${backupPingLatency}`
                        : backupPingResult === 'fail'
                          ? 'Unreachable'
                          : connected
                            ? 'Standby'
                            : 'Not checked'
                  }}
                </span>
              </div>
              <NeButton
                size="xs"
                kind="tertiary"
                :loading="pingingBackup"
                :disabled="pingInProgress || !backupUrl || !drConfigEditable"
                @click="pingServer('backup')"
              >
                Ping
              </NeButton>
            </div>

            <div v-if="backupConfigured" class="space-y-3 text-sm">
              <div class="flex justify-between">
                <span class="text-gray-500 dark:text-gray-400">URL</span>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{
                  backupUrl || '—'
                }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-gray-500 dark:text-gray-400">Shared Secret</span>
                <div class="flex items-center gap-1">
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{
                    backupSharedSecret
                      ? showBackupSecret
                        ? backupSharedSecret
                        : '********'
                      : '—'
                  }}</span>
                  <button
                    v-if="backupSharedSecret"
                    class="ml-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    @click="showBackupSecret = !showBackupSecret"
                  >
                    <FontAwesomeIcon
                      :icon="['fas', showBackupSecret ? 'eye-slash' : 'eye']"
                      class="h-3.5 w-3.5"
                    />
                  </button>
                </div>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500 dark:text-gray-400">Management Interface</span>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{
                  friendlyIfaceName(backupManagementInterface)
                }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-500 dark:text-gray-400">Management IP</span>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{
                  backupMgmtIp || '—'
                }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-gray-500 dark:text-gray-400">Verify TLS</span>
                <NeToggle
                  v-model="backupVerifySSL"
                  :label="backupVerifySSL ? 'Yes' : 'No'"
                  :disabled="writeInFlight || !drConfigEditable"
                  @update:modelValue="(v: boolean) => toggleVerifySSL('backup', v)"
                />
              </div>
            </div>
            <div v-else class="flex flex-col items-center py-8 text-center">
              <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="mb-3 h-8 w-8 text-gray-300 dark:text-gray-600" />
              <p class="text-sm text-gray-500 dark:text-gray-400">No server configured</p>
              <p
                class="mt-1 text-xs"
                :class="drConfigEditable ? 'text-gray-400 dark:text-gray-500' : 'text-amber-600 dark:text-amber-400'"
              >
                {{
                  drConfigEditable
                    ? 'Click "Add" to configure the DR (Backup) server.'
                    : 'Enable DC/DR Automatic Failover to configure DR (Backup) server.'
                }}
              </p>
            </div>
          </div>
        </div>

        <!-- ========== DC/DR FAILOVER ========== -->
        <div
          class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="mb-3 flex items-center gap-2">
            <FontAwesomeIcon :icon="['fas', 'rotate']" class="h-4 w-4 text-emerald-500" />
            <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
              DC/DR Automatic Failover
            </h5>
          </div>
          <div class="flex items-start gap-6">
            <div class="flex-1">
              <NeToggle
                v-model="formFailover"
                :label="togglingFailover ? 'Saving...' : formFailover ? 'Enabled' : 'Disabled'"
                :disabled="togglingFailover || writeInFlight"
                @update:modelValue="onFailoverToggle"
              />
              <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
                When enabled, failover monitors the primary controller via the out-of-band
                management plane. If it becomes unreachable (3 failures in ~90s), the device
                switches to the backup controller and automatically returns to the primary when it
                recovers.
              </p>
            </div>
            <div
              v-if="formFailover && connected"
              class="flex-shrink-0 rounded-md border border-gray-100 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800"
            >
              <span class="text-xs font-medium text-gray-500 dark:text-gray-400"
                >Currently on</span
              >
              <div class="mt-1">
                <NeBadge
                  :kind="activeModel === 'main' ? 'success' : 'warning'"
                  :text="activeModel === 'main' ? 'DC (Main)' : 'DR (Backup)'"
                />
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>

    <!-- ========== EDIT DRAWER ========== -->
    <NeSideDrawer :isShown="drawerOpen" :title="drawerTitle" @close="closeDrawer">
      <div class="flex flex-col gap-y-4">
        <NeTextInput
          v-model="drawerUrl"
          label="Controller URL"
          :placeholder="
            drawerTarget === 'main'
              ? 'https://controller.example.com'
              : 'https://backup-controller.example.com'
          "
          :disabled="saving"
        >
          <template #tooltip>
            <NeTooltip>
              <template #content>Full URL of the controller API endpoint.</template>
            </NeTooltip>
          </template>
        </NeTextInput>

        <NeTextInput
          v-model="drawerSecret"
          label="Shared Secret"
          placeholder="Enter shared secret"
          :disabled="saving"
          isPassword
        >
          <template #tooltip>
            <NeTooltip>
              <template #content
                >Registration shared secret configured on the controller.</template
              >
            </NeTooltip>
          </template>
        </NeTextInput>

        <NeCombobox
          v-model="drawerInterface"
          :options="interfaceOptions"
          label="Management Interface"
          :noResultsLabel="'No results'"
          :limitedOptionsLabel="'More'"
          :noOptionsLabel="'None'"
          :selected-label="'Selected'"
          :user-input-label="'Custom'"
          :optionalLabel="''"
          :disabled="saving"
        />

        <NeCheckbox v-model="drawerVerifySSL" label="Verify TLS Certificate" :disabled="saving" />
      </div>

      <div class="flex justify-end gap-3 pt-4">
        <NeButton kind="tertiary" :disabled="saving" @click="closeDrawer">Cancel</NeButton>
        <NeButton kind="primary" :loading="saving" :disabled="saving" @click="saveDrawer">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" />
          </template>
          {{ drawerMode === 'add' ? 'Save' : 'Update' }}
        </NeButton>
      </div>
    </NeSideDrawer>

    <DeleteModal
      :visible="showDeleteModal"
      :title="`Remove ${deleteTarget === 'main' ? 'DC (Main)' : 'DR (Backup)'} Server`"
      deleteButtonLabel="Remove Server"
      errorNotificationTitle="Cannot remove server"
      :deleteFunction="performDelete"
      @close="showDeleteModal = false"
      @reloadData="fetchConfiguration"
    >
      Are you sure? This will clear the URL, secret, and interface settings.
      If this is the active server, the device will be unregistered and failover will be disabled.
    </DeleteModal>
  </div>
</template>
