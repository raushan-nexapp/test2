<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import {
  NeSideDrawer,
  NeButton,
  NeTextInput,
  NeToggle,
  NeCombobox
} from '@nethesis/vue-components'
import { ref, watch, computed, type PropType } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'
import { useNsBonding } from '@/composables/useNsBonding'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { Success, Saved, Update } from '@/lib/tost'
import DpiAppPicker from '@/components/standalone/application_aware_routing/DpiAppPicker.vue'

import type { SteeringPolicy } from '@/views/standalone/network/ApplicationAwareRoutingView.vue'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { addSteeringPolicy, editSteeringPolicy, listPathMonitors, listMembers } = useNsBonding()

const props = defineProps({
  isShown: { type: Boolean, default: false },
  itemToEdit: { type: Object as PropType<SteeringPolicy | null>, default: null }
})

const emit = defineEmits(['close', 'policy-saved'])

const loading = ref(false)
const loadingMonitors = ref(false)
const showTrafficMatchers = ref(true)
const showAdvanced = ref(false)

// ---- Form fields ----

// Basic
const sectionName = ref('')
const displayName = ref('')
const enabled = ref(true)
const priority = ref('100')
const strategy = ref('manual')
const action = ref('tunnel')
const pathPreference = ref<any>([])

// Traffic matchers
const srcIp = ref('')
const dstIp = ref('')
const srcPort = ref('')
const dstPort = ref('')
const protocol = ref('')

// Advanced — Application matching
const dpiApp = ref('')
const dpiCategory = ref('')
const trafficClass = ref('')
const dscpMatch = ref('')

// Advanced — Path & SLA
const pathMonitor = ref('')
const qualityTier = ref('')
const holdDownTime = ref('')
const linkCostFactor = ref('')

// Advanced — Packet handling
const duplicate = ref(false)
const fec = ref(false)
const dscpMark = ref('')
const minTrustLevel = ref('')

// Strategy-specific
const spilloverThreshold = ref('')
const volumeWeights = ref('')

// Internet Breakout
const breakoutWan = ref('')

// Advanced — SLA overrides
const latencyMax = ref('')
const jitterMax = ref('')
const lossMax = ref('')
const mosMin = ref('')

// ---- Options ----
const strategyOptions = [
  { label: 'Manual', id: 'manual', description: 'Use specified path preference order' },
  { label: 'Priority', id: 'priority', description: 'Use highest-priority available path' },
  { label: 'Best Quality', id: 'best-quality', description: 'Automatically select best performing path' },
  { label: 'Lowest Cost', id: 'lowest-cost', description: 'Prefer least-cost path' },
  { label: 'Load Balance', id: 'load-balance', description: 'Distribute traffic across all paths' },
  { label: 'Bonded', id: 'bonded', description: 'Bond all paths together for maximum throughput' },
  { label: 'Volume (Weighted)', id: 'volume', description: 'Distribute traffic by weighted percentage per member' },
  { label: 'Spillover', id: 'spillover', description: 'Use primary link, overflow to next when saturated' },
  { label: 'Session Hash', id: 'session-hash', description: 'Sticky per-session affinity using 5-tuple hash' }
]

const protocolOptions = [
  { label: 'Any', id: '' },
  { label: 'TCP', id: 'tcp' },
  { label: 'UDP', id: 'udp' },
  { label: 'ICMP', id: 'icmp' }
]

const trafficClassOptions = [
  { label: '-- None --', id: '' },
  { label: 'Voice (EF)', id: 'voice' },
  { label: 'Video (AF41)', id: 'video' },
  { label: 'Best Effort (CS0)', id: 'besteffort' },
  { label: 'Bulk (CS1)', id: 'bulk' }
]

const pathPreferenceOptions = [
  { label: 'Overlay (tunnel)', id: 'overlay' },
  { label: 'Underlay (direct WAN)', id: 'underlay' }
]

const actionOptions = [
  { label: 'Tunnel (via overlay)', id: 'tunnel' },
  { label: 'Breakout (direct WAN)', id: 'breakout' }
]

const qualityTierOptions = [
  { label: '-- None --', id: '' },
  ...Array.from({ length: 9 }, (_, i) => ({
    label: `Tier ${i + 1}`,
    id: String(i + 1)
  }))
]

