<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  SD-WAN Fabric Setup Wizard — stepped slider with progress bar
-->

<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { Success } from '@/lib/tost'
import {
  validateIp4Address,
  validateIp4Cidr,
  validateUciName
} from '@/lib/validation'
import {
  NeButton,
  NeTextInput,
  NeCombobox,
  NeToggle,
  NeInlineNotification,
  NeBadge
} from '@nethesis/vue-components'
import { WAN_MODES, LINK_TYPE_OPTIONS } from '@/constants/nsBonding'
import NeCopyField from '@/components/standalone/NeCopyField.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Props ----

const props = defineProps<{
  tunnelConfigured: boolean
  membersCount: number
  monitorsCount: number
  policiesCount: number
  tunnelCount: number
}>()

const emit = defineEmits<{
  (e: 'switch-tab', tab: string): void
  (e: 'complete'): void
  (e: 'cancel'): void
}>()

// ---- Composables ----

const { t } = useI18n()
const router = useRouter()
const notificationsStore = useNotificationsStore()
const {
  setOverlay,
  addMember,
  editMember,
  deleteMember,
  listMembers,
  getIpsecConfig,
  setIpsecConfig,
  getAvailableInterfaces,
  getOverlayStatus,
  addPathMonitor,
  editPathMonitor,
  deletePathMonitor,
  listPathMonitors,
  addQualityTier,
  editQualityTier,
  deleteQualityTier,
  setMeshConfig,
  enableOverlay,
  createMplsInternetPolicies,
  addTunnel,
  editTunnel,
  listTunnels
} = useNsBonding()

// ---- Wizard Step Navigation (slide-based) ----

const currentStep = ref(0)
const wizardCollapsed = ref(false)

function goToStep(idx: number) {
  if (idx < 0 || idx >= wizardSteps.value.length) return
  // Enforce sequential flow: can go back to any completed step,
  // but cannot skip ahead past the first incomplete required step.
  if (idx > currentStep.value) {
    // Only allow advancing if all required steps before idx are complete
    for (let i = 0; i < idx; i++) {
      const s = wizardSteps.value[i]
      if (s && s.required && s.status !== 'complete') return
    }
  }
  currentStep.value = idx
}

function canGoToStep(idx: number): boolean {
  if (idx <= currentStep.value) return true // can always go back
  for (let i = 0; i < idx; i++) {
    const s = wizardSteps.value[i]
    if (s && s.required && s.status !== 'complete') return false
  }
  return true
}

function nextStep() {
  if (currentStep.value < wizardSteps.value.length - 1) {
    currentStep.value++
  }
}

function prevStep() {
  if (currentStep.value > 0) {
    currentStep.value--
  }
}

// ---- Internal counts (fetched by this component) ----

const internalMonitorCount = ref(0)
const internalTierCount = ref(0)

async function loadInternalCounts() {
  try {
    const res = await listPathMonitors()
    const data = res?.result ?? res
    if (Array.isArray(data)) {
      internalMonitorCount.value = data.length
      existingMonitorsDetail.value = data.map((m: any) => ({
        name: m.name || m['.name'] || '',
        protocol: m.protocol || 'ping',
        server: m.server || '',
        interval: m.interval || '5000',
        members: Array.isArray(m.members) ? m.members : [],
        enabled: m.enabled || '1'
      }))
      let tiers = 0
      const allTiers: ExistingTier[] = []
      for (const m of data) {
        const monName = m.name || (m as any)['.name'] || ''
        const qt = (m as any).quality_tiers
        if (Array.isArray(qt)) {
          tiers += qt.length
          for (const t of qt) {
            allTiers.push({
              name: t.name || t['.name'] || `${monName}_tier${t.tier_id || ''}`,
              path_monitor: t.path_monitor || monName,
              tier_id: String(t.tier_id || ''),
              max_latency: String(t.max_latency || ''),
              max_jitter: String(t.max_jitter || ''),
              max_loss: String(t.max_loss || ''),
              min_mos: t.min_mos ? String(t.min_mos) : ''
            })
          }
        } else if (qt && typeof qt === 'object') {
          const entries = Object.entries(qt)
          tiers += entries.length
          for (const [tName, tVal] of entries) {
            const tv = tVal as any
            allTiers.push({
              name: tName,
              path_monitor: tv.path_monitor || monName,
              tier_id: String(tv.tier_id || ''),
              max_latency: String(tv.max_latency || ''),
              max_jitter: String(tv.max_jitter || ''),
              max_loss: String(tv.max_loss || ''),
              min_mos: tv.min_mos ? String(tv.min_mos) : ''
            })
          }
        }
      }
      internalTierCount.value = tiers
      existingTiersDetail.value = allTiers
      monitorOptions.value = data.map((m: any) => ({
        id: m.name || m['.name'] || '',
        label: m.name || m['.name'] || ''
      })).filter((o: any) => o.id)
    }
  } catch { /* ignore */ }
}

// ---- Existing items data (for mini-tables in wizard steps) ----

interface ExistingMember {
  name: string
  interface: string
  port: string
  weight: string
  enabled: string
  gateway?: string
  dst_ip?: string
  link_type?: string
}
interface ExistingMonitor {
  name: string
  protocol: string
  server: string
  interval: string
  members: string[]
  enabled: string
}
interface ExistingTier {
  name: string
  path_monitor: string
  tier_id: string
  max_latency: string
  max_jitter: string
  max_loss: string
  min_mos?: string
}

const existingMembersDetail = ref<ExistingMember[]>([])
const existingMonitorsDetail = ref<ExistingMonitor[]>([])
const existingTiersDetail = ref<ExistingTier[]>([])

const editingExistingMember = ref<string | null>(null)
const editingExistingMonitor = ref<string | null>(null)
const editingExistingTier = ref<string | null>(null)

const showAddMemberForm = ref(false)
const showAddMonitorForm = ref(false)

async function loadExistingMembersDetail() {
  try {
    const res = await listMembers()
    const data = res?.result ?? res
    if (Array.isArray(data)) {
      existingMembersDetail.value = data.map((m: any) => ({
        name: m.name || '',
        interface: m.ifname || m.interface || '',
        port: String(m.port || ''),
        weight: String(m.weight || '50'),
        enabled: String(m.enabled ?? '1'),
        gateway: m.gateway || '',
        link_type: m.link_type || ''
      }))
    } else if (data && typeof data === 'object') {
      existingMembersDetail.value = Object.entries(data).map(([name, val]: [string, any]) => ({
        name,
        interface: val.ifname || val.interface || '',
        port: String(val.port || ''),
        weight: String(val.weight || '50'),
        enabled: String(val.enabled ?? '1'),
        gateway: val.gateway || '',
        link_type: val.link_type || ''
      }))
    }
  } catch { /* ignore */ }
}

// ---- Edit/delete existing members ----

function startEditExistingMember(member: ExistingMember) {
  editingExistingMember.value = member.name
  memberForm.value = {
    name: member.name,
    iface: member.interface,
    gateway: member.gateway || '',
    dst_ip: member.dst_ip || '',
    link_type: member.link_type || 'internet',
    port: member.port,
    weight: member.weight,
    enabled: member.enabled === '1'
  }
  editingMemberIdx.value = -1
  memberErrorBag.value = {}
  showAddMemberForm.value = true
}

async function saveExistingMember() {
  memberError.value = { title: '', description: '' }
  memberErrorBag.value = {}
  if (!memberForm.value.iface.trim()) memberErrorBag.value.memberIface = t('Interface is required.')
  const port = parseInt(memberForm.value.port, 10)
  if (isNaN(port) || port < 1024 || port > 65535) memberErrorBag.value.memberPort = t('Port must be 1024-65535.')
  const weight = parseInt(memberForm.value.weight, 10)
  const minWeight = wanMode.value === 'dual_standby' ? 0 : 1
  if (isNaN(weight) || weight < minWeight || weight > 100) memberErrorBag.value.memberWeight = t(minWeight === 0 ? 'Weight must be 0-100 (0=standby).' : 'Weight must be 1-100.')
  if (memberForm.value.gateway.trim() && !validateIp4Address(memberForm.value.gateway.trim()).valid) {
    memberErrorBag.value.memberGateway = t('Must be a valid IPv4 address.')
  }
  if (memberForm.value.dst_ip?.trim() && !validateIp4Address(memberForm.value.dst_ip.trim()).valid) {
    memberErrorBag.value.memberDstIp = t('Must be a valid IPv4 address.')
  }
  const portConflict = existingMembersDetail.value.some(m => m.name !== editingExistingMember.value && m.port === memberForm.value.port)
  if (portConflict) memberErrorBag.value.memberPort = t('Port already in use on the router.')
  if (Object.keys(memberErrorBag.value).length > 0) return

  memberSaving.value = true
  try {
    const editData: Record<string, any> = {
      interface: memberForm.value.iface.trim(),
      gateway: memberForm.value.gateway.trim() || undefined,
      port: memberForm.value.port,
      weight: memberForm.value.weight,
      enabled: memberForm.value.enabled ? '1' : '0'
    }
    if (memberForm.value.dst_ip?.trim()) {
      editData.dst_ip = memberForm.value.dst_ip.trim()
    }
    if (wanMode.value === 'mpls_internet' && memberForm.value.link_type) {
      editData.link_type = memberForm.value.link_type
    }
    const res = await editMember(editingExistingMember.value!, editData as any)
    if ((res as any)?.error) {
      memberError.value = { title: t('Error'), description: extractError(res) }
      return
    }
    notificationsStore.createNotification({ title: Success, description: t('Member updated.'), kind: 'success' })
    editingExistingMember.value = null
    showAddMemberForm.value = false
    resetMemberForm()
    await loadExistingMembersDetail()
    await loadExistingMembers()
    emit('complete')
  } catch (err: any) {
    memberError.value = { title: t('Error'), description: err?.message || t('Failed to update member.') }
  } finally {
    memberSaving.value = false
  }
}

function cancelEditExistingMember() {
  editingExistingMember.value = null
  resetMemberForm()
  if (existingMembersDetail.value.length > 0) showAddMemberForm.value = false
}

async function doDeleteExistingMember(name: string) {
  try {
    const res = await deleteMember(name)
    if ((res as any)?.error) {
      const errObj = (res as any).error
      const msg = errObj?.references
        ? `Cannot delete: referenced by ${errObj.references.join(', ')}`
        : (typeof errObj === 'string' ? errObj : errObj?.message || 'Delete failed')
      memberError.value = { title: t('Error'), description: msg }
      return
    }
    notificationsStore.createNotification({ title: Success, description: t('Member deleted.'), kind: 'success' })
    await loadExistingMembersDetail()
    await loadExistingMembers()
    emit('complete')
  } catch (err: any) {
    memberError.value = { title: t('Error'), description: err?.message || t('Failed to delete member.') }
  }
}

// ---- Edit/delete existing monitors ----

function startEditExistingMonitor(monitor: ExistingMonitor) {
  editingExistingMonitor.value = monitor.name
  monitorForm.value = {
    name: monitor.name,
    protocol: monitor.protocol,
    server: monitor.server,
    interval: monitor.interval,
    failtime: '3',
    recovertime: '3',
    max_latency: '',
    max_jitter: '',
    max_loss: '',
    members: [...monitor.members]
  }
  monitorErrorBag.value = {}
  showAddMonitorForm.value = true
}

