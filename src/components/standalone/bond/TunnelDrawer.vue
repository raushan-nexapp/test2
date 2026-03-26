<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Unified Tunnel Drawer — handles all tunnel operations:
  - Default/overlay tunnel (PSK, FEC, hub IP, overlay address)
  - Additional tunnels (multi-tunnel, multi-hub topologies)
  - Hub and Spoke roles
-->

<script setup lang="ts">
import { ref, watch, computed, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding, type TunnelConfig } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { Success, Saved, Add } from '@/lib/tost'
import {
  NeSideDrawer,
  NeButton,
  NeTextInput,
  NeCombobox,
  NeToggle,
  NeInlineNotification,
  NeRadioSelection
} from '@nethesis/vue-components'
import NeCopyField from '@/components/standalone/NeCopyField.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faKey, faCircleArrowUp } from '@fortawesome/free-solid-svg-icons'
import {
  validateIp4Address,
  validateIp4Cidr,
  validateUciName,
  validateTunnelId,
  validateCidrNoOverlap
} from '@/lib/validation'

// ---- Types ----

interface OverlayConfig {
  hub_ip: string
  tun_addr4: string
  tun_mtu: string
  fec_mode: string
  psk_configured: string
}

// ---- Props / Emits ----

const props = defineProps({
  isShown: {
    type: Boolean,
    default: false
  },
  itemToEdit: {
    type: Object as PropType<TunnelConfig | null>,
    default: null
  },
  role: {
    type: String,
    default: 'spoke'
  },
  existingTunnels: {
    type: Array as PropType<TunnelConfig[]>,
    default: () => []
  },
  overlayConfig: {
    type: Object as PropType<OverlayConfig | null>,
    default: null
  },
  topology: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['close', 'save'])

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { addTunnel, editTunnel, setOverlay, setIpsecConfig, setMeshConfig, getMeshStatus } = useNsBonding()

// ---- State ----

const saving = ref(false)
const error = ref({ title: '', description: '' })
const errorBag = ref<Record<string, string>>({})

const isEditMode = computed(() => !!props.itemToEdit)

// ---- Form fields (common) ----

const sectionName = ref('')
const tunnelId = ref('0')
const tunName = ref('nsbond0')
const tunAddr4 = ref('')
const tunMtu = ref('1400')
const hubIp = ref('')
const hubOverlay = ref('')
const peerNodeId = ref('')
const enabled = ref(true)
const metric = ref('10')
const cost = ref('0')
const xfrmId = ref('42')

// ---- Form fields (overlay-specific, shown for default tunnel) ----

const fecMode = ref('off')
const fecEnabled = ref(false)
const meshEnabled = ref(false)

// ---- PSK fields ----

const pskMode = ref<'generate' | 'import'>('generate')
const pskCustom = ref('')
const pskCustomConfirm = ref('')
const generatedPsk = ref('')
const showPsk = ref(false)
const hasPskConfigured = ref(false)
const changePsk = ref(false)

const pskModeOptions = [
  {
    id: 'generate',
    label: t('Use generated key'),
    icon: faKey
  },
  {
    id: 'import',
    label: t('Use custom key'),
    icon: faCircleArrowUp
  }
]

const fecModeOptions = [
  { label: 'Off', id: 'off' },
  { label: 'Fixed', id: 'fixed' },
  { label: 'Adaptive', id: 'adaptive' }
]

// ---- Title ----

const drawerTitle = computed(() => {
  if (isEditMode.value) return t('Edit Tunnel Configuration')
  return t('Add Tunnel Configuration')
})

// ---- Generate a strong random PSK (32 bytes → base64) ----

function generatePskValue(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  const base64 = btoa(String.fromCharCode(...bytes))
  return base64.replace(/\+/g, 'A').replace(/\//g, 'B').replace(/=/g, '')
}

// ---- PSK validation helper ----

function validatePskStrength(pskVal: string): string | null {
  if (!pskVal) return t('PSK is required.')
  if (pskVal.length < 16) return t('PSK must be at least 16 characters.')
  if (/\s/.test(pskVal)) return t('PSK must not contain whitespace.')
  if (/^(.)\1+$/.test(pskVal)) return t('PSK must not be a repeating character.')
  if (/^(0123456789|abcdefghij|qwertyuiop)/i.test(pskVal)) return t('PSK must not be a sequential pattern.')
  return null
}

// ---- Watchers ----

watch(
  () => props.itemToEdit,
  (val) => {
    if (val) {
      sectionName.value = val.name || ''
      tunnelId.value = val.tunnel_id || '0'
      tunName.value = val.tun_name || 'nsbond0'
      tunAddr4.value = val.tun_addr4 || ''
      tunMtu.value = val.tun_mtu || '1400'
      hubIp.value = val.hub_ip || ''
      hubOverlay.value = val.hub_overlay || ''
      peerNodeId.value = val.peer_node_id || ''
      enabled.value = val.enabled === '1'
      metric.value = val.metric || '10'
      cost.value = val.cost || '0'
      xfrmId.value = val.xfrm_id || '42'
    } else {
      resetForm()
    }
    error.value = { title: '', description: '' }
    errorBag.value = {}
  },
  { immediate: true }
)

// Populate overlay-specific fields (PSK status, mesh) from overlayConfig when available
watch(
  () => [props.isShown, props.overlayConfig],
  async () => {
    if (props.isShown && props.overlayConfig) {
      hasPskConfigured.value = props.overlayConfig.psk_configured === '1'
      // Load mesh status
      try {
        const meshRes = await getMeshStatus()
        const meshData = (meshRes as any)?.result ?? meshRes
        meshEnabled.value = meshData?.mesh_enabled ?? false
      } catch { /* non-critical */ }
    }
  },
  { immediate: true }
)

watch(
  () => props.isShown,
  (shown) => {
    if (shown && !props.itemToEdit) {
      resetForm()
    }
    if (shown) {
      // PSK setup for new tunnel add
      if (!props.itemToEdit) {
        changePsk.value = !hasPskConfigured.value
        if (changePsk.value) {
          generatedPsk.value = generatePskValue()
        }
      }
      fecEnabled.value = fecMode.value !== 'off'
      pskMode.value = 'generate'
      pskCustom.value = ''
      pskCustomConfirm.value = ''
      showPsk.value = false
      error.value = { title: '', description: '' }
      errorBag.value = {}
    }
  }
)

// When FEC is enabled, default to adaptive if currently off
watch(fecEnabled, (val) => {
  if (val && fecMode.value === 'off') {
    fecMode.value = 'adaptive'
  }
})

// Auto-generate tun_name, metric, xfrm_id from tunnel_id
watch(tunnelId, (id) => {
  if (!isEditMode.value) {
    const num = parseInt(id, 10) || 0
    tunName.value = `nsbond${id}`
    metric.value = String(10 + num * 10)
    xfrmId.value = String(42 + num)
    cost.value = String(num)
  }
})

// ---- Methods ----

function resetForm() {
  sectionName.value = ''
  // Auto-assign next available tunnel ID
  const existingIds = props.existingTunnels.map((t) => parseInt(t.tunnel_id, 10) || 0)
  const nextId = existingIds.length > 0 ? Math.max(...existingIds) + 1 : 0
  tunnelId.value = String(Math.min(nextId, 255))
  tunName.value = `nsbond${tunnelId.value}`
  tunAddr4.value = ''
  tunMtu.value = '1400'
  hubIp.value = ''
  hubOverlay.value = ''
  peerNodeId.value = ''
  enabled.value = true
  metric.value = String(10 + (parseInt(tunnelId.value, 10) || 0) * 10)
  cost.value = tunnelId.value
  xfrmId.value = String(42 + (parseInt(tunnelId.value, 10) || 0))
  fecMode.value = 'off'
  fecEnabled.value = false
  meshEnabled.value = false
  changePsk.value = false
  hasPskConfigured.value = false
}

function validate(): boolean {
  errorBag.value = {}

  // Name: only for add mode (non-default)
  if (!isEditMode.value) {
    if (!sectionName.value.trim()) {
      errorBag.value.sectionName = t('Name is required.')
    } else if (!validateUciName(sectionName.value.trim()).valid) {
      errorBag.value.sectionName = t('Letters, numbers, underscores only.')
    }
  }

  // Tunnel ID: validate for all tunnels
  {
    const existingIds = props.existingTunnels
      .filter((tun) => !isEditMode.value || tun.name !== props.itemToEdit?.name)
      .map((tun) => tun.tunnel_id)
    const idResult = validateTunnelId(tunnelId.value, existingIds)
    if (!idResult.valid) {
      errorBag.value.tunnelId =
        idResult.errMessage === 'error.bonding_tunnel_id_conflict'
          ? t('Tunnel ID already in use.')
          : t('Tunnel ID must be 0-255.')
    }
  }

  // Hub IP: required for spoke, optional for hub
  if (!hubIp.value.trim()) {
    if (props.role === 'spoke') {
      errorBag.value.hubIp = t('Hub IP is required.')
    }
  } else if (!validateIp4Address(hubIp.value.trim()).valid) {
    errorBag.value.hubIp = t('Must be a valid IPv4 address.')
  }

  // Overlay address: CIDR format + overlap check
  if (!tunAddr4.value.trim()) {
    errorBag.value.tunAddr4 = t('Overlay address is required.')
  } else if (!validateIp4Cidr(tunAddr4.value.trim()).valid) {
    errorBag.value.tunAddr4 = t('Must be in CIDR format (e.g. 10.254.0.1/24).')
  } else {
    const existingCidrs = props.existingTunnels
      .filter((tun) => !isEditMode.value || tun.name !== props.itemToEdit?.name)
      .map((tun) => tun.tun_addr4)
      .filter(Boolean)
    const overlapResult = validateCidrNoOverlap(tunAddr4.value.trim(), existingCidrs as string[])
    if (!overlapResult.valid) {
      errorBag.value.tunAddr4 = t('Overlay address overlaps with existing tunnel.')
    }
  }

  // MTU: range check
  const mtu = parseInt(tunMtu.value, 10)
  if (isNaN(mtu) || mtu < 1280 || mtu > 1500) {
    errorBag.value.tunMtu = t('MTU must be 1280-1500.')
  }

  // PSK validation (for new tunnel add when user is changing it)
  if (!isEditMode.value) {
    if (changePsk.value) {
      const effectivePsk = pskMode.value === 'import' ? pskCustom.value : generatedPsk.value
      if (!effectivePsk) {
        errorBag.value.psk = t('PSK is required for IPsec authentication.')
      }
      if (pskMode.value === 'import' && pskCustom.value) {
        const pskErr = validatePskStrength(pskCustom.value)
        if (pskErr) {
          errorBag.value.psk = pskErr
        } else if (pskCustom.value !== pskCustomConfirm.value) {
          errorBag.value.pskConfirm = t('PSK confirmation does not match.')
        }
      }
    } else if (!hasPskConfigured.value) {
      errorBag.value.psk = t('PSK is required for IPsec authentication.')
    }
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveTunnel() {
  if (!validate()) return

  saving.value = true
  error.value = { title: '', description: '' }

  try {
    // All tunnels use addTunnel/editTunnel (explicit config tunnel sections)
    const data: Record<string, any> = {
      tunnel_id: tunnelId.value,
      tun_name: tunName.value.trim(),
      tun_addr4: tunAddr4.value.trim(),
      tun_mtu: tunMtu.value,
      fec_enabled: fecMode.value !== 'off' ? '1' : '0',
      fec_adaptive: fecMode.value === 'adaptive' ? '1' : '0',
      enabled: enabled.value ? '1' : '0',
      metric: metric.value,
      cost: cost.value,
      xfrm_id: xfrmId.value
    }

    if (hubIp.value.trim()) data.hub_ip = hubIp.value.trim()
    if (hubOverlay.value.trim()) data.hub_overlay = hubOverlay.value.trim()
    if (peerNodeId.value.trim()) data.peer_node_id = peerNodeId.value.trim()

    let res: any
    if (isEditMode.value && props.itemToEdit) {
      res = await editTunnel(props.itemToEdit.name, data)
    } else {
      res = await addTunnel(sectionName.value.trim(), data)
    }

    if (handleApiError(res)) return

    // If adding a new tunnel and PSK was provided, also set overlay PSK
    if (!isEditMode.value && changePsk.value) {
      const effectivePsk = pskMode.value === 'import' ? pskCustom.value : generatedPsk.value
      if (effectivePsk) {
        await setOverlay({ psk: effectivePsk })
        await setIpsecConfig({ enabled: '1' })
      }
    }

    // Save mesh config (global setting)
    try {
      await setMeshConfig({ mesh_enabled: meshEnabled.value })
    } catch { /* non-critical */ }

    notificationsStore.createNotification({
      title: Success,
      description: isEditMode.value ? Saved : Add,
      kind: 'success'
    })

    emit('save')
  } catch (err: any) {
    error.value = {
      title: t('Error'),
      description: err?.message || t('Failed to save tunnel configuration.')
    }
  } finally {
    saving.value = false
  }
}

function handleApiError(res: any): boolean {
  const validation = res?.validation
  if (validation) {
    const validationErrors = validation.errors || (Array.isArray(validation) ? validation : [])
    const messages = validationErrors.map((ve: any) => `${ve.parameter}: ${ve.message}`).filter(Boolean)
    error.value = {
      title: t('Validation Error'),
      description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
    }
    return true
  }
  if (res?.error) {
    const errMsg = typeof res.error === 'string'
      ? res.error
      : (res.error as any)?.message || JSON.stringify(res.error)
    error.value = { title: t('Error'), description: errMsg }
    return true
  }
  return false
}

function closeDrawer() {
  emit('close')
}
</script>

<template>
  <NeSideDrawer
    :isShown="isShown"
    :title="drawerTitle"
    :closeAriaLabel="t('common.close')"
    @close="closeDrawer"
  >
    <!-- Error notification -->
    <NeInlineNotification
      v-if="error.title"
      kind="error"
      :title="error.title"
      :description="error.description"
      class="mb-4"
    />

    <!-- Topology info banner -->
    <div v-if="topology" class="mb-4 flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
      <FontAwesomeIcon :icon="['fas', 'diagram-project']" class="h-3.5 w-3.5 text-indigo-500" />
      <span class="text-xs font-medium text-gray-500 dark:text-gray-400">{{ t('Topology') }}:</span>
      <span class="text-xs font-semibold text-gray-900 dark:text-gray-100">{{ topology }}</span>
      <span class="text-xs capitalize text-gray-500 dark:text-gray-400">{{ role ? `(${role})` : '' }}</span>
    </div>

    <form class="space-y-5" @submit.prevent="saveTunnel">
      <!-- Section Name -->
      <NeTextInput
        v-if="!isEditMode"
        v-model="sectionName"
        :label="t('Name')"
        placeholder="e.g. tun0"
        :helperText="t('Unique identifier for this tunnel (letters, numbers, underscores only)')"
        :invalid-message="errorBag.sectionName"
      />
      <NeTextInput
        v-else
        :modelValue="sectionName"
        :label="t('Name')"
        disabled
      />

      <!-- Tunnel ID -->
      <NeTextInput
        v-model="tunnelId"
        :label="t('Tunnel ID')"
        type="number"
        placeholder="0"
        :helperText="t('Wire protocol identifier (0-255). Must be unique across all tunnels.')"
        :invalid-message="errorBag.tunnelId"
        :disabled="isEditMode"
      />

      <!-- TUN Device Name -->
      <NeTextInput
        v-model="tunName"
        :label="t('TUN Device Name')"
        placeholder="nsbond0"
        :helperText="t('Auto-generated from Tunnel ID. Each tunnel gets its own TUN device.')"
        :invalid-message="errorBag.tunName"
        :disabled="isEditMode"
      />

      <!-- Hub IP -->
      <NeTextInput
        v-model="hubIp"
        :label="t('Hub IP')"
        placeholder="e.g. 103.126.196.179"
        :helperText="role === 'spoke' ? t('Public IP address of the hub router that spokes connect to.') : t('Optional: override global hub IP for this tunnel.')"
        :invalid-message="errorBag.hubIp"
        :optional="role === 'hub'"
        :optionalLabel="t('common.optional')"
      />

      <!-- Hub Overlay IP (DC/DR) -->
      <NeTextInput
        v-model="hubOverlay"
        :label="t('Hub Overlay IP')"
        placeholder="e.g. 10.254.0.1"
        :helperText="t('Overlay IP of the hub for this tunnel. Used as next-hop for corporate routes.')"
        :invalid-message="errorBag.hubOverlay"
        optional
        :optionalLabel="t('common.optional')"
      />

      <!-- Overlay Address (CIDR) -->
      <NeTextInput
        v-model="tunAddr4"
        :label="t('Overlay Address (CIDR)')"
        placeholder="e.g. 10.254.0.1/24"
        :helperText="t('Private overlay IP for this tunnel. Must match the remote peer overlay network.')"
        :invalid-message="errorBag.tunAddr4"
      />

      <!-- Tunnel MTU -->
      <NeTextInput
        v-model="tunMtu"
        :label="t('Tunnel MTU')"
        type="number"
        placeholder="1400"
        :helperText="t('Maximum transmission unit (1280-1500). Default 1400.')"
        :invalid-message="errorBag.tunMtu"
      />

      <!-- Peer Node ID (hub role only) -->
      <NeTextInput
        v-if="role === 'hub'"
        v-model="peerNodeId"
        :label="t('Peer Node ID')"
        placeholder="e.g. spoke1"
        :helperText="t('Identifies which remote spoke this tunnel connects to.')"
        :invalid-message="errorBag.peerNodeId"
        optional
        :optionalLabel="t('common.optional')"
      />

      <!-- ============================== -->
      <!-- PSK Section -->
      <!-- ============================== -->
      <template v-if="!isEditMode">
        <div class="space-y-3">
          <!-- When PSK already configured and user hasn't chosen to change -->
          <template v-if="hasPskConfigured && !changePsk">
            <label class="block text-sm font-medium leading-6 text-gray-700 dark:text-gray-200">
              {{ t('Pre-Shared Key (PSK)') }}
            </label>
            <div class="flex items-center justify-between rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
              <div class="flex items-center gap-2">
                <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="h-4 w-4 text-green-500" />
                <span class="text-sm font-medium text-gray-700 dark:text-gray-200">
                  {{ t('PSK is configured') }}
                </span>
              </div>
              <NeButton kind="tertiary" size="sm" @click="changePsk = true; generatedPsk = generatePskValue()">
                {{ t('Change') }}
              </NeButton>
            </div>
          </template>

          <!-- PSK mode selection (first-time setup or user chose to change) -->
          <template v-if="changePsk">
            <NeRadioSelection
              v-model="pskMode"
              :label="t('Pre-Shared Key (PSK)')"
              :options="pskModeOptions"
              :card="true"
              :grid-style="'grid-cols-1 sm:grid-cols-2 gap-3'"
            />

            <!-- Auto-generated PSK (read-only with copy) -->
            <template v-if="pskMode === 'generate'">
              <NeCopyField
                :value="generatedPsk"
                :label="''"
                :copyValueLabel="t('Copy')"
              />
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('A strong 32-byte random key has been generated. Copy this key — you will need to enter the same key on the other device (hub or spoke).') }}
              </p>
            </template>

            <!-- Custom PSK input -->
            <template v-else>
              <div class="relative">
                <NeTextInput
                  v-model="pskCustom"
                  :label="''"
                  :type="showPsk ? 'text' : 'password'"
                  :placeholder="t('Minimum 16 characters, no spaces')"
                  :invalid-message="errorBag.psk"
                />
                <button
                  type="button"
                  class="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                  :aria-label="showPsk ? t('Hide password') : t('Show password')"
                  @click="showPsk = !showPsk"
                >
                  <FontAwesomeIcon :icon="['fas', showPsk ? 'eye-slash' : 'eye']" />
                </button>
              </div>

              <NeTextInput
                v-model="pskCustomConfirm"
                :label="t('Confirm PSK')"
                :type="showPsk ? 'text' : 'password'"
                :placeholder="t('Re-enter PSK to confirm')"
                :invalid-message="errorBag.pskConfirm"
              />

              <!-- Strength indicator -->
              <div v-if="pskCustom.length > 0" class="flex items-center gap-2">
                <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                  <div
                    class="h-full rounded-full transition-all"
                    :class="{
                      'w-1/4 bg-red-500': pskCustom.length < 16,
                      'w-1/2 bg-amber-500': pskCustom.length >= 16 && pskCustom.length < 24,
                      'w-3/4 bg-blue-500': pskCustom.length >= 24 && pskCustom.length < 32,
                      'w-full bg-green-500': pskCustom.length >= 32
                    }"
                  />
                </div>
                <span class="text-xs font-medium" :class="{
                  'text-red-600': pskCustom.length < 16,
                  'text-amber-600': pskCustom.length >= 16 && pskCustom.length < 24,
                  'text-blue-600': pskCustom.length >= 24 && pskCustom.length < 32,
                  'text-green-600': pskCustom.length >= 32
                }">
                  {{ pskCustom.length < 16 ? t('Too short') : pskCustom.length < 24 ? t('Fair') : pskCustom.length < 32 ? t('Good') : t('Strong') }}
                  ({{ pskCustom.length }} {{ t('chars') }})
                </span>
              </div>
            </template>

            <!-- Note about replacing existing PSK -->
            <div v-if="hasPskConfigured" class="rounded-md bg-blue-50 p-3 dark:bg-blue-900/20">
              <div class="flex items-start gap-2">
                <FontAwesomeIcon :icon="['fas', 'circle-info']" class="mt-0.5 h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <p class="text-xs text-blue-800 dark:text-blue-200">
                  {{ t('A PSK is already configured. Saving a new key will replace it on this device. Make sure to update the other device with the same key.') }}
                </p>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- ============================== -->
      <!-- Full Mesh (ADVPN) Toggle (global setting) -->
      <!-- ============================== -->
      <div class="border-t border-gray-200 pt-4 dark:border-gray-700">
        <NeToggle
          v-model="meshEnabled"
          :label="meshEnabled ? t('Enabled') : t('Disabled')"
          :topLabel="t('Full Mesh (ADVPN)')"
        />
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ t('When enabled, spokes can build direct shortcuts without routing through the hub.') }}
        </p>
      </div>

      <!-- ============================== -->
      <!-- DC/DR Routing Fields -->
      <!-- ============================== -->
      <div class="border-t border-gray-200 pt-4 dark:border-gray-700">
        <h4 class="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">{{ t('Routing (DC/DR)') }}</h4>
        <div class="grid grid-cols-3 gap-3">
          <NeTextInput
            v-model="metric"
            :label="t('Metric')"
            type="number"
            placeholder="10"
            :helperText="t('Route priority. Lower = preferred (e.g. DC=10, DR=20).')"
            :invalid-message="errorBag.metric"
          />
          <NeTextInput
            v-model="cost"
            :label="t('Cost')"
            type="number"
            placeholder="0"
            :helperText="t('Operator cost for lowest-cost steering.')"
            :invalid-message="errorBag.cost"
          />
          <NeTextInput
            v-model="xfrmId"
            :label="t('XFRM ID')"
            type="number"
            placeholder="42"
            :helperText="t('Unique IPsec XFRM interface ID.')"
            :invalid-message="errorBag.xfrmId"
          />
        </div>
      </div>

      <!-- ============================== -->
      <!-- FEC Toggle -->
      <!-- ============================== -->
      <div class="border-t border-gray-200 pt-4 dark:border-gray-700">
        <NeToggle
          v-model="fecEnabled"
          :label="fecEnabled ? t('Enabled') : t('Disabled')"
          :topLabel="t('Forward Error Correction (FEC)')"
          @update:modelValue="(val: boolean) => { if (!val) fecMode = 'off' }"
        />
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Adds redundancy packets to recover from WAN packet loss without retransmission.') }}
        </p>
        <div v-if="fecEnabled" class="mt-3">
          <NeCombobox
            v-model="fecMode"
            :label="t('FEC Mode')"
            :options="fecModeOptions.filter(o => o.id !== 'off')"
            :noResultsLabel="t('ne_combobox.no_results')"
            :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
            :noOptionsLabel="t('ne_combobox.no_options_label')"
            :selected-label="t('ne_combobox.selected')"
            :user-input-label="t('ne_combobox.user_input_label')"
            :optionalLabel="t('common.optional')"
          />
        </div>
      </div>

      <!-- Enabled toggle -->
      <NeToggle
        v-model="enabled"
        :label="enabled ? t('Enabled') : t('Disabled')"
        :topLabel="t('Status')"
      />

      <!-- Action buttons -->
      <div class="flex justify-end gap-3 pt-2">
        <NeButton kind="tertiary" @click.prevent="closeDrawer">
          {{ t('common.cancel') }}
        </NeButton>
        <NeButton
          kind="primary"
          :loading="saving"
          :disabled="saving"
          @click.prevent="saveTunnel"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" />
          </template>
          {{ isEditMode ? t('common.save') : t('Add Tunnel') }}
        </NeButton>
      </div>
    </form>
  </NeSideDrawer>
</template>