const trustLevelOptions = [
  { label: '-- None --', id: '' },
  { label: 'Any', id: 'any' },
  { label: 'Authenticated', id: 'authenticated' },
  { label: 'Encrypted', id: 'encrypted' }
]

const pathMonitorOptions = ref<{ label: string; id: string }[]>([])
const memberOptions = ref<{ label: string; id: string }[]>([])

const errorBag = ref<Record<string, string>>({})

const isEditing = computed(() => !!props.itemToEdit)
const drawerTitle = computed(() => (isEditing.value ? 'Edit Steering Policy' : 'Add Steering Policy'))

// Show path preference only for strategies that need explicit path ordering
const showPathPreference = computed(() => ['manual', 'bonded', 'priority', 'spillover'].includes(strategy.value))
const showSpilloverThreshold = computed(() => strategy.value === 'spillover')
const showVolumeWeights = computed(() => strategy.value === 'volume')

// Check if any advanced fields are populated (for badge indicator)
const advancedFieldCount = computed(() => {
  let count = 0
  if (dpiApp.value) count++
  if (dpiCategory.value) count++
  if (trafficClass.value) count++
  if (dscpMatch.value) count++
  if (pathMonitor.value) count++
  if (qualityTier.value) count++
  if (holdDownTime.value) count++
  if (linkCostFactor.value) count++
  if (duplicate.value) count++
  if (fec.value) count++
  if (dscpMark.value) count++
  if (minTrustLevel.value) count++
  if (latencyMax.value) count++
  if (jitterMax.value) count++
  if (lossMax.value) count++
  if (mosMin.value) count++
  return count
})

// ---- Fetch path monitors ----
async function fetchPathMonitors() {
  try {
    loadingMonitors.value = true
    const res = await listPathMonitors()
    const data = res?.result ?? []

    if (Array.isArray(data)) {
      pathMonitorOptions.value = [
        { label: '-- None --', id: '' },
        ...data.map((m: any) => ({ label: m.name, id: m.name }))
      ]
    }
  } catch {
    pathMonitorOptions.value = [{ label: '-- None --', id: '' }]
  } finally {
    loadingMonitors.value = false
  }
}

// ---- Fetch members (for breakout WAN selection) ----
async function fetchMembers() {
  try {
    const res = await listMembers()
    const data = res?.result ?? []

    if (Array.isArray(data)) {
      memberOptions.value = [
        { label: '-- Default Route --', id: '' },
        ...data
          .filter((m: any) => m.enabled === '1')
          .map((m: any) => ({
            label: `${m.name} (${m.interface || m.ifname || ''})`,
            id: m.interface || m.ifname || m.name
          }))
      ]
    }
  } catch {
    memberOptions.value = [{ label: '-- Default Route --', id: '' }]
  }
}

// ---- Reset form ----
function resetForm() {
  sectionName.value = ''
  displayName.value = ''
  enabled.value = true
  priority.value = '100'
  strategy.value = 'manual'
  action.value = 'tunnel'
  pathPreference.value = []
  srcIp.value = ''
  dstIp.value = ''
  srcPort.value = ''
  dstPort.value = ''
  protocol.value = ''
  dpiApp.value = ''
  dpiCategory.value = ''
  trafficClass.value = ''
  dscpMatch.value = ''
  pathMonitor.value = ''
  qualityTier.value = ''
  holdDownTime.value = ''
  linkCostFactor.value = ''
  duplicate.value = false
  fec.value = false
  dscpMark.value = ''
  minTrustLevel.value = ''
  spilloverThreshold.value = ''
  volumeWeights.value = ''
  breakoutWan.value = ''
  latencyMax.value = ''
  jitterMax.value = ''
  lossMax.value = ''
  mosMin.value = ''
  errorBag.value = {}
  showTrafficMatchers.value = true
  showAdvanced.value = false
}