async function saveExistingMonitor() {
  monitorError.value = { title: '', description: '' }
  monitorErrorBag.value = {}
  if (!monitorForm.value.server.trim()) monitorErrorBag.value.monServer = t('Server address is required.')
  const interval = parseInt(monitorForm.value.interval, 10)
  if (isNaN(interval) || interval < 1000 || interval > 60000) monitorErrorBag.value.monInterval = t('Interval must be 1000-60000 ms.')
  if (Object.keys(monitorErrorBag.value).length > 0) return

  monitorSaving.value = true
  try {
    const payload: Record<string, any> = {
      protocol: monitorForm.value.protocol,
      server: monitorForm.value.server.trim(),
      interval: monitorForm.value.interval,
      enabled: '1'
    }
    if (monitorForm.value.members.length > 0) payload.members = monitorForm.value.members
    if (monitorForm.value.max_latency) payload.latency_max = monitorForm.value.max_latency
    if (monitorForm.value.max_jitter) payload.jitter_max = monitorForm.value.max_jitter
    if (monitorForm.value.max_loss) payload.loss_max = monitorForm.value.max_loss

    const res = await editPathMonitor(editingExistingMonitor.value!, payload as any)
    if ((res as any)?.error) {
      monitorError.value = { title: t('Error'), description: extractError(res) }
      return
    }
    notificationsStore.createNotification({ title: Success, description: t('Monitor updated.'), kind: 'success' })
    editingExistingMonitor.value = null
    showAddMonitorForm.value = false
    monitorForm.value = { name: '', protocol: 'ping', server: '8.8.8.8', interval: '5000', failtime: '3', recovertime: '3', max_latency: '', max_jitter: '', max_loss: '', members: [] }
    await loadInternalCounts()
    emit('complete')
  } catch (err: any) {
    monitorError.value = { title: t('Error'), description: err?.message || t('Failed to update monitor.') }
  } finally {
    monitorSaving.value = false
  }
}

function cancelEditExistingMonitor() {
  editingExistingMonitor.value = null
  monitorForm.value = { name: '', protocol: 'ping', server: '8.8.8.8', interval: '5000', failtime: '3', recovertime: '3', max_latency: '', max_jitter: '', max_loss: '', members: [] }
  monitorErrorBag.value = {}
  showAddMonitorForm.value = false
}

async function doDeleteExistingMonitor(name: string) {
  try {
    const res = await deletePathMonitor(name)
    if ((res as any)?.error) {
      monitorError.value = { title: t('Error'), description: extractError(res) }
      return
    }
    notificationsStore.createNotification({ title: Success, description: t('Monitor deleted.'), kind: 'success' })
    await loadInternalCounts()
    emit('complete')
  } catch (err: any) {
    monitorError.value = { title: t('Error'), description: err?.message || t('Failed to delete monitor.') }
  }
}

// ---- Edit/delete existing tiers ----

function startEditExistingTier(tier: ExistingTier) {
  editingExistingTier.value = tier.name
  tierForm.value = {
    path_monitor: tier.path_monitor,
    tier_id: tier.tier_id,
    max_latency: tier.max_latency,
    max_jitter: tier.max_jitter,
    max_loss: tier.max_loss,
    min_mos: tier.min_mos || ''
  }
  tierErrorBag.value = {}
}

async function saveExistingTier() {
  tierError.value = { title: '', description: '' }
  if (!validateTierForm()) return

  tierSaving.value = true
  try {
    const payload: Record<string, any> = {
      path_monitor: tierForm.value.path_monitor,
      tier_id: tierForm.value.tier_id,
      latency_max: tierForm.value.max_latency,
      jitter_max: tierForm.value.max_jitter,
      loss_max: tierForm.value.max_loss
    }
    if (tierForm.value.min_mos) payload.mos_min = tierForm.value.min_mos

    const res = await editQualityTier(editingExistingTier.value!, payload as any)
    if ((res as any)?.error) {
      tierError.value = { title: t('Error'), description: extractError(res) }
      return
    }
    notificationsStore.createNotification({ title: Success, description: t('Tier updated.'), kind: 'success' })
    editingExistingTier.value = null
    tierForm.value = { path_monitor: '', tier_id: '1', max_latency: '100', max_jitter: '30', max_loss: '1', min_mos: '' }
    await loadInternalCounts()
    emit('complete')
  } catch (err: any) {
    tierError.value = { title: t('Error'), description: err?.message || t('Failed to update tier.') }
  } finally {
    tierSaving.value = false
  }
}

function cancelEditExistingTier() {
  editingExistingTier.value = null
  tierForm.value = { path_monitor: '', tier_id: '1', max_latency: '100', max_jitter: '30', max_loss: '1', min_mos: '' }
  tierErrorBag.value = {}
}

async function doDeleteExistingTier(name: string) {
  try {
    const res = await deleteQualityTier(name)
    if ((res as any)?.error) {
      tierError.value = { title: t('Error'), description: extractError(res) }
      return
    }
    notificationsStore.createNotification({ title: Success, description: t('Tier deleted.'), kind: 'success' })
    await loadInternalCounts()
    emit('complete')
  } catch (err: any) {
    tierError.value = { title: t('Error'), description: err?.message || t('Failed to delete tier.') }
  }
}

// ---- Expose expandStep for BondView shortcut ----

function expandStep(key: string) {
  const idx = wizardSteps.value.findIndex(s => s.key === key)
  if (idx >= 0) {
    wizardCollapsed.value = false
    currentStep.value = idx
  }
}

defineExpose({ expandStep })

// ---- Step definitions ----

const wizardSteps = computed(() => {
  const tunnelDone = props.tunnelConfigured
  const membersDone = props.membersCount > 0
  const monitorsDone = props.monitorsCount > 0 || internalMonitorCount.value > 0
  const tiersDone = internalTierCount.value > 0

  return [
    {
      key: 'tunnel',
      icon: 'tower-broadcast',
      title: t('Tunnel Configuration'),
      description: tunnelDone
        ? `${overlayRole.value} · ${overlayTunAddr.value} · MTU ${overlayMtu.value}`
        : t('Configure role, hub IP, overlay address, IPsec, and FEC.'),
      status: tunnelDone ? 'complete' as const : 'pending' as const,
      required: true
    },
    {
      key: 'members',
      icon: 'network-wired',
      title: t('WAN Members'),
      description: membersDone
        ? `${props.membersCount} ${t('member(s) configured')}`
        : t('Add WAN links for bonding tunnel traffic.'),
      status: membersDone ? 'complete' as const : 'pending' as const,
      required: true
    },
    {
      key: 'monitors',
      icon: 'heart-pulse',
      title: t('Path Monitors'),
      description: monitorsDone
        ? `${internalMonitorCount.value || props.monitorsCount} ${t('monitor(s) active')}`
        : t('Health checks to track link quality (latency, jitter, loss).'),
      status: monitorsDone ? 'complete' as const : 'optional' as const,
      required: false
    },
    {
      key: 'tiers',
      icon: 'layer-group',
      title: t('SLA Thresholds'),
      description: tiersDone
        ? `${internalTierCount.value} ${t('tier(s) defined')}`
        : t('Quality tiers that classify link health per monitor.'),
      status: tiersDone ? 'complete' as const : 'optional' as const,
      required: false
    }
  ]
})

const relatedLinks = computed(() => [
  {
    key: 'steering',
    icon: 'route',
    title: t('Traffic Steering'),
    badge: props.policiesCount > 0 ? `${props.policiesCount} active` : null,
    path: '/standalone/policy-engine/application-aware-routing'
  },
  {
    key: 'matrix',
    icon: 'table-cells',
    title: t('Quality Matrix'),
    badge: (internalMonitorCount.value > 0 && internalTierCount.value > 0) ? t('Ready') : null,
    path: '/standalone/policy-engine/performance-sla'
  }
])

const requiredComplete = computed(() => wizardSteps.value.filter(s => s.required && s.status === 'complete').length)
const requiredTotal = computed(() => wizardSteps.value.filter(s => s.required).length)
const allRequiredDone = computed(() => requiredComplete.value === requiredTotal.value)
const completedCount = computed(() => wizardSteps.value.filter(s => s.status === 'complete').length)

// Always start collapsed — user clicks header to expand
onMounted(() => {
  const firstIncomplete = wizardSteps.value.findIndex(s => s.required && s.status !== 'complete')
  if (firstIncomplete >= 0) {
    currentStep.value = firstIncomplete
  }
  wizardCollapsed.value = true
})

// =====================================================================
// Cancel & Wipe — tracks resources created during this wizard session
// =====================================================================

const createdMemberNames = ref<string[]>([])
const createdMonitorNames = ref<string[]>([])
const createdTierNames = ref<string[]>([])
const overlaySavedInSession = ref(false)
const cancelConfirmOpen = ref(false)
const cancelling = ref(false)

function handleCancelClick() {
  const hasSessionData =
    createdMemberNames.value.length > 0 ||
    createdMonitorNames.value.length > 0 ||
    createdTierNames.value.length > 0 ||
    overlaySavedInSession.value
  if (hasSessionData) {
    cancelConfirmOpen.value = true
  } else {
    wizardCollapsed.value = true
    currentStep.value = 0
    emit('cancel')
  }
}

async function cancelWizard() {
  cancelling.value = true
  try {
    // Delete quality tiers created in this session
    for (const name of createdTierNames.value) {
      try { await deleteQualityTier(name) } catch { /* best-effort */ }
    }
    // Delete monitors created in this session
    for (const name of createdMonitorNames.value) {
      try { await deletePathMonitor(name) } catch { /* best-effort */ }
    }
    // Delete members created in this session
    for (const name of createdMemberNames.value) {
      try { await deleteMember(name) } catch { /* best-effort */ }
    }
    // Reset overlay if it was configured in this session
    if (overlaySavedInSession.value) {
      try {
        await setOverlay({ role: '', hub_ip: '', tun_addr4: '', tun_mtu: '1400', fec_mode: 'off' })
      } catch { /* best-effort */ }
    }

    notificationsStore.createNotification({
      title: Success, description: t('Wizard cancelled. All changes have been reverted.'), kind: 'info'
    })
    cancelConfirmOpen.value = false
    wizardCollapsed.value = true
    currentStep.value = 0
    emit('cancel')
    emit('complete') // triggers parent refresh
  } catch { /* ignore */ }
  finally { cancelling.value = false }
}

// =====================================================================
// STEP 1: Tunnel Configuration
// =====================================================================

const topologyType = ref('hub-spoke')
const topologyOptions = [
  { label: t('Site-to-Site'), id: 'site-to-site', description: t('Two devices connected directly') },
  { label: t('Hub & Spoke'), id: 'hub-spoke', description: t('One hub, multiple spokes') },
  { label: t('Full Mesh (ADVPN)'), id: 'full-mesh', description: t('All devices connect to all — with direct shortcuts') }
]

const overlayRole = ref('spoke')
const overlayHubIp = ref('')
const overlayHubIp2 = ref('')
const overlayTunAddr = ref('')
const overlayMtu = ref('1400')
const overlayFecMode = ref('off')
const fecEnabled = ref(false)
const overlayPsk = ref('')
const pskMode = ref<'existing' | 'generate' | 'import'>('existing')
const pskImportValue = ref('')
const tunnelSaving = ref(false)
const wanMode = ref<'single' | 'dual_active' | 'dual_standby' | 'mpls_internet'>('single')
const secondaryWanIp = ref('')

// SD-WAN operating mode
const sdwanMode = ref<'underlay-only' | 'full' | 'overlay-only'>('underlay-only')
const sdwanModeOptions = [
  { label: 'Internet SD-WAN Only', id: 'underlay-only' },
  { label: 'Internet + VPN (Full)', id: 'full' },
  { label: 'VPN Only (All via Hub)', id: 'overlay-only' }
]

// IPsec security options
const ipsecEnabled = ref(true)
const ikeEncryption = ref('aes256')
const ikeHash = ref('sha256')
const ikeDhGroup = ref('modp2048')
const espEncryption = ref('aes256gcm16')
const espHash = ref('sha256')
const espDhGroup = ref('modp2048')

