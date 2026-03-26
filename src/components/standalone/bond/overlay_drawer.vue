<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { Success, Saved } from '@/lib/tost'
import {
  NeSideDrawer,
  NeButton,
  NeTextInput,
  NeCombobox,
  NeInlineNotification,
  NeRadioSelection
} from '@nethesis/vue-components'
import NeCopyField from '@/components/standalone/NeCopyField.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faKey, faCircleArrowUp } from '@fortawesome/free-solid-svg-icons'
import { validateIp4Address, validateIp4Cidr } from '@/lib/validation'
import { WAN_MODES } from '@/constants/nsBonding'

// ---- Types ----

interface OverlayConfig {
  role: string
  hub_ip: string
  tun_addr4: string
  tun_mtu: string
  fec_mode: string
  psk_configured: string
  wan_ips?: string[] // hub multi-WAN failover IPs (auto-detected or manual)
  wan_mode?: string // 'single' | 'dual' | 'mpls_internet'
}

// ---- Props / Emits ----

const props = defineProps({
  isShown: {
    type: Boolean,
    default: false
  },
  config: {
    type: Object as PropType<OverlayConfig | null>,
    default: null
  }
})

const emit = defineEmits(['close', 'save'])

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { setOverlay, setIpsecConfig, createMplsInternetPolicies } = useNsBonding()

// ---- State ----

const saving = ref(false)
const showAdvanced = ref(false)
const error = ref({ title: '', description: '' })
const errorBag = ref<Record<string, string>>({})

// ---- Form fields ----

const role = ref('spoke')
const hubIp = ref('')
const tunAddr = ref('')
const tunMtu = ref('1400')
const fecMode = ref('off')
const wanIpsText = ref('') // hub multi-WAN IPs, one per line
const wanMode = ref('single')
const wanModeOptions = WAN_MODES

const roleOptions = [
  { label: 'Hub', id: 'hub' },
  { label: 'Spoke', id: 'spoke' }
]

// ---- PSK fields (auto/custom mode like IPsec) ----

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

// ---- Dropdown options ----

const fecModeOptions = [
  { label: 'Off', id: 'off' },
  { label: 'Fixed', id: 'fixed' },
  { label: 'Adaptive', id: 'adaptive' }
]

// ---- Generate a strong random PSK (32 bytes → 44-char base64) ----