// ---- Populate form from edit item ----
function populateForm(policy: SteeringPolicy) {
  sectionName.value = policy.name || ''
  displayName.value = policy.name || ''
  enabled.value = policy.enabled === '1' || policy.enabled === 'true'
  priority.value = policy.priority || '100'
  strategy.value = policy.strategy || 'manual'
  action.value = policy.action || 'tunnel'
  pathPreference.value = Array.isArray(policy.path_preference) ? [...policy.path_preference] : []
  srcIp.value = policy.src_ip || ''
  dstIp.value = policy.dst_ip || ''
  srcPort.value = policy.src_port || ''
  dstPort.value = policy.dst_port || ''
  protocol.value = policy.protocol || ''
  dpiApp.value = policy.dpi_app || ''
  dpiCategory.value = policy.dpi_category || ''
  trafficClass.value = policy.traffic_class || ''
  dscpMatch.value = policy.dscp_match || ''
  pathMonitor.value = policy.path_monitor || ''
  qualityTier.value = policy.tier_id || ''
  holdDownTime.value = policy.hold_down_time || ''
  linkCostFactor.value = policy.link_cost_factor || ''
  duplicate.value = policy.duplicate === '1' || policy.duplicate === 'true'
  fec.value = policy.fec === '1' || policy.fec === 'true'
  dscpMark.value = policy.dscp_mark || ''
  minTrustLevel.value = policy.min_trust_level || ''
  spilloverThreshold.value = (policy as any).spillover_threshold || ''
  volumeWeights.value = Array.isArray((policy as any).volume_weights)
    ? (policy as any).volume_weights.join(', ')
    : ''
  breakoutWan.value = policy.breakout_wan || ''
  latencyMax.value = policy.sla_latency_max || ''
  jitterMax.value = policy.sla_jitter_max || ''
  lossMax.value = policy.sla_loss_max || ''
  mosMin.value = policy.sla_mos_min || ''

  // Expand traffic matchers if any are filled
  showTrafficMatchers.value = true

  // Auto-expand advanced if any advanced fields are populated
  showAdvanced.value =
    !!dpiApp.value ||
    !!dpiCategory.value ||
    !!trafficClass.value ||
    !!dscpMatch.value ||
    !!pathMonitor.value ||
    !!qualityTier.value ||
    !!holdDownTime.value ||
    !!linkCostFactor.value ||
    duplicate.value ||
    fec.value ||
    !!dscpMark.value ||
    !!minTrustLevel.value ||
    !!latencyMax.value ||
    !!jitterMax.value ||
    !!lossMax.value ||
    !!mosMin.value
}

// Watch for drawer open/edit changes
watch(
  () => props.isShown,
  (shown) => {
    if (shown) {
      fetchPathMonitors()
      fetchMembers()
      if (props.itemToEdit) {
        populateForm(props.itemToEdit)
      } else {
        resetForm()
      }
    }
  }
)

watch(
  () => props.itemToEdit,
  (newVal) => {
    if (props.isShown) {
      if (newVal) {
        populateForm(newVal)
      } else {
        resetForm()
      }
    }
  }
)

// ---- Validation ----
function validate(): boolean {
  errorBag.value = {}

  if (!isEditing.value && !sectionName.value.trim()) {
    errorBag.value.sectionName = 'Section name is required for new policies.'
  } else if (!isEditing.value && !/^[a-zA-Z0-9_]+$/.test(sectionName.value)) {
    errorBag.value.sectionName = 'Only letters, numbers, and underscores. No spaces or hyphens.'
  }

  if (!displayName.value.trim()) {
    errorBag.value.displayName = 'Display name is required.'
  }

  const p = Number(priority.value)
  if (!priority.value || isNaN(p) || p < 1 || p > 999) {
    errorBag.value.priority = 'Priority must be between 1 and 999.'
  }

  const validStrategies = ['manual', 'priority', 'best-quality', 'lowest-cost', 'load-balance', 'bonded', 'volume', 'spillover', 'session-hash']
  if (!strategy.value) {
    errorBag.value.strategy = 'Strategy is required.'
  } else if (!validStrategies.includes(strategy.value)) {
    errorBag.value.strategy = 'Invalid strategy.'
  }

  // path_preference required for manual, bonded, priority, spillover
  if (showPathPreference.value && (!pathPreference.value || pathPreference.value.length === 0)) {
    errorBag.value.pathPreference = 'Path preference is required for this strategy.'
  }

  // Spillover threshold required when strategy is spillover
  if (showSpilloverThreshold.value) {
    const st = Number(spilloverThreshold.value)
    if (!spilloverThreshold.value || isNaN(st) || st < 1 || st > 100000) {
      errorBag.value.spilloverThreshold = 'Spillover threshold (Mbps) is required (1-100000).'
    }
  }

  // Volume weights validation
  if (showVolumeWeights.value && !volumeWeights.value.trim()) {
    errorBag.value.volumeWeights = 'Volume weights are required (e.g. wan1:70, wan2:30).'
  }

  return Object.keys(errorBag.value).length === 0
}