const ikeEncryptionOptions = [
  { label: 'AES-256', id: 'aes256' },
  { label: 'AES-128', id: 'aes128' },
  { label: 'AES-256-GCM', id: 'aes256gcm16' },
  { label: 'AES-128-GCM', id: 'aes128gcm16' },
  { label: 'ChaCha20-Poly1305', id: 'chacha20poly1305' }
]
const hashOptions = [
  { label: 'SHA-256', id: 'sha256' },
  { label: 'SHA-384', id: 'sha384' },
  { label: 'SHA-512', id: 'sha512' }
]
const dhGroupOptions = [
  { label: 'MODP 2048', id: 'modp2048' },
  { label: 'MODP 3072', id: 'modp3072' },
  { label: 'MODP 4096', id: 'modp4096' },
  { label: 'ECP 256', id: 'ecp256' },
  { label: 'ECP 384', id: 'ecp384' },
  { label: 'ECP 521', id: 'ecp521' }
]
const espEncryptionOptions = [
  { label: 'AES-256-GCM', id: 'aes256gcm16' },
  { label: 'AES-128-GCM', id: 'aes128gcm16' },
  { label: 'AES-256', id: 'aes256' },
  { label: 'AES-128', id: 'aes128' },
  { label: 'ChaCha20-Poly1305', id: 'chacha20poly1305' }
]

// Whether WAN mode needs two Hub IP fields
const needsDualHubIp = computed(() => wanMode.value === 'dual_active' || wanMode.value === 'mpls_internet')

// AEAD ciphers (GCM, ChaCha20-Poly1305) have built-in authentication — hash must be omitted
const isIkeAead = computed(() => /gcm|chacha20/.test(ikeEncryption.value))
const isEspAead = computed(() => /gcm|chacha20/.test(espEncryption.value))

const wanModeOptions = WAN_MODES.map(m => ({ ...m, label: t(m.label) }))
const linkTypeOptions = LINK_TYPE_OPTIONS

function generatePsk() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let result = ''
  const array = new Uint8Array(32)
  crypto.getRandomValues(array)
  for (let i = 0; i < 32; i++) result += chars[array[i]! % chars.length]
  overlayPsk.value = result
  pskMode.value = 'generate'
}
const tunnelError = ref({ title: '', description: '' })
const tunnelErrorBag = ref<Record<string, string>>({})

const roleOptions = [
  { label: 'Hub', id: 'hub' },
  { label: 'Spoke', id: 'spoke' }
]

const fecModeOptions = [
  { label: t('Off — No FEC'), id: 'off' },
  { label: t('Fixed — Constant overhead'), id: 'fixed' },
  { label: t('Adaptive — Dynamic based on loss'), id: 'adaptive' }
]

// Auto-set mesh_enabled based on topology
watch(topologyType, (val) => {
  if (val === 'site-to-site') {
    overlayRole.value = 'spoke'
  }
})

async function loadOverlayConfig() {
  try {
    const res = await getOverlayStatus()
    const data = res?.result ?? res
    if (data && !(data as any).error) {
      const cfg = (data as any).config || {}
      overlayRole.value = cfg.role || 'spoke'
      overlayHubIp.value = cfg.hub_ip || ''
      overlayTunAddr.value = cfg.tun_addr4 || ''
      overlayMtu.value = cfg.tun_mtu || '1400'
      overlayFecMode.value = cfg.fec_mode || 'off'
      fecEnabled.value = overlayFecMode.value !== 'off'
      wanMode.value = cfg.wan_mode || 'single'
      ipsecEnabled.value = cfg.ipsec_enabled !== '0'
      // For dual/mpls modes, extract hub IPs from wan_ips list
      if (Array.isArray(cfg.wan_ips) && cfg.wan_ips.length > 0) {
        overlayHubIp.value = cfg.wan_ips[0] || overlayHubIp.value
        if (cfg.wan_ips.length > 1) {
          overlayHubIp2.value = cfg.wan_ips[1] || ''
          secondaryWanIp.value = cfg.wan_ips[1] || ''
        }
      }
    }
  } catch { /* non-critical */ }
}

// Load IPsec crypto settings
async function loadIpsecCrypto() {
  try {
    const res = await getIpsecConfig()
    const data = (res?.result ?? res) as any
    if (data) {
      if (data.ike_encryption) ikeEncryption.value = data.ike_encryption
      if (data.ike_hash) ikeHash.value = data.ike_hash
      if (data.ike_dh_group) ikeDhGroup.value = data.ike_dh_group
      if (data.esp_encryption) espEncryption.value = data.esp_encryption
      if (data.esp_hash) espHash.value = data.esp_hash
      if (data.esp_dh_group) espDhGroup.value = data.esp_dh_group
      if (data.enabled !== undefined) ipsecEnabled.value = data.enabled === '1' || data.enabled === true
    }
  } catch { /* non-critical */ }
}

async function loadPsk() {
  try {
    const res = await getIpsecConfig()
    const data = res?.result ?? res
    if (data) {
      const psk = (data as any).psk || ''
      overlayPsk.value = psk
      // If PSK loaded from router, mark as existing so wizard shows "Configured" state
      if (psk) pskMode.value = 'existing'
    }
  } catch { /* non-critical */ }
}

function validateTunnelForm(): boolean {
  tunnelErrorBag.value = {}

  if (!overlayHubIp.value.trim()) {
    tunnelErrorBag.value.hubIp = t('Hub IP is required.')
  } else if (!validateIp4Address(overlayHubIp.value.trim()).valid) {
    tunnelErrorBag.value.hubIp = t('Must be a valid IPv4 address.')
  }

  // Validate second Hub IP for dual-WAN modes (Active/Active, MPLS+Internet)
  if (needsDualHubIp.value && overlayHubIp2.value.trim()) {
    if (!validateIp4Address(overlayHubIp2.value.trim()).valid) {
      tunnelErrorBag.value.hubIp2 = t('Must be a valid IPv4 address.')
    }
  }

  if (!overlayTunAddr.value.trim()) {
    tunnelErrorBag.value.tunAddr = t('Overlay address is required.')
  } else if (!validateIp4Cidr(overlayTunAddr.value.trim()).valid) {
    tunnelErrorBag.value.tunAddr = t('Must be in CIDR format (e.g. 10.254.0.1/24).')
  }

  const mtu = parseInt(overlayMtu.value, 10)
  if (isNaN(mtu) || mtu < 1280 || mtu > 1500) {
    tunnelErrorBag.value.tunMtu = t('MTU must be between 1280 and 1500.')
  }

  // Validate secondary WAN IP for standby mode
  if (overlayRole.value === 'hub' && wanMode.value === 'dual_standby' && secondaryWanIp.value.trim()) {
    if (!validateIp4Address(secondaryWanIp.value.trim()).valid) {
      tunnelErrorBag.value.secondaryWanIp = t('Must be a valid IPv4 address.')
    }
  }

  // PSK is required when IPsec is enabled — also accept import value directly
  const hasPsk = overlayPsk.value || (pskMode.value === 'import' && pskImportValue.value.length >= 16)
  if (ipsecEnabled.value && !hasPsk) {
    tunnelErrorBag.value.psk = t('Pre-Shared Key is required. Generate or import one above.')
  }

  return Object.keys(tunnelErrorBag.value).length === 0
}

async function saveTunnelConfig() {
  tunnelError.value = { title: '', description: '' }
  if (!validateTunnelForm()) return

  tunnelSaving.value = true
  try {
    const overlayPayload: Record<string, any> = {
      role: overlayRole.value,
      hub_ip: overlayHubIp.value.trim(),
      tun_addr4: overlayTunAddr.value.trim(),
      tun_mtu: overlayMtu.value,
      fec_mode: fecEnabled.value ? overlayFecMode.value : 'off'
    }
    // Always send PSK if present — backend idempotently saves it.
    // When in import mode, use pskImportValue directly so users don't need
    // to click "Use This Key" before "Save & Next" (UX bug fix).
    const effectivePsk = pskMode.value === 'import' && pskImportValue.value.length >= 16
      ? pskImportValue.value
      : overlayPsk.value
    if (effectivePsk) {
      overlayPayload.psk = effectivePsk
    }
    // WAN mode (for both hub and spoke)
    overlayPayload.wan_mode = wanMode.value
    // Build wan_ips list for dual/mpls modes
    if (needsDualHubIp.value) {
      const ips = [overlayHubIp.value.trim()]
      if (overlayHubIp2.value.trim()) ips.push(overlayHubIp2.value.trim())
      overlayPayload.wan_ips = ips
    } else if (wanMode.value === 'dual_standby' && secondaryWanIp.value.trim()) {
      overlayPayload.wan_ips = [overlayHubIp.value.trim(), secondaryWanIp.value.trim()]
    }
    const res = await setOverlay(overlayPayload)
    if ((res as any)?.validation || (res as any)?.error) {
      tunnelError.value = { title: t('Save Error'), description: extractError(res) }
      return
    }

    // Save IPsec config with crypto settings
    if (overlayPsk.value || ipsecEnabled.value) {
      try {
        const ipsecPayload: Record<string, any> = {
          enabled: ipsecEnabled.value ? '1' : '0',
          ike_encryption: ikeEncryption.value,
          ike_dh_group: ikeDhGroup.value,
          esp_encryption: espEncryption.value,
          esp_dh_group: espDhGroup.value
        }
        // AEAD ciphers (GCM, ChaCha20-Poly1305) have built-in auth — omit hash
        if (!isIkeAead.value) ipsecPayload.ike_hash = ikeHash.value
        if (!isEspAead.value) ipsecPayload.esp_hash = espHash.value
        await setIpsecConfig(ipsecPayload as any)
      } catch { /* non-critical */ }
    }

    // Create or update explicit tunnel section (tun0) for the primary tunnel.
    // N-tunnel architecture: all tunnels are explicit 'config tunnel' UCI sections.
    try {
      const tunnelData: Record<string, any> = {
        tunnel_id: '0',
        tun_name: 'nsbond0',
        tun_addr4: overlayTunAddr.value.trim(),
        tun_mtu: overlayMtu.value,
        enabled: '1',
        metric: '10',
        cost: '0',
        xfrm_id: '42',
        fec_enabled: fecEnabled.value ? '1' : '0',
        fec_adaptive: overlayFecMode.value === 'adaptive' ? '1' : '0'
      }
      if (overlayHubIp.value.trim()) tunnelData.hub_ip = overlayHubIp.value.trim()

      // Check if tun0 already exists (edit vs add)
      const existingRes = await listTunnels()
      const existingList = (existingRes as any)?.result ?? existingRes
      const tun0 = Array.isArray(existingList)
        ? existingList.find((t: any) => t.name === 'tun0')
        : null

      if (tun0) {
        await editTunnel('tun0', tunnelData)
      } else {
        await addTunnel('tun0', tunnelData)
      }
    } catch { /* non-critical — overlay save already succeeded */ }

    // Set mesh_enabled based on selected topology
    try {
      await setMeshConfig({ mesh_enabled: topologyType.value === 'full-mesh' })
    } catch { /* non-critical */ }

    // Auto-create template steering policies for MPLS+Internet mode
    if (wanMode.value === 'mpls_internet') {
      try {
        await createMplsInternetPolicies()
      } catch { /* non-critical */ }
    }

    overlaySavedInSession.value = true
    notificationsStore.createNotification({
      title: Success, description: t('Tunnel configuration saved.'), kind: 'success'
    })
    nextStep()
    emit('complete')
  } catch (err: any) {
    tunnelError.value = { title: t('Error'), description: err?.message || t('Failed to save.') }
  } finally {
    tunnelSaving.value = false
  }
}

// =====================================================================
// STEP 2: WAN Members
// =====================================================================

interface WizardMember {
  name: string
  iface: string
  gateway: string
  port: string
  weight: string
  enabled: boolean
  dst_ip: string // per-member hub destination IP (for MPLS+Internet hybrid WAN)
  link_type: string // 'internet' | 'mpls' | 'generic'
}

const memberForm = ref<WizardMember>({
  name: '', iface: '', gateway: '', port: '5511', weight: '50', enabled: true, dst_ip: '', link_type: 'internet'
})
const wizardMembers = ref<WizardMember[]>([])
const editingMemberIdx = ref(-1)
const existingMemberNames = ref<string[]>([])
const existingPorts = ref<string[]>([])
const memberSaving = ref(false)
const memberError = ref({ title: '', description: '' })
const memberErrorBag = ref<Record<string, string>>({})