function generatePsk(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  // Base64url encoding (no whitespace, safe for PSK)
  const base64 = btoa(String.fromCharCode(...bytes))
  // Replace +/= with URL-safe chars to ensure no whitespace issues
  return base64.replace(/\+/g, 'A').replace(/\//g, 'B').replace(/=/g, '')
}

// ---- Watchers ----

watch(
  () => props.config,
  (val) => {
    if (val) {
      role.value = val.role || 'spoke'
      hubIp.value = val.hub_ip || ''
      tunAddr.value = val.tun_addr4 || ''
      tunMtu.value = val.tun_mtu || '1400'
      fecMode.value = val.fec_mode || 'off'
      wanIpsText.value = Array.isArray(val.wan_ips) ? val.wan_ips.join('\n') : ''
      wanMode.value = val.wan_mode || 'single'
      hasPskConfigured.value = val.psk_configured === '1'
    }
    changePsk.value = false
    pskMode.value = 'generate'
    pskCustom.value = ''
    pskCustomConfirm.value = ''
    generatedPsk.value = ''
    showPsk.value = false
    error.value = { title: '', description: '' }
    errorBag.value = {}
  },
  { immediate: true }
)

watch(
  () => props.isShown,
  (shown) => {
    if (shown) {
      // Only show PSK editor if no PSK configured yet
      changePsk.value = !hasPskConfigured.value
      // Only generate a new PSK if user needs to set one
      if (changePsk.value) {
        generatedPsk.value = generatePsk()
      }
      pskMode.value = 'generate'
      pskCustom.value = ''
      pskCustomConfirm.value = ''
      showPsk.value = false
      showAdvanced.value = fecMode.value !== 'off'
      error.value = { title: '', description: '' }
      errorBag.value = {}
    }
  }
)

// ---- PSK validation helpers ----

function validatePskStrength(pskVal: string): string | null {
  if (!pskVal) {
    return t('PSK is required.')
  }
  if (pskVal.length < 16) {
    return t('PSK must be at least 16 characters.')
  }
  if (/\s/.test(pskVal)) {
    return t('PSK must not contain whitespace.')
  }
  // Check for common weak patterns
  if (/^(.)\1+$/.test(pskVal)) {
    return t('PSK must not be a repeating character.')
  }
  if (/^(0123456789|abcdefghij|qwertyuiop)/i.test(pskVal)) {
    return t('PSK must not be a sequential pattern.')
  }
  return null
}

// ---- Methods ----

function validate(): boolean {
  errorBag.value = {}

  if (!hubIp.value.trim()) {
    errorBag.value.hubIp = t('Hub IP is required.')
  } else if (!validateIp4Address(hubIp.value.trim()).valid) {
    errorBag.value.hubIp = t('Must be a valid IPv4 address.')
  }

  if (!tunAddr.value.trim()) {
    errorBag.value.tunAddr = t('TUN address is required.')
  } else if (!validateIp4Cidr(tunAddr.value.trim()).valid) {
    errorBag.value.tunAddr = t('Must be in CIDR format (e.g. 10.254.0.1/24).')
  }

  const mtu = parseInt(tunMtu.value, 10)
  if (isNaN(mtu) || mtu < 1280 || mtu > 1500) {
    errorBag.value.tunMtu = t('MTU must be between 1280 and 1500.')
  }

  // Hub multi-WAN IPs validation (optional, only for hub role)
  if (role.value === 'hub' && wanIpsText.value.trim()) {
    const ips = wanIpsText.value.trim().split(/[\n,]+/).map(s => s.trim()).filter(Boolean)
    for (const ip of ips) {
      if (!validateIp4Address(ip).valid) {
        errorBag.value.wanIps = t('Each WAN IP must be a valid IPv4 address. Invalid: ') + ip
        break
      }
    }
  }

  // Only validate PSK when user is actively changing it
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
    // No PSK configured and user isn't setting one — error
    errorBag.value.psk = t('PSK is required for IPsec authentication.')
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveOverlay() {
  if (!validate()) return

  saving.value = true
  error.value = { title: '', description: '' }

  // Only send PSK when user is actively changing it
  const effectivePsk = changePsk.value
    ? (pskMode.value === 'import' ? pskCustom.value : generatedPsk.value)
    : undefined

  try {
    const overlayData: Record<string, any> = {
      role: role.value,
      hub_ip: hubIp.value.trim(),
      tun_addr4: tunAddr.value.trim(),
      tun_mtu: tunMtu.value,
      fec_mode: fecMode.value,
      psk: effectivePsk || undefined
    }

    // WAN mode (for both hub and spoke)
    overlayData.wan_mode = wanMode.value
    // Hub failover IPs
    if (role.value === 'hub' && wanIpsText.value.trim()) {
      overlayData.wan_ips = wanIpsText.value.trim().split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean)
    }

    const res = await setOverlay(overlayData)

    const validation = (res as any)?.validation
    if (validation) {
      const validationErrors = validation.errors || (Array.isArray(validation) ? validation : [])
      const messages = validationErrors.map((ve: any) => `${ve.parameter}: ${ve.message}`).filter(Boolean)
      error.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    if (res?.error) {
      const errMsg = typeof res.error === 'string'
        ? res.error
        : (res.error as any)?.message || JSON.stringify(res.error)
      error.value = { title: t('Error'), description: errMsg }
      return
    }

    // Auto-enable IPsec when PSK is provided (so service_started() hook
    // triggers ns-bonding-ipsec setup on commit)
    if (effectivePsk) {
      const ipsecRes = await setIpsecConfig({ enabled: '1' })
      if ((ipsecRes as any)?.validation || (ipsecRes as any)?.error) {
        error.value = {
          title: t('IPsec Error'),
          description: (ipsecRes as any)?.error || t('Failed to enable IPsec.')
        }
        return
      }
    }

    // Auto-create template steering policies for MPLS+Internet mode
    if (wanMode.value === 'mpls_internet') {
      try {
        await createMplsInternetPolicies()
      } catch { /* non-critical */ }
    }

    notificationsStore.createNotification({
      title: Success,
      description: Saved,
      kind: 'success'
    })

    emit('save')
  } catch (err: any) {
    error.value = {
      title: t('Error'),
      description: err?.message || t('Failed to save overlay configuration.')
    }
  } finally {
    saving.value = false
  }
}

function closeDrawer() {
  emit('close')
}
</script>

<template>
  <NeSideDrawer
    :isShown="isShown"
    :title="t('Edit Overlay Settings')"
    :closeAriaLabel="t('common.close')"
    @close="closeDrawer"
  >
    <NeInlineNotification
      v-if="error.title"
      kind="error"
      :title="error.title"
      :description="error.description"
      class="mb-4"
    />

    <form class="space-y-5" @submit.prevent="saveOverlay">
      <NeCombobox
        v-model="role"
        :label="t('Device Role')"
        :options="roleOptions"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />

      <!-- Hub WAN Mode — defines how the hub uses its WAN interfaces -->
      <NeCombobox
        v-model="wanMode"
        :label="t('Hub WAN Mode')"
        :options="wanModeOptions"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />
      <p class="text-xs text-gray-500 dark:text-gray-400">
        <template v-if="wanMode === 'single'">{{ t('Standard mode. Single WAN link.') }}</template>
        <template v-else-if="wanMode === 'dual_active'">{{ t('Both WAN links carry traffic simultaneously with load balancing.') }}</template>
        <template v-else-if="wanMode === 'dual_standby'">{{ t('Primary WAN carries all traffic. Secondary WAN is on standby (weight=0). Auto-failover in ~10-15 seconds.') }}</template>
        <template v-else>{{ t('Both WAN links active. MPLS carries private traffic via tunnel; Internet provides local breakout. Tag each member with Link Type and set Hub Destination IP. Template steering policies are auto-created.') }}</template>
      </p>

      <NeTextInput
        v-model="hubIp"
        :label="t('Hub IP')"
        placeholder="e.g. 103.126.199.131"
        :helperText="role === 'hub' ? t('This device\'s public IP for spoke connections.') : t('Public IP address of the hub router that spokes connect to')"
        :invalid-message="errorBag.hubIp"
      />

      <NeTextInput
        v-model="tunAddr"
        :label="t('TUN Address (CIDR)')"
        placeholder="e.g. 10.254.0.1/24"
        :helperText="t('Overlay tunnel IP address with subnet mask (e.g. 10.254.0.1/24 for hub)')"
        :invalid-message="errorBag.tunAddr"
      />

      <NeTextInput
        v-model="tunMtu"
        :label="t('TUN MTU')"
        type="number"
        placeholder="1400"
        :helperText="t('Maximum transmission unit for the tunnel device (default: 1400)')"
        :invalid-message="errorBag.tunMtu"
      />

      <!-- PSK Section -->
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
            <NeButton kind="tertiary" size="sm" @click="changePsk = true; generatedPsk = generatePsk()">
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

      <!-- Advanced Settings -->
      <div class="border-t border-gray-200 pt-4 dark:border-gray-700">
        <button
          type="button"
          class="flex w-full items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
          @click="showAdvanced = !showAdvanced"
        >
          <FontAwesomeIcon
            :icon="['fas', 'chevron-right']"
            class="h-3 w-3 transition-transform"
            :class="{ 'rotate-90': showAdvanced }"
            aria-hidden="true"
          />
          {{ t('Advanced Settings') }}
        </button>
        <div v-if="showAdvanced" class="mt-4 space-y-4">
          <NeCombobox
            v-model="fecMode"
            :label="t('FEC Mode')"
            :options="fecModeOptions"
            :noResultsLabel="t('ne_combobox.no_results')"
            :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
            :noOptionsLabel="t('ne_combobox.no_options_label')"
            :selected-label="t('ne_combobox.selected')"
            :user-input-label="t('ne_combobox.user_input_label')"
            :optionalLabel="t('common.optional')"
          />
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('Forward Error Correction adds redundancy packets to recover from WAN packet loss without retransmission.') }}
          </p>

          <!-- Hub Multi-WAN Failover IPs (only for hub role) -->
          <template v-if="role === 'hub'">
            <NeTextInput
              v-model="wanIpsText"
              :label="t('Hub WAN Failover IPs')"
              placeholder="e.g. 49.248.42.245&#10;103.126.199.131"
              :helperText="t('Additional WAN IPs for failover (one per line). Hub announces these to spokes so they can auto-failover when primary WAN goes down. Leave empty for auto-detection from member interfaces.')"
              :optionalLabel="t('common.optional')"
              :invalid-message="errorBag.wanIps"
              optional
            />
            <div class="rounded-md bg-blue-50 p-3 dark:bg-blue-900/20">
              <div class="flex items-start gap-2">
                <FontAwesomeIcon :icon="['fas', 'circle-info']" class="mt-0.5 h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <p class="text-xs text-blue-800 dark:text-blue-200">
                  {{ t('Hub WAN failover is automatic. When primary WAN goes down, spokes detect link failure and switch to the next available WAN IP within ~10-15 seconds. No controller required.') }}
                </p>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Action buttons -->
      <div class="flex justify-end gap-3 pt-2">
        <NeButton kind="tertiary" @click.prevent="closeDrawer">
          {{ t('common.cancel') }}
        </NeButton>
        <NeButton
          kind="primary"
          :loading="saving"
          :disabled="saving"
          @click.prevent="saveOverlay"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" />
          </template>
          {{ t('common.save') }}
        </NeButton>
      </div>
    </form>
  </NeSideDrawer>
</template>