// ---- Build payload ----
function buildPayload(): Record<string, any> {
  const data: Record<string, any> = {
    enabled: enabled.value ? '1' : '0',
    priority: priority.value,
    strategy: strategy.value,
    action: action.value || 'tunnel',
    path_preference: pathPreference.value,
    duplicate: duplicate.value ? '1' : '0',
    fec: fec.value ? '1' : '0'
  }

  // Traffic matchers (only include non-empty)
  if (srcIp.value) data.src_ip = srcIp.value
  if (dstIp.value) data.dst_ip = dstIp.value
  if (srcPort.value) data.src_port = srcPort.value
  if (dstPort.value) data.dst_port = dstPort.value
  if (protocol.value) data.protocol = protocol.value
  if (dpiApp.value) data.dpi_app = dpiApp.value
  if (dpiCategory.value) data.dpi_category = dpiCategory.value
  if (trafficClass.value) data.traffic_class = trafficClass.value
  if (dscpMatch.value) data.dscp_match = dscpMatch.value

  // Path configuration
  if (pathMonitor.value) data.path_monitor = pathMonitor.value
  if (qualityTier.value) data.tier_id = qualityTier.value

  // Internet breakout WAN (only relevant when action is breakout)
  if (breakoutWan.value && action.value === 'breakout') data.breakout_wan = breakoutWan.value

  // Advanced (optional fields)
  if (dscpMark.value) data.dscp_mark = dscpMark.value
  if (minTrustLevel.value) data.min_trust_level = minTrustLevel.value
  if (holdDownTime.value) data.hold_down_time = holdDownTime.value
  if (linkCostFactor.value) data.link_cost_factor = linkCostFactor.value
  if (latencyMax.value) data.sla_latency_max = latencyMax.value
  if (jitterMax.value) data.sla_jitter_max = jitterMax.value
  if (lossMax.value) data.sla_loss_max = lossMax.value
  if (mosMin.value) data.sla_mos_min = mosMin.value

  // Strategy-specific fields
  if (showSpilloverThreshold.value && spilloverThreshold.value) {
    data.spillover_threshold = spilloverThreshold.value
  }
  if (showVolumeWeights.value && volumeWeights.value.trim()) {
    data.volume_weights = volumeWeights.value.split(',').map((s: string) => s.trim()).filter(Boolean)
  }

  return data
}

// ---- Save ----
async function savePolicy() {
  if (!validate()) return

  loading.value = true
  errorBag.value = {}

  try {
    const payload = buildPayload()
    let res: any

    if (isEditing.value) {
      res = await editSteeringPolicy(props.itemToEdit!.name, payload)
    } else {
      res = await addSteeringPolicy(sectionName.value, payload)
    }

    // NethSecurity validation errors come as res.validation, not res.error
    const validation = res?.validation
    if (validation) {
      const validationErrors = validation.errors || (Array.isArray(validation) ? validation : [])
      const messages = validationErrors.map((ve: any) => `${ve.parameter}: ${ve.message}`).filter(Boolean)
      errorBag.value.api = messages.length > 0 ? messages.join(', ') : 'Validation failed. Please check your input.'
      return
    }

    if (res?.error) {
      const errMsg =
        typeof res.error === 'string'
          ? res.error
          : 'Failed to save steering policy.'
      errorBag.value.api = errMsg
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: isEditing.value ? Update : Saved,
      kind: 'success'
    })

    emit('policy-saved')
    emit('close')
  } catch (err: any) {
    errorBag.value.api = err?.message || 'Failed to save steering policy.'
  } finally {
    loading.value = false
  }
}

function closeDrawer() {
  emit('close')
}
</script>