interface IfaceOption { id: string; label: string }
const availableInterfaceOptions = ref<IfaceOption[]>([])

async function loadAvailableIfaces() {
  try {
    const res = await getAvailableInterfaces()
    const data = res?.result ?? res
    if (Array.isArray(data)) {
      availableInterfaceOptions.value = data.map((iface: any) => {
        const device = iface.device || iface.name || iface
        const name = iface.name || ''
        const ipaddr = iface.ipaddr || ''
        let label = device
        if (name && name !== device) label += ` (${name})`
        if (ipaddr) label += ` — ${ipaddr}`
        return { id: name || device, label }
      })
    }
  } catch { /* ignore */ }
}

async function loadExistingMembers() {
  try {
    const res = await listMembers()
    const data = res?.result ?? res
    if (Array.isArray(data)) {
      existingMemberNames.value = data.map((m: any) => m.name)
      existingPorts.value = data.map((m: any) => String(m.port || ''))
    } else if (data && typeof data === 'object') {
      existingMemberNames.value = Object.keys(data)
      existingPorts.value = Object.values(data).map((m: any) => String(m.port || ''))
    }
    if (existingPorts.value.length > 0) {
      const maxPort = Math.max(5510, ...existingPorts.value.map(p => parseInt(p, 10) || 5510))
      memberForm.value.port = String(Math.min(maxPort + 1, 65535))
    }
  } catch { /* ignore */ }
}

function validateMemberForm(): boolean {
  memberErrorBag.value = {}
  if (!memberForm.value.name.trim()) {
    memberErrorBag.value.memberName = t('Name is required.')
  } else if (!validateUciName(memberForm.value.name.trim()).valid) {
    memberErrorBag.value.memberName = t('Letters, numbers, underscores only.')
  } else {
    const nameInList = wizardMembers.value.some((m, i) => i !== editingMemberIdx.value && m.name === memberForm.value.name.trim())
    const nameOnRouter = existingMemberNames.value.includes(memberForm.value.name.trim())
    if (nameInList) memberErrorBag.value.memberName = t('Duplicate name.')
    else if (nameOnRouter && editingMemberIdx.value < 0) memberErrorBag.value.memberName = t('Name already exists on the router.')
  }
  if (!memberForm.value.iface.trim()) memberErrorBag.value.memberIface = t('Interface is required.')
  const port = parseInt(memberForm.value.port, 10)
  if (isNaN(port) || port < 1024 || port > 65535) {
    memberErrorBag.value.memberPort = t('Port must be 1024-65535.')
  } else {
    const portInList = wizardMembers.value.some((m, i) => i !== editingMemberIdx.value && m.port === memberForm.value.port)
    const portOnRouter = existingPorts.value.includes(memberForm.value.port)
    if (portInList) memberErrorBag.value.memberPort = t('Port already used.')
    else if (portOnRouter) memberErrorBag.value.memberPort = t('Port already in use on the router.')
  }
  const weight = parseInt(memberForm.value.weight, 10)
  const minWeight = wanMode.value === 'dual_standby' ? 0 : 1
  if (isNaN(weight) || weight < minWeight || weight > 100) memberErrorBag.value.memberWeight = t(minWeight === 0 ? 'Weight must be 0-100 (0=standby).' : 'Weight must be 1-100.')
  if (memberForm.value.gateway.trim() && !validateIp4Address(memberForm.value.gateway.trim()).valid) {
    memberErrorBag.value.memberGateway = t('Must be a valid IPv4 address.')
  }
  if (memberForm.value.dst_ip?.trim() && !validateIp4Address(memberForm.value.dst_ip.trim()).valid) {
    memberErrorBag.value.memberDstIp = t('Must be a valid IPv4 address.')
  }
  return Object.keys(memberErrorBag.value).length === 0
}

function resetMemberForm() {
  const maxPort = Math.max(5510,
    ...wizardMembers.value.map(m => parseInt(m.port, 10) || 5510),
    ...existingPorts.value.map(p => parseInt(p, 10) || 5510))
  memberForm.value = { name: '', iface: '', gateway: '', port: String(Math.min(maxPort + 1, 65535)), weight: '50', enabled: true, dst_ip: '', link_type: 'internet' }
  editingMemberIdx.value = -1
  memberErrorBag.value = {}
}

function addLocalMember() {
  if (!validateMemberForm()) return
  if (editingMemberIdx.value >= 0) wizardMembers.value[editingMemberIdx.value] = { ...memberForm.value }
  else wizardMembers.value.push({ ...memberForm.value })
  resetMemberForm()
}

function editLocalMember(idx: number) {
  editingMemberIdx.value = idx
  memberForm.value = { ...wizardMembers.value[idx] } as any
  memberErrorBag.value = {}
}

function removeLocalMember(idx: number) {
  wizardMembers.value.splice(idx, 1)
  if (editingMemberIdx.value === idx) resetMemberForm()
  else if (editingMemberIdx.value > idx) editingMemberIdx.value--
}

async function saveAllMembers() {
  memberError.value = { title: '', description: '' }
  if (wizardMembers.value.length === 0) {
    memberError.value = { title: t('Required'), description: t('Add at least one WAN member.') }
    return
  }
  memberSaving.value = true
  try {
    for (const member of wizardMembers.value) {
      const memberData: Record<string, any> = {
        interface: member.iface.trim(),
        gateway: member.gateway.trim() || undefined,
        port: member.port, weight: member.weight,
        priority: '10', cost: '0', zone: 'underlay',
        enabled: member.enabled ? '1' : '0'
      }
      if (member.dst_ip?.trim()) {
        memberData.dst_ip = member.dst_ip.trim()
      }
      if (wanMode.value === 'mpls_internet' && member.link_type) {
        memberData.link_type = member.link_type
      }
      const res = await addMember(member.name, memberData as any)
      if ((res as any)?.validation || (res as any)?.error) {
        memberError.value = { title: t('Member Error'), description: `${member.name}: ${extractError(res)}` }
        return
      }
      createdMemberNames.value.push(member.name)
    }
    notificationsStore.createNotification({ title: Success, description: t('WAN members saved.'), kind: 'success' })
    wizardMembers.value = []
    emit('complete')
    await loadExistingMembers()
    nextStep()
  } catch (err: any) {
    memberError.value = { title: t('Error'), description: err?.message || t('Failed to save members.') }
  } finally {
    memberSaving.value = false
  }
}

// =====================================================================
// STEP 3: Path Monitors
// =====================================================================

const monitorForm = ref({
  name: '',
  protocol: 'ping',
  server: '8.8.8.8',
  interval: '5000',
  failtime: '3',
  recovertime: '3',
  max_latency: '',
  max_jitter: '',
  max_loss: '',
  members: [] as string[]
})
const monitorSaving = ref(false)
const monitorError = ref({ title: '', description: '' })
const monitorErrorBag = ref<Record<string, string>>({})

const protocolOptions = [
  { label: 'Ping (ICMP)', id: 'ping' },
  { label: 'HTTP', id: 'http' },
  { label: 'TCP', id: 'tcp' }
]

const memberSelectOptions = computed(() =>
  existingMemberNames.value.map(n => ({ id: n, label: n }))
)

function validateMonitorForm(): boolean {
  monitorErrorBag.value = {}
  if (!monitorForm.value.name.trim()) {
    monitorErrorBag.value.monName = t('Name is required.')
  } else if (!validateUciName(monitorForm.value.name.trim()).valid) {
    monitorErrorBag.value.monName = t('Letters, numbers, underscores only.')
  } else if (existingMonitorsDetail.value.some(m => m.name === monitorForm.value.name.trim())) {
    monitorErrorBag.value.monName = t('Monitor name already exists on the router.')
  }
  if (!monitorForm.value.server.trim()) {
    monitorErrorBag.value.monServer = t('Server address is required.')
  }
  const interval = parseInt(monitorForm.value.interval, 10)
  if (isNaN(interval) || interval < 1000 || interval > 60000) {
    monitorErrorBag.value.monInterval = t('Interval must be 1000-60000 ms.')
  }
  if (monitorForm.value.members.length === 0 && existingMemberNames.value.length > 0) {
    monitorErrorBag.value.monMembers = t('Select at least one WAN member.')
  }
  return Object.keys(monitorErrorBag.value).length === 0
}

async function savePathMonitor() {
  monitorError.value = { title: '', description: '' }
  if (!validateMonitorForm()) return

  monitorSaving.value = true
  try {
    const payload: Record<string, any> = {
      protocol: monitorForm.value.protocol,
      server: monitorForm.value.server.trim(),
      interval: monitorForm.value.interval,
      failtime: monitorForm.value.failtime,
      recovertime: monitorForm.value.recovertime,
      enabled: '1'
    }
    if (monitorForm.value.members.length > 0) payload.members = monitorForm.value.members
    if (monitorForm.value.max_latency) payload.latency_max = monitorForm.value.max_latency
    if (monitorForm.value.max_jitter) payload.jitter_max = monitorForm.value.max_jitter
    if (monitorForm.value.max_loss) payload.loss_max = monitorForm.value.max_loss

    const monName = monitorForm.value.name.trim()
    const res = await addPathMonitor(monName, payload as any)
    if ((res as any)?.validation || (res as any)?.error) {
      monitorError.value = { title: t('Save Error'), description: extractError(res) }
      return
    }
    createdMonitorNames.value.push(monName)
    notificationsStore.createNotification({ title: Success, description: t('Path monitor saved.'), kind: 'success' })
    monitorForm.value = { name: '', protocol: 'ping', server: '8.8.8.8', interval: '5000', failtime: '3', recovertime: '3', max_latency: '', max_jitter: '', max_loss: '', members: [] }
    await loadInternalCounts()
    emit('complete')
    nextStep()
  } catch (err: any) {
    monitorError.value = { title: t('Error'), description: err?.message || t('Failed to save monitor.') }
  } finally {
    monitorSaving.value = false
  }
}

// =====================================================================
// STEP 4: SLA Thresholds (Quality Tiers)
// =====================================================================

const tierForm = ref({
  path_monitor: '',
  tier_id: '1',
  max_latency: '100',
  max_jitter: '30',
  max_loss: '1',
  min_mos: ''
})
const tierSaving = ref(false)
const tierError = ref({ title: '', description: '' })
const tierErrorBag = ref<Record<string, string>>({})
const monitorOptions = ref<{ id: string; label: string }[]>([])

function validateTierForm(): boolean {
  tierErrorBag.value = {}
  if (!tierForm.value.path_monitor) tierErrorBag.value.tierMonitor = t('Select a path monitor.')
  const id = parseInt(tierForm.value.tier_id, 10)
  if (isNaN(id) || id < 1 || id > 9) {
    tierErrorBag.value.tierId = t('Tier ID must be 1-9.')
  } else if (!editingExistingTier.value) {
    const tierExists = existingTiersDetail.value.some(
      et => et.path_monitor === tierForm.value.path_monitor && et.tier_id === tierForm.value.tier_id
    )
    if (tierExists) tierErrorBag.value.tierId = t('This monitor + tier ID combination already exists.')
  }
  const lat = parseInt(tierForm.value.max_latency, 10)
  if (isNaN(lat) || lat < 1) tierErrorBag.value.tierLatency = t('Max latency must be a positive number (ms).')
  const jit = parseInt(tierForm.value.max_jitter, 10)
  if (isNaN(jit) || jit < 1) tierErrorBag.value.tierJitter = t('Max jitter must be a positive number (ms).')
  const loss = parseFloat(tierForm.value.max_loss)
  if (isNaN(loss) || loss < 0 || loss > 100) tierErrorBag.value.tierLoss = t('Max loss must be 0-100%.')
  return Object.keys(tierErrorBag.value).length === 0
}