<template>
  <NeSideDrawer
    :isShown="isShown"
    :title="drawerTitle"
    closeAriaLabel="Close"
    @close="closeDrawer"
  >
    <form @submit.prevent="savePolicy">
      <div class="space-y-5">
        <!-- API Error -->
        <div
          v-if="errorBag.api"
          class="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-400"
        >
          {{ errorBag.api }}
        </div>

        <!-- ===== SECTION 1: BASIC SETTINGS ===== -->
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <NeToggle
              v-model="enabled"
              :label="enabled ? 'Enabled' : 'Disabled'"
              :topLabel="'Status'"
            />
          </div>

          <!-- Section Name (add only) -->
          <NeTextInput
            v-if="!isEditing"
            v-model.trim="sectionName"
            label="Section Name (UCI key)"
            placeholder="e.g. voip_priority"
            :invalidMessage="errorBag.sectionName"
            helperText="Unique identifier. Letters, numbers, underscores only."
          />

          <!-- Display Name -->
          <NeTextInput
            v-model.trim="displayName"
            label="Name"
            placeholder="e.g. VoIP Priority"
            :invalidMessage="errorBag.displayName"
          />

          <div class="grid grid-cols-2 gap-4">
            <!-- Priority -->
            <NeTextInput
              v-model="priority"
              label="Priority"
              type="number"
              placeholder="100"
              :invalidMessage="errorBag.priority"
              helperText="1 = highest"
            />

            <!-- Action -->
            <NeCombobox
              v-model="action"
              :options="actionOptions"
              label="Action"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selected-label="t('ne_combobox.selected')"
              :user-input-label="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
            />
          </div>

          <!-- Breakout WAN (only when action is breakout) -->
          <NeCombobox
            v-if="action === 'breakout'"
            v-model="breakoutWan"
            :options="memberOptions"
            label="Breakout WAN"
            :noResultsLabel="t('ne_combobox.no_results')"
            :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
            :noOptionsLabel="t('ne_combobox.no_options_label')"
            :selected-label="t('ne_combobox.selected')"
            :user-input-label="t('ne_combobox.user_input_label')"
            :optionalLabel="t('common.optional')"
            optional
            helperText="WAN device for direct internet breakout. Default = system routing table."
          />

          <!-- Strategy -->
          <NeCombobox
            v-model="strategy"
            :options="strategyOptions"
            label="Strategy"
            :noResultsLabel="t('ne_combobox.no_results')"
            :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
            :noOptionsLabel="t('ne_combobox.no_options_label')"
            :selected-label="t('ne_combobox.selected')"
            :user-input-label="t('ne_combobox.user_input_label')"
            :optionalLabel="t('common.optional')"
            :invalidMessage="errorBag.strategy"
          />

          <!-- Path Preference (only for manual/bonded/priority/spillover) -->
          <NeCombobox
            v-if="showPathPreference"
            v-model="pathPreference"
            :options="pathPreferenceOptions"
            label="Path Preference"
            :multiple="true"
            :noResultsLabel="t('ne_combobox.no_results')"
            :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
            :noOptionsLabel="t('ne_combobox.no_options_label')"
            :selected-label="t('ne_combobox.selected')"
            :user-input-label="t('ne_combobox.user_input_label')"
            :optionalLabel="t('common.optional')"
            :invalidMessage="errorBag.pathPreference"
            helperText="Order determines failover priority."
          />

          <!-- Spillover Threshold (only for spillover strategy) -->
          <NeTextInput
            v-if="showSpilloverThreshold"
            v-model="spilloverThreshold"
            label="Spillover Threshold (Mbps)"
            type="number"
            placeholder="100"
            :invalidMessage="errorBag.spilloverThreshold"
            helperText="Bandwidth threshold before traffic overflows to next link."
          />

          <!-- Volume Weights (only for volume strategy) -->
          <NeTextInput
            v-if="showVolumeWeights"
            v-model="volumeWeights"
            label="Volume Weights"
            placeholder="wan1:70, wan2:30"
            :invalidMessage="errorBag.volumeWeights"
            helperText="Comma-separated member:weight pairs (weight 1-100)."
          />
        </div>

        <!-- ===== SECTION 2: TRAFFIC MATCHERS (collapsible) ===== -->
        <div class="border-t border-gray-200 pt-4 dark:border-gray-700">
          <button
            type="button"
            class="flex w-full items-center justify-between text-sm font-semibold text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-100"
            @click="showTrafficMatchers = !showTrafficMatchers"
          >
            <span class="flex items-center gap-2">
              <FontAwesomeIcon :icon="['fas', 'filter']" class="h-3.5 w-3.5 text-gray-400" />
              Traffic Matchers
            </span>
            <FontAwesomeIcon
              :icon="showTrafficMatchers ? ['fas', 'chevron-up'] : ['fas', 'chevron-down']"
              class="h-3 w-3 text-gray-400"
            />
          </button>
          <p class="mt-1 text-xs text-gray-400 dark:text-gray-500">
            Filter which traffic this policy applies to. Leave empty to match all.
          </p>

          <div v-if="showTrafficMatchers" class="mt-4 space-y-4">
            <!-- DPI Application (moved from Advanced for visibility) -->
            <DpiAppPicker v-model="dpiApp" label="DPI Application" />

            <NeCombobox
              v-model="protocol"
              :options="protocolOptions"
              label="Protocol"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selected-label="t('ne_combobox.selected')"
              :user-input-label="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
              optional
            />

            <div class="grid grid-cols-2 gap-3">
              <NeTextInput
                v-model.trim="srcIp"
                label="Source IP"
                placeholder="192.168.1.0/24"
                :optionalLabel="t('common.optional')"
                optional
              />
              <NeTextInput
                v-model.trim="dstIp"
                label="Destination IP"
                placeholder="10.0.0.0/8"
                :optionalLabel="t('common.optional')"
                optional
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <NeTextInput
                v-model.trim="srcPort"
                label="Source Port"
                placeholder="5060"
                :optionalLabel="t('common.optional')"
                optional
              />
              <NeTextInput
                v-model.trim="dstPort"
                label="Destination Port"
                placeholder="80 or 80-443"
                :optionalLabel="t('common.optional')"
                optional
              />
            </div>
          </div>
        </div>

        <!-- ===== SECTION 3: ADVANCED SETTINGS (collapsible) ===== -->
        <div class="border-t border-gray-200 pt-4 dark:border-gray-700">
          <button
            type="button"
            class="flex w-full items-center justify-between text-sm font-semibold text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-100"
            @click="showAdvanced = !showAdvanced"
          >
            <span class="flex items-center gap-2">
              <FontAwesomeIcon :icon="['fas', 'sliders']" class="h-3.5 w-3.5 text-gray-400" />
              Advanced Settings
              <span
                v-if="advancedFieldCount > 0"
                class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-100 px-1.5 text-xs font-medium text-primary-700 dark:bg-primary-900 dark:text-primary-300"
              >
                {{ advancedFieldCount }}
              </span>
            </span>
            <FontAwesomeIcon
              :icon="showAdvanced ? ['fas', 'chevron-up'] : ['fas', 'chevron-down']"
              class="h-3 w-3 text-gray-400"
            />
          </button>
          <p class="mt-1 text-xs text-gray-400 dark:text-gray-500">
            DPI matching, SLA monitoring, packet handling, and QoS settings.
          </p>

          <div v-if="showAdvanced" class="mt-4 space-y-5">
            <!-- Application Matching -->
            <div>
              <p
                class="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >
                Application Matching
              </p>
              <div class="space-y-3">
                <NeTextInput
                  v-model.trim="dpiCategory"
                  label="DPI Category"
                  placeholder="e.g. streaming, voip"
                  :optionalLabel="t('common.optional')"
                  optional
                />
                <div class="grid grid-cols-2 gap-3">
                  <NeCombobox
                    v-model="trafficClass"
                    :options="trafficClassOptions"
                    label="Traffic Class"
                    :noResultsLabel="t('ne_combobox.no_results')"
                    :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                    :noOptionsLabel="t('ne_combobox.no_options_label')"
                    :selected-label="t('ne_combobox.selected')"
                    :user-input-label="t('ne_combobox.user_input_label')"
                    :optionalLabel="t('common.optional')"
                    optional
                  />
                  <NeTextInput
                    v-model.trim="dscpMatch"
                    label="DSCP Match"
                    placeholder="e.g. 46 (EF)"
                    :optionalLabel="t('common.optional')"
                    optional
                  />
                </div>
              </div>
            </div>

            <!-- Path & SLA -->
            <div>
              <p
                class="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >
                Path Monitoring
              </p>
              <div class="space-y-3">
                <div class="grid grid-cols-2 gap-3">
                  <NeCombobox
                    v-model="pathMonitor"
                    :options="pathMonitorOptions"
                    label="Path Monitor"
                    :noResultsLabel="t('ne_combobox.no_results')"
                    :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                    :noOptionsLabel="t('ne_combobox.no_options_label')"
                    :selected-label="t('ne_combobox.selected')"
                    :user-input-label="t('ne_combobox.user_input_label')"
                    :optionalLabel="t('common.optional')"
                    :loading="loadingMonitors"
                    optional
                  />
                  <NeCombobox
                    v-model="qualityTier"
                    :options="qualityTierOptions"
                    label="Quality Tier"
                    :noResultsLabel="t('ne_combobox.no_results')"
                    :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                    :noOptionsLabel="t('ne_combobox.no_options_label')"
                    :selected-label="t('ne_combobox.selected')"
                    :user-input-label="t('ne_combobox.user_input_label')"
                    :optionalLabel="t('common.optional')"
                    optional
                  />
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <NeTextInput
                    v-model="holdDownTime"
                    label="Hold Down (sec)"
                    type="number"
                    placeholder="10"
                    :optionalLabel="t('common.optional')"
                    optional
                  />
                  <NeTextInput
                    v-model="linkCostFactor"
                    label="Link Cost Factor"
                    type="number"
                    placeholder="1"
                    :optionalLabel="t('common.optional')"
                    optional
                  />
                </div>
              </div>
            </div>

            <!-- Packet Handling -->
            <div>
              <p
                class="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >
                Packet Handling
              </p>
              <div class="space-y-3">
                <div class="grid grid-cols-2 gap-3">
                  <NeToggle
                    v-model="duplicate"
                    :label="duplicate ? 'On' : 'Off'"
                    :topLabel="'Duplicate Packets'"
                  />
                  <NeToggle
                    v-model="fec"
                    :label="fec ? 'On' : 'Off'"
                    :topLabel="'FEC'"
                  />
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <NeTextInput
                    v-model.trim="dscpMark"
                    label="DSCP Mark"
                    placeholder="e.g. 46"
                    :optionalLabel="t('common.optional')"
                    optional
                  />
                  <NeCombobox
                    v-model="minTrustLevel"
                    :options="trustLevelOptions"
                    label="Min Trust Level"
                    :noResultsLabel="t('ne_combobox.no_results')"
                    :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                    :noOptionsLabel="t('ne_combobox.no_options_label')"
                    :selected-label="t('ne_combobox.selected')"
                    :user-input-label="t('ne_combobox.user_input_label')"
                    :optionalLabel="t('common.optional')"
                    optional
                  />
                </div>
              </div>
            </div>

            <!-- SLA Overrides -->
            <div>
              <p
                class="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
              >
                SLA Thresholds
              </p>
              <p class="mb-3 text-xs text-gray-400 dark:text-gray-500">
                Override quality tier thresholds for this policy only.
              </p>
              <div class="grid grid-cols-2 gap-3">
                <NeTextInput
                  v-model="latencyMax"
                  label="Max Latency (ms)"
                  type="number"
                  placeholder="150"
                  :optionalLabel="t('common.optional')"
                  optional
                />
                <NeTextInput
                  v-model="jitterMax"
                  label="Max Jitter (ms)"
                  type="number"
                  placeholder="30"
                  :optionalLabel="t('common.optional')"
                  optional
                />
                <NeTextInput
                  v-model="lossMax"
                  label="Max Loss (%)"
                  type="number"
                  placeholder="1"
                  :optionalLabel="t('common.optional')"
                  optional
                />
                <NeTextInput
                  v-model="mosMin"
                  label="Min MOS"
                  type="number"
                  placeholder="4.0"
                  :optionalLabel="t('common.optional')"
                  optional
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer buttons -->
      <div class="mt-6 flex justify-end gap-3">
        <NeButton kind="tertiary" @click.prevent="closeDrawer">
          {{ t('common.cancel') }}
        </NeButton>
        <NeButton
          :disabled="loading"
          :loading="loading"
          kind="primary"
          size="lg"
          @click.prevent="savePolicy"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ isEditing ? t('common.save') : 'Create Policy' }}
        </NeButton>
      </div>
    </form>
  </NeSideDrawer>
</template>