async function saveQualityTier() {
  tierError.value = { title: '', description: '' }
  if (!validateTierForm()) return

  tierSaving.value = true
  try {
    const tierName = `${tierForm.value.path_monitor}_tier${tierForm.value.tier_id}`
    const payload: Record<string, any> = {
      path_monitor: tierForm.value.path_monitor,
      tier_id: tierForm.value.tier_id,
      latency_max: tierForm.value.max_latency,
      jitter_max: tierForm.value.max_jitter,
      loss_max: tierForm.value.max_loss
    }
    if (tierForm.value.min_mos) payload.mos_min = tierForm.value.min_mos

    const res = await addQualityTier(tierName, payload as any)
    if ((res as any)?.validation || (res as any)?.error) {
      tierError.value = { title: t('Save Error'), description: extractError(res) }
      return
    }
    createdTierNames.value.push(tierName)
    notificationsStore.createNotification({ title: Success, description: t('Quality tier saved.'), kind: 'success' })
    tierForm.value = { path_monitor: '', tier_id: String(parseInt(tierForm.value.tier_id, 10) + 1), max_latency: '100', max_jitter: '30', max_loss: '1', min_mos: '' }
    await loadInternalCounts()
    emit('complete')
  } catch (err: any) {
    tierError.value = { title: t('Error'), description: err?.message || t('Failed to save tier.') }
  } finally {
    tierSaving.value = false
  }
}

// =====================================================================
// Finish & Auto-Enable Overlay
// =====================================================================

async function finishWizard() {
  wizardCollapsed.value = true
  try {
    // Activate the overlay (enable-overlay starts the init script)
    await enableOverlay()
    // Reload members (backend may have auto-populated hub members for matching ports)
    await loadExistingMembersDetail()
    await loadExistingMembers()
    notificationsStore.createNotification({
      title: Success, description: t('Overlay enabled. IPsec encryption is now active.'), kind: 'success'
    })
  } catch { /* non-critical — overlay can be enabled manually */ }
  emit('complete')
}

// =====================================================================
// Helpers
// =====================================================================

function extractError(res: any): string {
  if (res?.validation) {
    const errs = res.validation.errors || []
    return errs.map((e: any) => `${e.parameter}: ${e.message}`).join(', ') || t('Validation failed.')
  }
  if (res?.error) return typeof res.error === 'string' ? res.error : res.error?.message || JSON.stringify(res.error)
  return t('Unknown error.')
}

function navTo(path: string) {
  router.push(path)
}

// ---- Initial load ----

onMounted(async () => {
  // Await config loading first — role, PSK, and crypto must be known
  // before auto-populate and auto-fill can use the correct values.
  await Promise.all([
    loadOverlayConfig(),
    loadPsk(),
    loadIpsecCrypto(),
    loadAvailableIfaces(),
    loadExistingMembers(),
    loadExistingMembersDetail(),
    loadInternalCounts()
  ])
  // Auto-populate WAN members from detected interfaces when no members exist yet
  autoPopulateMembers()
  // Auto-fill Hub IP from detected WAN interfaces for hub role
  autoFillHubIp()
})

function autoPopulateMembers() {
  if (existingMemberNames.value.length > 0 || wizardMembers.value.length > 0) return
  if (availableInterfaceOptions.value.length === 0) return

  const ifaces = availableInterfaceOptions.value
  const extractGateway = (opt: IfaceOption) => {
    const match = opt.label.match(/(\d+\.\d+\.\d+)\.\d+/)
    return match ? match[1] + '.1' : ''
  }

  if (overlayRole.value === 'hub') {
    // Hub: create members on the SAME WAN interface with different ports
    // Hub needs matching ports for each spoke WAN link to enable bonding
    const primaryIface = ifaces[0]!
    const gateway = extractGateway(primaryIface)
    const memberCount = (wanMode.value === 'single') ? 1 : 2
    for (let i = 0; i < memberCount; i++) {
      wizardMembers.value.push({
        name: i === 0 ? 'wan' : `wan${i + 1}`,
        iface: primaryIface.id,
        gateway,
        port: String(5511 + i),
        weight: (wanMode.value === 'dual_standby' && i > 0) ? '0' : '50',
        enabled: true,
        dst_ip: '',
        link_type: 'internet'
      })
    }
  } else {
    // Spoke: one member per physical WAN interface
    let port = 5511
    for (const iface of ifaces) {
      wizardMembers.value.push({
        name: iface.id,
        iface: iface.id,
        gateway: extractGateway(iface),
        port: String(port),
        weight: '50',
        enabled: true,
        dst_ip: '',
        link_type: 'internet'
      })
      port++
    }
  }
}

function autoFillHubIp() {
  if (overlayRole.value !== 'hub' || overlayHubIp.value) return
  const ifaces = availableInterfaceOptions.value
  if (ifaces.length === 0) return
  const extractIp = (opt: IfaceOption) => {
    const match = opt.label.match(/(\d+\.\d+\.\d+\.\d+)/)
    return match ? match[1] : ''
  }
  if (ifaces[0]) {
    const ip1 = extractIp(ifaces[0])
    if (ip1) overlayHubIp.value = ip1
  }
  if (ifaces.length > 1 && ifaces[1]) {
    const ip2 = extractIp(ifaces[1])
    if (ip2 && !overlayHubIp2.value) overlayHubIp2.value = ip2
  }
}

// Auto-adjust members when WAN mode or role changes
watch([wanMode, overlayRole], ([mode]) => {
  // Re-populate members if no existing members on router and the current
  // wizard list was auto-generated (not user-modified)
  if (existingMemberNames.value.length === 0) {
    const allAutoGenerated = wizardMembers.value.every(m =>
      m.name.match(/^wan\d?$/) && !m.dst_ip
    )
    if (allAutoGenerated) {
      wizardMembers.value = []
      autoPopulateMembers()
    }
  }
  // Adjust weights for dual_standby
  if (wizardMembers.value.length < 2) return
  if (mode === 'dual_standby') {
    for (let i = 1; i < wizardMembers.value.length; i++) {
      wizardMembers.value[i]!.weight = '0'
    }
  } else {
    for (const m of wizardMembers.value) {
      if (m.weight === '0') m.weight = '50'
    }
  }
})

// Auto-fill Hub IP from detected WAN interfaces when role=hub and Hub IP is empty
watch([overlayRole, wanMode], () => {
  if (overlayRole.value !== 'hub') return
  // Only auto-fill if Hub IP fields are empty (don't overwrite user input)
  if (overlayHubIp.value) return
  const ifaces = availableInterfaceOptions.value
  if (ifaces.length === 0) return
  // Extract IP from label (format: "eth1 (wan) — 10.20.30.2")
  const extractIp = (opt: IfaceOption) => {
    const match = opt.label.match(/(\d+\.\d+\.\d+\.\d+)/)
    return match ? match[1] : ''
  }
  if (ifaces[0]) {
    const ip1 = extractIp(ifaces[0])
    if (ip1) overlayHubIp.value = ip1
  }
  if (ifaces.length > 1 && ifaces[1]) {
    const ip2 = extractIp(ifaces[1])
    if (ip2) overlayHubIp2.value = ip2
  }
}, { immediate: false })
</script>

<template>
  <div
    class="rounded-lg border bg-white dark:bg-gray-900"
    :class="allRequiredDone ? 'border-green-200 dark:border-green-800' : 'border-amber-200 dark:border-amber-800'"
  >
    <!-- Compact clickable header (collapse toggle) -->
    <button
      type="button"
      class="flex w-full items-center justify-between px-4 py-2.5 text-left"
      @click="wizardCollapsed = !wizardCollapsed"
    >
      <div class="flex items-center gap-2.5">
        <div
          class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white"
          :class="allRequiredDone ? 'bg-green-500' : 'bg-amber-500'"
        >
          <FontAwesomeIcon v-if="allRequiredDone" :icon="['fas', 'check']" class="h-3 w-3" />
          <span v-else>{{ requiredComplete }}</span>
        </div>
        <span class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Setup Wizard') }}</span>
        <span class="text-xs text-gray-500 dark:text-gray-400">
          {{ completedCount }}/{{ wizardSteps.length }}
          <template v-if="allRequiredDone">
            — <span class="text-green-600 dark:text-green-400">{{ t('Ready') }}</span>
          </template>
          <template v-else>
            — <span class="text-amber-600 dark:text-amber-400">{{ requiredTotal - requiredComplete }} {{ t('required') }}</span>
          </template>
        </span>
      </div>
      <FontAwesomeIcon
        :icon="['fas', 'chevron-down']"
        class="h-3.5 w-3.5 text-gray-400 transition-transform"
        :class="{ '-rotate-180': !wizardCollapsed }"
      />
    </button>

    <!-- Collapsible body -->
    <div v-if="!wizardCollapsed" class="border-t border-gray-200 dark:border-gray-700">

      <!-- ======== PROGRESS BAR ======== -->
      <div class="px-5 pt-4 pb-2">
        <div class="flex items-center gap-1">
          <template v-for="(step, idx) in wizardSteps" :key="step.key">
            <!-- Step indicator -->
            <button
              type="button"
              class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors"
              :class="{
                'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300': idx === currentStep,
                'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300': idx !== currentStep && step.status === 'complete',
                'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700': idx !== currentStep && step.status !== 'complete' && canGoToStep(idx),
                'bg-gray-50 text-gray-300 cursor-not-allowed dark:bg-gray-900 dark:text-gray-600': idx !== currentStep && step.status !== 'complete' && !canGoToStep(idx)
              }"
              :disabled="!canGoToStep(idx)"
              @click="goToStep(idx)"
            >
              <span
                class="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
                :class="{
                  'bg-primary-500 text-white': idx === currentStep,
                  'bg-green-500 text-white': idx !== currentStep && step.status === 'complete',
                  'bg-gray-300 text-gray-600 dark:bg-gray-600 dark:text-gray-300': idx !== currentStep && step.status !== 'complete'
                }"
              >
                <FontAwesomeIcon v-if="step.status === 'complete' && idx !== currentStep" :icon="['fas', 'check']" class="h-2.5 w-2.5" />
                <template v-else>{{ idx + 1 }}</template>
              </span>
              <span class="hidden sm:inline">{{ step.title }}</span>
            </button>
            <!-- Connector line -->
            <div
              v-if="idx < wizardSteps.length - 1"
              class="h-px flex-1"
              :class="step.status === 'complete' ? 'bg-green-300 dark:bg-green-700' : 'bg-gray-200 dark:bg-gray-700'"
            />
          </template>
        </div>
      </div>

      <!-- ======== STEP CONTENT ======== -->
      <div class="px-5 py-4">

        <!-- Step header -->
        <div class="mb-4 flex items-center gap-3">
          <div
            class="flex h-8 w-8 items-center justify-center rounded-lg"
            :class="{
              'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400': wizardSteps[currentStep]?.status === 'complete',
              'bg-primary-100 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400': wizardSteps[currentStep]?.status !== 'complete'
            }"
          >
            <FontAwesomeIcon :icon="['fas', wizardSteps[currentStep]?.icon || 'circle']" class="h-4 w-4" />
          </div>
          <div>
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {{ wizardSteps[currentStep]?.title }}
            </h4>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ t('Step') }} {{ currentStep + 1 }} {{ t('of') }} {{ wizardSteps.length }}
              <template v-if="!wizardSteps[currentStep]?.required">
                · <span class="text-gray-400">{{ t('Optional') }}</span>
              </template>
            </p>
          </div>
        </div>

        <!-- ==================== STEP 1: TUNNEL CONFIG ==================== -->
        <div v-if="currentStep === 0">
          <NeInlineNotification v-if="tunnelError.title" kind="error" :title="tunnelError.title" :description="tunnelError.description" class="mb-4" />

          <div class="space-y-4">
            <!-- SD-WAN Mode Selector -->
            <NeCombobox v-model="sdwanMode" :label="t('SD-WAN Mode')" :options="sdwanModeOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
            <p class="text-xs text-gray-500 dark:text-gray-400">
              <template v-if="sdwanMode === 'underlay-only'">{{ t('Internet SD-WAN only. SLA-based load balancing across WAN links. No VPN tunnel.') }}</template>
              <template v-else-if="sdwanMode === 'full'">{{ t('Internet + VPN. SLA-based internet routing plus encrypted overlay tunnel to hub.') }}</template>
              <template v-else>{{ t('All traffic routed via VPN hub. Full overlay encryption.') }}</template>
            </p>

            <!-- Topology Selector (only for overlay modes) -->
            <NeCombobox v-if="sdwanMode !== 'underlay-only'" v-model="topologyType" :label="t('Topology')" :options="topologyOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
            <p class="text-xs text-gray-500 dark:text-gray-400">
              <template v-if="topologyType === 'site-to-site'">{{ t('Two devices connected directly over the internet.') }}</template>
              <template v-else-if="topologyType === 'hub-spoke'">{{ t('One central hub with multiple remote spokes. All traffic flows through the hub.') }}</template>
              <template v-else>{{ t('All devices can establish direct shortcuts. Traffic detected between spokes creates automatic tunnels.') }}</template>
            </p>

            <NeCombobox v-model="overlayRole" :label="t('Device Role')" :options="roleOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ overlayRole === 'hub' ? t('Hub: Central device that accepts spoke connections.') : t('Spoke: Remote device that connects to the hub.') }}
            </p>

            <!-- Hub WAN Mode selector — defines how the hub uses its WAN interfaces -->
            <NeCombobox v-model="wanMode" :label="t('Hub WAN Mode')" :options="wanModeOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
            <p class="text-xs text-gray-500 dark:text-gray-400">
              <template v-if="wanMode === 'single'">{{ t('Standard mode. Single WAN link.') }}</template>
              <template v-else-if="wanMode === 'dual_active'">{{ t('Both WAN links carry traffic simultaneously with load balancing.') }}</template>
              <template v-else-if="wanMode === 'dual_standby'">{{ t('Primary WAN carries all traffic. Secondary WAN is on standby (weight=0). Auto-failover in ~10-15 seconds when primary goes down.') }}</template>
              <template v-else>{{ t('Both WAN links active with different destination IPs. Each member uses Hub Destination IP to target the correct WAN (e.g. MPLS vs Internet).') }}</template>
            </p>
            <!-- Hub IP Address(es) -->
            <NeTextInput v-model="overlayHubIp" :label="needsDualHubIp ? t('Hub IP Address (WAN 1 / Primary)') : t('Hub IP Address')" placeholder="e.g. 103.126.199.131" :helperText="overlayRole === 'hub' ? t('This device\'s public IP for spoke connections. Auto-detected from WAN interface.') : t('The hub\'s public IP address.')" :invalid-message="tunnelErrorBag.hubIp" />
            <NeTextInput v-if="needsDualHubIp" v-model="overlayHubIp2" :label="t('Hub IP Address (WAN 2 / Secondary)')" placeholder="e.g. 103.126.199.132" :helperText="overlayRole === 'hub' ? t('Second WAN public IP. Auto-detected if available.') : t('The hub\'s secondary public IP address.')" :invalid-message="tunnelErrorBag.hubIp2" />
            <NeTextInput v-if="wanMode === 'dual_standby' && overlayRole === 'hub'" v-model="secondaryWanIp" :label="t('Secondary WAN IP (Standby)')" placeholder="e.g. 103.126.199.131" :helperText="t('The standby WAN IP. Spokes will fail over to this IP when the primary goes down.')" :invalid-message="tunnelErrorBag.secondaryWanIp" />

            <NeTextInput v-model="overlayTunAddr" :label="t('Overlay Address (CIDR)')" :placeholder="overlayRole === 'hub' ? '10.254.0.1/24' : '10.254.0.2/24'" :helperText="t('Private overlay IP. Hub and spoke must be in the same subnet.')" :invalid-message="tunnelErrorBag.tunAddr" />
            <NeTextInput v-model="overlayMtu" :label="t('Tunnel MTU')" type="number" placeholder="1400" :helperText="t('1280-1500. Default 1400.')" :invalid-message="tunnelErrorBag.tunMtu" />
            <div>
              <NeToggle
                v-model="fecEnabled"
                :label="fecEnabled ? t('Enabled') : t('Disabled')"
                :topLabel="t('Forward Error Correction (FEC)')"
                @update:modelValue="(val: boolean) => { if (!val) overlayFecMode = 'off'; else if (overlayFecMode === 'off') overlayFecMode = 'adaptive' }"
              />
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {{ t('Adds redundancy packets to recover from WAN packet loss without retransmission.') }}
              </p>
              <NeCombobox v-if="fecEnabled" v-model="overlayFecMode" :label="t('FEC Mode')" :options="fecModeOptions.filter(o => o.id !== 'off')" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" class="mt-3" />
            </div>

            <!-- IPsec Security Configuration -->
            <div class="rounded-md border border-gray-200 p-3 dark:border-gray-700">
              <div class="mb-2 flex items-center gap-2">
                <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('IPsec Encryption') }}</span>
              </div>
              <NeToggle
                v-model="ipsecEnabled"
                :label="ipsecEnabled ? t('Enabled (Mandatory)') : t('Disabled')"
                :topLabel="t('IPsec Tunnel Encryption')"
              />
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {{ t('IPsec encrypts all overlay tunnel traffic. It is mandatory for secure SD-WAN operation.') }}
              </p>
              <div v-if="ipsecEnabled" class="mt-3 space-y-3 border-t border-gray-200 pt-3 dark:border-gray-700">
                <h6 class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('IKE (Key Exchange) Settings') }}</h6>
                <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <NeCombobox v-model="ikeEncryption" :label="t('Encryption')" :options="ikeEncryptionOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
                  <NeCombobox v-if="!isIkeAead" v-model="ikeHash" :label="t('Hash Algorithm')" :options="hashOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
                  <div v-else>
                    <label class="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-200">{{ t('Hash Algorithm') }}</label>
                    <div class="w-full rounded-md border-0 bg-gray-100 py-1.5 px-3 text-gray-400 ring-1 ring-inset ring-gray-200 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:text-gray-500 dark:ring-gray-700 cursor-not-allowed">{{ t('Built-in (AEAD)') }}</div>
                    <p class="mt-1 text-xs text-gray-400">{{ t('AEAD cipher — hash is built-in') }}</p>
                  </div>
                  <NeCombobox v-model="ikeDhGroup" :label="t('DH Group')" :options="dhGroupOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
                </div>
                <h6 class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('ESP (Data Encryption) Settings') }}</h6>
                <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <NeCombobox v-model="espEncryption" :label="t('Encryption')" :options="espEncryptionOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
                  <NeCombobox v-if="!isEspAead" v-model="espHash" :label="t('Hash Algorithm')" :options="hashOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
                  <div v-else>
                    <label class="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-200">{{ t('Hash Algorithm') }}</label>
                    <div class="w-full rounded-md border-0 bg-gray-100 py-1.5 px-3 text-gray-400 ring-1 ring-inset ring-gray-200 sm:text-sm sm:leading-6 dark:bg-gray-800 dark:text-gray-500 dark:ring-gray-700 cursor-not-allowed">{{ t('Built-in (AEAD)') }}</div>
                    <p class="mt-1 text-xs text-gray-400">{{ t('AEAD cipher — hash is built-in') }}</p>
                  </div>
                  <NeCombobox v-model="espDhGroup" :label="t('DH Group')" :options="dhGroupOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
                </div>
              </div>
            </div>

            <!-- PSK Configuration -->
            <div class="rounded-md border border-gray-200 p-3 dark:border-gray-700">
              <div class="mb-2 flex items-center gap-2">
                <FontAwesomeIcon :icon="['fas', 'lock']" class="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
                <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('IPsec Pre-Shared Key') }}</span>
                <NeBadge v-if="overlayPsk && pskMode === 'existing'" size="xs" kind="success" :text="t('Configured')" />
                <NeBadge v-else-if="overlayPsk && pskMode === 'generate'" size="xs" kind="info" :text="t('Generated')" />
              </div>

              <div v-if="overlayPsk && pskMode === 'existing'" class="space-y-2">
                <NeCopyField :value="overlayPsk" :label="''" :copyValueLabel="t('Copy')" />
                <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('Existing PSK loaded. You can regenerate or import a new one.') }}</p>
                <div class="flex gap-2">
                  <NeButton kind="tertiary" size="sm" @click="generatePsk">{{ t('Regenerate') }}</NeButton>
                  <NeButton kind="tertiary" size="sm" @click="pskMode = 'import'; pskImportValue = ''">{{ t('Import') }}</NeButton>
                </div>
              </div>

              <div v-else-if="overlayPsk && pskMode === 'generate'" class="space-y-2">
                <NeCopyField :value="overlayPsk" :label="''" :copyValueLabel="t('Copy')" />
                <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('Share this key with the remote device. It will be saved when you click Save.') }}</p>
                <NeButton kind="tertiary" size="sm" @click="pskMode = 'import'; pskImportValue = ''">{{ t('Import instead') }}</NeButton>
              </div>

              <div v-else-if="pskMode === 'import'" class="space-y-2">
                <NeTextInput v-model="pskImportValue" :label="t('Paste Pre-Shared Key')" placeholder="Minimum 16 characters" :invalid-message="pskImportValue.length > 0 && pskImportValue.length < 16 ? t('Must be at least 16 characters.') : ''" />
                <div class="flex gap-2">
                  <NeButton kind="secondary" size="sm" :disabled="pskImportValue.length < 16" @click="overlayPsk = pskImportValue; pskMode = 'existing'">{{ t('Use This Key') }}</NeButton>
                  <NeButton kind="tertiary" size="sm" @click="generatePsk">{{ t('Generate instead') }}</NeButton>
                </div>
              </div>

              <div v-else class="space-y-2">
                <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('IPsec encryption requires a Pre-Shared Key. Generate one or import from another device.') }}</p>
                <div class="flex gap-2">
                  <NeButton kind="secondary" size="sm" @click="generatePsk">
                    <template #prefix><FontAwesomeIcon :icon="['fas', 'wand-magic-sparkles']" class="h-3 w-3" /></template>
                    {{ t('Generate PSK') }}
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="pskMode = 'import'; pskImportValue = ''">{{ t('Import') }}</NeButton>
                </div>
              </div>
              <!-- PSK validation error -->
              <p v-if="tunnelErrorBag.psk" class="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{{ tunnelErrorBag.psk }}</p>
            </div>
          </div>
        </div>

        <!-- ==================== STEP 2: WAN MEMBERS ==================== -->
        <div v-if="currentStep === 1">
          <NeInlineNotification v-if="memberError.title" kind="error" :title="memberError.title" :description="memberError.description" class="mb-4" />

          <!-- Existing members on router (mini-table) -->
          <div v-if="existingMembersDetail.length > 0" class="mb-4">
            <div class="mb-2 flex items-center justify-between">
              <h5 class="text-sm font-medium text-gray-700 dark:text-gray-300">
                <FontAwesomeIcon :icon="['fas', 'server']" class="mr-1.5 h-3.5 w-3.5 text-gray-400" />
                {{ t('Configured Members') }}
                <NeBadge size="xs" kind="secondary" :text="String(existingMembersDetail.length)" class="ml-1.5" />
              </h5>
              <NeButton kind="tertiary" size="sm" @click="emit('switch-tab', 'members')">
                <template #suffix><FontAwesomeIcon :icon="['fas', 'arrow-right']" class="h-3 w-3" /></template>
                {{ t('Full Table') }}
              </NeButton>
            </div>
            <div class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
              <table class="min-w-full divide-y divide-gray-200 text-sm dark:divide-gray-700">
                <thead class="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Name') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Interface') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Port') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Weight') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Status') }}</th>
                    <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('Actions') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
                  <tr v-for="em in existingMembersDetail" :key="'ex-' + em.name" :class="{ 'opacity-50': em.enabled !== '1' }">
                    <td class="px-3 py-2 font-medium text-gray-900 dark:text-gray-100">
                      {{ em.name }}
                      <NeBadge v-if="em.link_type === 'mpls'" size="xs" kind="success" text="MPLS" class="ml-1" />
                      <NeBadge v-else-if="em.link_type === 'internet' && wanMode === 'mpls_internet'" size="xs" kind="primary" text="Internet" class="ml-1" />
                    </td>
                    <td class="px-3 py-2"><code class="text-xs">{{ em.interface }}</code></td>
                    <td class="px-3 py-2">{{ em.port }}</td>
                    <td class="px-3 py-2">
                      <NeBadge v-if="em.weight === '0'" size="xs" kind="warning" :text="t('Standby')" />
                      <template v-else>{{ em.weight }}%</template>
                    </td>
                    <td class="px-3 py-2">
                      <NeBadge size="xs" :kind="em.enabled === '1' ? 'success' : 'secondary'" :text="em.enabled === '1' ? t('Enabled') : t('Disabled')" />
                    </td>
                    <td class="px-3 py-2 text-right">
                      <div class="flex justify-end gap-1">
                        <NeButton kind="tertiary" size="sm" :title="t('common.edit')" @click="startEditExistingMember(em)">
                          <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                        </NeButton>
                        <NeButton kind="tertiary" size="sm" :title="t('common.delete')" @click="doDeleteExistingMember(em.name)">
                          <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                        </NeButton>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Pending new members table (batch) -->
          <div v-if="wizardMembers.length > 0" class="mb-4 overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
            <div class="bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">{{ t('New Members (unsaved)') }}</div>
            <table class="min-w-full divide-y divide-gray-200 text-sm dark:divide-gray-700">
              <thead class="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Name') }}</th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Interface') }}</th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Port') }}</th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Weight') }}</th>
                  <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('Actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
                <tr v-for="(member, idx) in wizardMembers" :key="member.name">
                  <td class="px-3 py-2 font-medium text-gray-900 dark:text-gray-100">
                    {{ member.name }}
                    <NeBadge v-if="member.link_type === 'mpls'" size="xs" kind="success" text="MPLS" class="ml-1" />
                    <NeBadge v-else-if="member.link_type === 'internet' && wanMode === 'mpls_internet'" size="xs" kind="primary" text="Internet" class="ml-1" />
                  </td>
                  <td class="px-3 py-2"><code class="text-xs">{{ member.iface }}</code></td>
                  <td class="px-3 py-2">{{ member.port }}</td>
                  <td class="px-3 py-2">
                    <NeBadge v-if="member.weight === '0'" size="xs" kind="warning" :text="t('Standby')" />
                    <template v-else>{{ member.weight }}%</template>
                  </td>
                  <td class="px-3 py-2 text-right">
                    <div class="flex justify-end gap-1">
                      <NeButton kind="tertiary" size="sm" @click="editLocalMember(idx)"><FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" /></NeButton>
                      <NeButton kind="tertiary" size="sm" @click="removeLocalMember(idx)"><FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" /></NeButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Mode-specific guidance -->
          <NeInlineNotification v-if="wanMode === 'dual_active'" kind="info" :title="t('Dual WAN — Active / Active')" :description="t('Both WAN links carry tunnel traffic with load balancing. Traffic is distributed based on member weights.')" class="mb-4" />
          <NeInlineNotification v-if="wanMode === 'dual_standby'" kind="info" :title="t('Dual WAN — Active / Standby')" :description="t('Primary WAN members carry traffic (weight 1-100). Standby members have weight=0 and only activate during failover. Auto-failover in ~10-15 seconds.')" class="mb-4" />
          <NeInlineNotification v-if="wanMode === 'mpls_internet'" kind="info" :title="t('MPLS + Internet — Active / Active')" :description="t('Select Link Type (MPLS or Internet) for each member. Set Hub Destination IP to target the correct hub WAN. Private traffic routes via MPLS tunnel; internet traffic breaks out locally via Internet WAN. Template steering policies are auto-created when you save.')" class="mb-4" />

          <!-- Add/Edit member form -->
          <div v-if="editingExistingMember || showAddMemberForm || existingMembersDetail.length === 0" class="rounded-md border border-dashed border-gray-300 p-4 dark:border-gray-600">
            <h5 class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ editingExistingMember ? t('Edit Member') + ': ' + editingExistingMember : editingMemberIdx >= 0 ? t('Edit Member') : t('Add WAN Member') }}
            </h5>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <NeTextInput v-model="memberForm.name" :label="t('Name')" placeholder="e.g. wan1" :helperText="t('Unique identifier')" :invalid-message="memberErrorBag.memberName" :disabled="editingMemberIdx >= 0 || !!editingExistingMember" />
              <NeCombobox v-if="availableInterfaceOptions.length > 0" v-model="memberForm.iface" :label="t('Interface')" :options="availableInterfaceOptions" :placeholder="t('Select interface')" :invalid-message="memberErrorBag.memberIface" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
              <NeTextInput v-else v-model="memberForm.iface" :label="t('Interface')" placeholder="e.g. eth0" :invalid-message="memberErrorBag.memberIface" />
              <NeTextInput v-model="memberForm.gateway" :label="t('Gateway')" placeholder="e.g. 192.168.1.1" :helperText="t('Override gateway (optional)')" :invalid-message="memberErrorBag.memberGateway" optional :optionalLabel="t('common.optional')" />
              <NeTextInput v-model="memberForm.dst_ip" :label="t('Hub Destination IP')" placeholder="e.g. 172.16.0.1" :helperText="t('Override hub IP for this link (MPLS+Internet)')" :invalid-message="memberErrorBag.memberDstIp" optional :optionalLabel="t('common.optional')" />
              <NeCombobox v-if="wanMode === 'mpls_internet'" v-model="memberForm.link_type" :label="t('Link Type')" :options="linkTypeOptions" :helperText="t('Classify as Internet or MPLS for traffic steering')" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
              <div class="grid grid-cols-2 gap-3">
                <NeTextInput v-model="memberForm.port" :label="t('Port')" type="number" placeholder="5511" :invalid-message="memberErrorBag.memberPort" disabled :helperText="t('Auto-assigned')" />
                <NeTextInput v-model="memberForm.weight" :label="t('Weight')" type="number" :placeholder="wanMode === 'dual_standby' ? '0 or 50' : '50'" :helperText="wanMode === 'dual_standby' ? t('0=standby, 1-100=active') : t('1-100')" :invalid-message="memberErrorBag.memberWeight" />
              </div>
            </div>
            <div class="mt-3 flex justify-end gap-3">
              <template v-if="editingExistingMember">
                <NeButton kind="tertiary" size="sm" @click="cancelEditExistingMember">{{ t('common.cancel') }}</NeButton>
                <NeButton kind="primary" size="sm" :loading="memberSaving" @click="saveExistingMember">
                  <template #prefix><FontAwesomeIcon :icon="['fas', 'check']" class="h-3.5 w-3.5" /></template>
                  {{ t('Save Changes') }}
                </NeButton>
              </template>
              <template v-else>
                <NeButton v-if="editingMemberIdx >= 0" kind="tertiary" size="sm" @click="resetMemberForm">{{ t('common.cancel') }}</NeButton>
                <NeButton kind="secondary" size="sm" @click="addLocalMember">
                  <template #prefix><FontAwesomeIcon :icon="['fas', editingMemberIdx >= 0 ? 'check' : 'plus']" class="h-3.5 w-3.5" /></template>
                  {{ editingMemberIdx >= 0 ? t('Update') : t('Add Member') }}
                </NeButton>
              </template>
            </div>
          </div>
          <NeButton v-else kind="tertiary" size="sm" class="mt-2" @click="showAddMemberForm = true">
            <template #prefix><FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" /></template>
            {{ t('Add New Member') }}
          </NeButton>
        </div>

        <!-- ==================== STEP 3: PATH MONITORS ==================== -->
        <div v-if="currentStep === 2">
          <NeInlineNotification v-if="monitorError.title" kind="error" :title="monitorError.title" :description="monitorError.description" class="mb-4" />

          <!-- Existing monitors mini-table -->
          <div v-if="existingMonitorsDetail.length > 0" class="mb-4">
            <div class="mb-2 flex items-center justify-between">
              <h5 class="text-sm font-medium text-gray-700 dark:text-gray-300">
                <FontAwesomeIcon :icon="['fas', 'heart-pulse']" class="mr-1.5 h-3.5 w-3.5 text-gray-400" />
                {{ t('Configured Monitors') }}
                <NeBadge size="xs" kind="secondary" :text="String(existingMonitorsDetail.length)" class="ml-1.5" />
              </h5>
              <NeButton kind="tertiary" size="sm" @click="navTo('/standalone/policy-engine/performance-sla')">
                <template #suffix><FontAwesomeIcon :icon="['fas', 'arrow-right']" class="h-3 w-3" /></template>
                {{ t('Full Page') }}
              </NeButton>
            </div>
            <div class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
              <table class="min-w-full divide-y divide-gray-200 text-sm dark:divide-gray-700">
                <thead class="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Name') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Protocol') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Server') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Interval') }}</th>
                    <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('Actions') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
                  <tr v-for="mon in existingMonitorsDetail" :key="'ex-mon-' + mon.name">
                    <td class="px-3 py-2 font-medium text-gray-900 dark:text-gray-100">{{ mon.name }}</td>
                    <td class="px-3 py-2 uppercase">{{ mon.protocol }}</td>
                    <td class="px-3 py-2"><code class="text-xs">{{ mon.server }}</code></td>
                    <td class="px-3 py-2">{{ mon.interval }}ms</td>
                    <td class="px-3 py-2 text-right">
                      <div class="flex justify-end gap-1">
                        <NeButton kind="tertiary" size="sm" :title="t('common.edit')" @click="startEditExistingMonitor(mon)">
                          <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                        </NeButton>
                        <NeButton kind="tertiary" size="sm" :title="t('common.delete')" @click="doDeleteExistingMonitor(mon.name)">
                          <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                        </NeButton>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Add/Edit monitor form -->
          <div v-if="editingExistingMonitor || showAddMonitorForm || existingMonitorsDetail.length === 0" class="rounded-md border border-dashed border-gray-300 p-4 dark:border-gray-600">
            <h5 class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ editingExistingMonitor ? t('Edit Monitor') + ': ' + editingExistingMonitor : t('Add Path Monitor') }}
            </h5>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <NeTextInput v-model="monitorForm.name" :label="t('Name')" placeholder="e.g. wan_check" :invalid-message="monitorErrorBag.monName" :disabled="!!editingExistingMonitor" />
              <NeCombobox v-model="monitorForm.protocol" :label="t('Protocol')" :options="protocolOptions" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
              <NeTextInput v-model="monitorForm.server" :label="t('Target Server')" placeholder="e.g. 8.8.8.8" :helperText="t('IP or hostname to probe')" :invalid-message="monitorErrorBag.monServer" />
              <NeTextInput v-model="monitorForm.interval" :label="t('Interval (ms)')" type="number" placeholder="5000" :helperText="t('1000-60000')" :invalid-message="monitorErrorBag.monInterval" />
            </div>

            <!-- Member selection -->
            <div v-if="memberSelectOptions.length > 0" class="mt-3">
              <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">{{ t('Members to monitor') }}</label>
              <div class="flex flex-wrap gap-2">
                <label v-for="opt in memberSelectOptions" :key="opt.id" class="flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm transition-colors" :class="monitorForm.members.includes(opt.id) ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/20 dark:text-primary-300' : 'border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400'">
                  <input type="checkbox" :value="opt.id" v-model="monitorForm.members" class="sr-only" />
                  <FontAwesomeIcon :icon="['fas', monitorForm.members.includes(opt.id) ? 'square-check' : 'square']" class="h-3.5 w-3.5" />
                  {{ opt.label }}
                </label>
              </div>
              <p v-if="monitorErrorBag.monMembers" class="mt-1 text-xs text-red-600">{{ monitorErrorBag.monMembers }}</p>
            </div>

            <!-- Optional SLA thresholds -->
            <div class="mt-4 border-t border-gray-200 pt-3 dark:border-gray-700">
              <h6 class="mb-2 text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('SLA Thresholds (optional)') }}</h6>
              <div class="grid grid-cols-3 gap-3">
                <NeTextInput v-model="monitorForm.max_latency" :label="t('Max Latency (ms)')" type="number" placeholder="100" optional :optionalLabel="t('common.optional')" />
                <NeTextInput v-model="monitorForm.max_jitter" :label="t('Max Jitter (ms)')" type="number" placeholder="30" optional :optionalLabel="t('common.optional')" />
                <NeTextInput v-model="monitorForm.max_loss" :label="t('Max Loss (%)')" type="number" placeholder="1" optional :optionalLabel="t('common.optional')" />
              </div>
            </div>
          </div>
          <NeButton v-else kind="tertiary" size="sm" class="mt-2" @click="showAddMonitorForm = true">
            <template #prefix><FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" /></template>
            {{ t('Add New Monitor') }}
          </NeButton>
        </div>

        <!-- ==================== STEP 4: SLA THRESHOLDS ==================== -->
        <div v-if="currentStep === 3">
          <NeInlineNotification v-if="tierError.title" kind="error" :title="tierError.title" :description="tierError.description" class="mb-4" />

          <!-- Existing tiers mini-table -->
          <div v-if="existingTiersDetail.length > 0" class="mb-4">
            <div class="mb-2 flex items-center justify-between">
              <h5 class="text-sm font-medium text-gray-700 dark:text-gray-300">
                <FontAwesomeIcon :icon="['fas', 'layer-group']" class="mr-1.5 h-3.5 w-3.5 text-gray-400" />
                {{ t('Configured Tiers') }}
                <NeBadge size="xs" kind="secondary" :text="String(existingTiersDetail.length)" class="ml-1.5" />
              </h5>
              <NeButton kind="tertiary" size="sm" @click="navTo('/standalone/policy-engine/performance-sla')">
                <template #suffix><FontAwesomeIcon :icon="['fas', 'arrow-right']" class="h-3 w-3" /></template>
                {{ t('Full Page') }}
              </NeButton>
            </div>
            <div class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
              <table class="min-w-full divide-y divide-gray-200 text-sm dark:divide-gray-700">
                <thead class="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Monitor') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Tier') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Latency') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Jitter') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('Loss') }}</th>
                    <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('Actions') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200 dark:divide-gray-700">
                  <tr v-for="et in existingTiersDetail" :key="'ex-tier-' + et.name">
                    <td class="px-3 py-2 font-medium text-gray-900 dark:text-gray-100">{{ et.path_monitor }}</td>
                    <td class="px-3 py-2">
                      <NeBadge size="xs" :kind="et.tier_id === '1' ? 'success' : et.tier_id === '2' ? 'warning' : 'error'" :text="'Tier ' + et.tier_id" />
                    </td>
                    <td class="px-3 py-2">{{ et.max_latency }}ms</td>
                    <td class="px-3 py-2">{{ et.max_jitter }}ms</td>
                    <td class="px-3 py-2">{{ et.max_loss }}%</td>
                    <td class="px-3 py-2 text-right">
                      <div class="flex justify-end gap-1">
                        <NeButton kind="tertiary" size="sm" :title="t('common.edit')" @click="startEditExistingTier(et)">
                          <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                        </NeButton>
                        <NeButton kind="tertiary" size="sm" :title="t('common.delete')" @click="doDeleteExistingTier(et.name)">
                          <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                        </NeButton>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div v-if="monitorOptions.length === 0" class="rounded-md bg-amber-50 p-3 dark:bg-amber-900/20">
            <p class="text-sm text-amber-800 dark:text-amber-200">
              <FontAwesomeIcon :icon="['fas', 'triangle-exclamation']" class="mr-1.5 h-3.5 w-3.5" />
              {{ t('Create a path monitor first (Step 3) before defining quality tiers.') }}
            </p>
          </div>

          <div v-else class="rounded-md border border-dashed border-gray-300 p-4 dark:border-gray-600">
            <h5 class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
              {{ editingExistingTier ? t('Edit Tier') + ': ' + editingExistingTier : t('Add Quality Tier') }}
            </h5>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <NeCombobox v-model="tierForm.path_monitor" :label="t('Path Monitor')" :options="monitorOptions" :placeholder="t('Select monitor')" :invalid-message="tierErrorBag.tierMonitor" :disabled="!!editingExistingTier" :noResultsLabel="t('ne_combobox.no_results')" :limitedOptionsLabel="t('ne_combobox.limited_options_label')" :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')" :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
              <NeTextInput v-model="tierForm.tier_id" :label="t('Tier ID')" type="number" placeholder="1" :helperText="t('1 = best quality, 9 = worst')" :invalid-message="tierErrorBag.tierId" :disabled="!!editingExistingTier" />
              <NeTextInput v-model="tierForm.max_latency" :label="t('Max Latency (ms)')" type="number" placeholder="100" :invalid-message="tierErrorBag.tierLatency" />
              <NeTextInput v-model="tierForm.max_jitter" :label="t('Max Jitter (ms)')" type="number" placeholder="30" :invalid-message="tierErrorBag.tierJitter" />
              <NeTextInput v-model="tierForm.max_loss" :label="t('Max Loss (%)')" type="number" placeholder="1" :invalid-message="tierErrorBag.tierLoss" />
              <NeTextInput v-model="tierForm.min_mos" :label="t('Min MOS Score')" type="number" placeholder="4.0" optional :optionalLabel="t('common.optional')" />
            </div>
          </div>
        </div>

      </div><!-- end step content -->

      <!-- ======== CANCEL CONFIRMATION WARNING ======== -->
      <div v-if="cancelConfirmOpen" class="border-t border-red-200 bg-red-50 px-5 py-3 dark:border-red-800 dark:bg-red-900/20">
        <div class="flex items-start gap-3">
          <FontAwesomeIcon :icon="['fas', 'triangle-exclamation']" class="mt-0.5 h-5 w-5 flex-shrink-0 text-red-500" />
          <div class="flex-1">
            <p class="text-sm font-semibold text-red-800 dark:text-red-200">{{ t('Cancel Setup Wizard?') }}</p>
            <p class="mt-1 text-xs text-red-600 dark:text-red-400">
              {{ t('All configuration saved during this wizard session will be deleted — overlay settings, WAN members, path monitors, and SLA thresholds. This cannot be undone.') }}
            </p>
            <div class="mt-3 flex items-center gap-2">
              <NeButton kind="danger" size="sm" :loading="cancelling" :disabled="cancelling" @click="cancelWizard">
                <template #prefix><FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3" /></template>
                {{ t('Yes, Cancel & Wipe') }}
              </NeButton>
              <NeButton kind="tertiary" size="sm" :disabled="cancelling" @click="cancelConfirmOpen = false">
                {{ t('No, Continue Setup') }}
              </NeButton>
            </div>
          </div>
        </div>
      </div>

      <!-- ======== NAVIGATION BUTTONS ======== -->
      <div class="flex items-center justify-between border-t border-gray-200 px-5 py-3 dark:border-gray-700">
        <div class="flex items-center gap-2">
          <NeButton v-if="currentStep > 0" kind="tertiary" @click="prevStep">
            <template #prefix><FontAwesomeIcon :icon="['fas', 'arrow-left']" class="h-3 w-3" /></template>
            {{ t('Back') }}
          </NeButton>
          <NeButton kind="tertiary" class="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300" @click="handleCancelClick">
            <template #prefix><FontAwesomeIcon :icon="['fas', 'xmark']" class="h-3.5 w-3.5" /></template>
            {{ t('Cancel') }}
          </NeButton>
        </div>
        <div class="flex items-center gap-2">
          <!-- Step-specific save buttons -->
          <template v-if="currentStep === 0">
            <NeButton kind="primary" :loading="tunnelSaving" :disabled="tunnelSaving" @click="saveTunnelConfig">
              <template #prefix><FontAwesomeIcon :icon="['fas', 'check']" class="h-3.5 w-3.5" /></template>
              {{ t('Save & Next') }}
            </NeButton>
          </template>
          <template v-else-if="currentStep === 1">
            <NeButton v-if="wizardMembers.length > 0" kind="primary" :loading="memberSaving" :disabled="memberSaving" @click="saveAllMembers">
              <template #prefix><FontAwesomeIcon :icon="['fas', 'check']" class="h-3.5 w-3.5" /></template>
              {{ t('Save Members & Next') }} ({{ wizardMembers.length }})
            </NeButton>
            <NeButton v-else kind="secondary" @click="nextStep">
              {{ existingMembersDetail.length > 0 ? t('Next') : t('Skip') }}
              <template #suffix><FontAwesomeIcon :icon="['fas', 'arrow-right']" class="h-3 w-3" /></template>
            </NeButton>
          </template>
          <template v-else-if="currentStep === 2">
            <template v-if="editingExistingMonitor">
              <NeButton kind="primary" :loading="monitorSaving" @click="saveExistingMonitor">
                <template #prefix><FontAwesomeIcon :icon="['fas', 'check']" class="h-3.5 w-3.5" /></template>
                {{ t('Save Changes') }}
              </NeButton>
              <NeButton kind="tertiary" @click="cancelEditExistingMonitor">{{ t('common.cancel') }}</NeButton>
            </template>
            <template v-else-if="showAddMonitorForm || existingMonitorsDetail.length === 0">
              <NeButton kind="primary" :loading="monitorSaving" :disabled="monitorSaving" @click="savePathMonitor">
                <template #prefix><FontAwesomeIcon :icon="['fas', 'check']" class="h-3.5 w-3.5" /></template>
                {{ t('Save & Next') }}
              </NeButton>
            </template>
            <template v-else>
              <NeButton kind="secondary" @click="nextStep">
                {{ t('Next') }}
                <template #suffix><FontAwesomeIcon :icon="['fas', 'arrow-right']" class="h-3 w-3" /></template>
              </NeButton>
            </template>
          </template>
          <template v-else-if="currentStep === 3">
            <template v-if="editingExistingTier">
              <NeButton kind="primary" :loading="tierSaving" @click="saveExistingTier">
                <template #prefix><FontAwesomeIcon :icon="['fas', 'check']" class="h-3.5 w-3.5" /></template>
                {{ t('Save Changes') }}
              </NeButton>
              <NeButton kind="tertiary" @click="cancelEditExistingTier">{{ t('common.cancel') }}</NeButton>
            </template>
            <template v-else>
              <NeButton kind="primary" :loading="tierSaving" :disabled="tierSaving || monitorOptions.length === 0" @click="saveQualityTier">
                <template #prefix><FontAwesomeIcon :icon="['fas', 'check']" class="h-3.5 w-3.5" /></template>
                {{ t('Save Quality Tier') }}
              </NeButton>
              <NeButton kind="secondary" @click="finishWizard">
                {{ t('Finish & Enable Overlay') }}
              </NeButton>
            </template>
          </template>
        </div>
      </div>

      <!-- Related pages footer -->
      <div class="flex items-center gap-4 border-t border-gray-200 px-4 py-2 dark:border-gray-700">
        <span class="text-xs font-medium text-gray-400 dark:text-gray-500">{{ t('Related:') }}</span>
        <button
          v-for="link in relatedLinks"
          :key="link.key"
          class="flex items-center gap-1.5 text-xs text-gray-600 hover:text-primary-600 dark:text-gray-400 dark:hover:text-primary-400"
          @click="router.push(link.path)"
        >
          <FontAwesomeIcon :icon="['fas', link.icon]" class="h-3 w-3" />
          <span>{{ link.title }}</span>
          <NeBadge v-if="link.badge" size="xs" kind="success" :text="link.badge" />
          <FontAwesomeIcon :icon="['fas', 'arrow-right']" class="h-2.5 w-2.5" />
        </button>
      </div>
    </div><!-- end collapsible body -->
  </div>
</template>
