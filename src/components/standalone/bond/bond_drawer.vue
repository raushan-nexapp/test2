<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch, computed, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { Success, Saved, Add } from '@/lib/tost'
import {
  NeSideDrawer,
  NeButton,
  NeTextInput,
  NeToggle,
  NeCombobox,
  NeInlineNotification
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import {
  DEFAULT_BONDING_PORT,
  DEFAULT_WEIGHT,
  DEFAULT_PRIORITY,
  DEFAULT_COST,
  BONDING_PORT_RANGE,
  WEIGHT_RANGE,
  PRIORITY_RANGE,
  COST_RANGE,
  ZONE_OPTIONS,
  LINK_TYPE_OPTIONS
} from '@/constants/nsBonding'
import {
  validateIp4Address,
  validateUciName,
  validateBondingPort
} from '@/lib/validation'

// ---- Types ----

interface MemberItem {
  name: string
  interface: string
  ifname?: string
  gateway?: string
  port: string
  weight: string
  priority: string
  cost: string
  zone: string
  enabled: string
  section_type?: string
  dst_ip?: string // per-member hub destination IP (for MPLS+Internet hybrid WAN)
  link_type?: string // 'internet' | 'mpls' | 'generic'
}

interface AvailableInterface {
  name: string
  device: string
  proto: string
  ipaddr?: string
}

// ---- Props / Emits ----

const props = defineProps({
  isShown: {
    type: Boolean,
    default: false
  },
  itemToEdit: {
    type: Object as PropType<MemberItem | null>,
    default: null
  },
  existingMembers: {
    type: Array as PropType<MemberItem[]>,
    default: () => []
  },
  availableInterfaces: {
    type: Array as PropType<AvailableInterface[]>,
    default: () => []
  },
  wanMode: {
    type: String,
    default: 'single'
  }
})

const emit = defineEmits(['close', 'save'])

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { addMember, editMember } = useNsBonding()

// ---- State ----

const saving = ref(false)
const error = ref({ title: '', description: '' })
const errorBag = ref<Record<string, string>>({})

const isEditMode = computed(() => !!props.itemToEdit)

// ---- Form fields ----

const sectionName = ref('')
const interfaceName = ref('')
const gateway = ref('')
const dstIp = ref('')
const port = ref('5511')
const weight = ref('50')
const priority = ref('10')
const cost = ref('0')
const zone = ref('underlay')
const linkType = ref('internet')
const enabled = ref(true)

// ---- Dropdown options ----

const linkTypeOptions = LINK_TYPE_OPTIONS

const zoneOptions = [
  { label: 'Underlay', id: 'underlay' },
  { label: 'Overlay', id: 'overlay' }
]

// Interface dropdown options from available interfaces
const interfaceOptions = computed(() => {
  if (props.availableInterfaces.length === 0) return []
  return props.availableInterfaces.map((iface) => {
    let label = `${iface.device} (${iface.name})`
    if (iface.ipaddr) {
      label += ` — ${iface.ipaddr}`
    }
    return { id: iface.name || iface.device, label }
  })
})

// ---- Watchers ----

watch(
  () => props.itemToEdit,
  (val) => {
    if (val) {
      // Edit mode: populate form from existing member (handle legacy ifname field)
      sectionName.value = val.name || ''
      interfaceName.value = val.interface || val.ifname || ''
      gateway.value = val.gateway || ''
      dstIp.value = val.dst_ip || ''
      port.value = val.port || '5511'
      weight.value = val.weight || '50'
      priority.value = val.priority || '10'
      cost.value = val.cost || '0'
      zone.value = val.zone || 'underlay'
      linkType.value = val.link_type || 'internet'
      enabled.value = val.enabled === '1'
    } else {
      resetForm()
    }
    // Clear errors when drawer opens/switches mode
    error.value = { title: '', description: '' }
    errorBag.value = {}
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
      error.value = { title: '', description: '' }
      errorBag.value = {}
    }
  }
)

// ---- Methods ----

function resetForm() {
  sectionName.value = ''
  interfaceName.value = ''
  gateway.value = ''
  dstIp.value = ''
  // Auto-assign next available port based on existing members
  const existingPorts = props.existingMembers.map((m) => parseInt(m.port, 10) || 0)
  const maxPort = Math.max(5510, ...existingPorts)
  port.value = String(Math.min(maxPort + 1, 65535))
  weight.value = '50'
  priority.value = '10'
  cost.value = '0'
  zone.value = 'underlay'
  linkType.value = 'internet'
  enabled.value = true
}

function validate(): boolean {
  errorBag.value = {}

  // Name (add mode): use shared validateUciName + duplicate check
  if (!isEditMode.value) {
    if (!sectionName.value.trim()) {
      errorBag.value.sectionName = t('Section name is required.')
    } else if (!validateUciName(sectionName.value.trim()).valid) {
      errorBag.value.sectionName = t('Section name must be alphanumeric (underscores allowed).')
    } else if (props.existingMembers.some((m) => m.name === sectionName.value.trim())) {
      errorBag.value.sectionName = t('Name already exists.')
    }
  }

  // Interface: must be selected from available list (if list provided)
  if (!interfaceName.value.trim()) {
    errorBag.value.interfaceName = t('Interface is required.')
  } else if (
    interfaceOptions.value.length > 0 &&
    !interfaceOptions.value.some((opt) => opt.id === interfaceName.value.trim())
  ) {
    errorBag.value.interfaceName = t('Interface does not exist on this device.')
  }

  // Gateway: use shared validator
  if (gateway.value.trim() && !validateIp4Address(gateway.value.trim()).valid) {
    errorBag.value.gateway = t('Gateway must be a valid IPv4 address.')
  }

  // Destination IP (optional, for MPLS+Internet)
  if (dstIp.value.trim() && !validateIp4Address(dstIp.value.trim()).valid) {
    errorBag.value.dstIp = t('Destination IP must be a valid IPv4 address.')
  }

  // Port: range + conflict check
  const existingPorts = props.existingMembers
    .filter((m) => !isEditMode.value || m.name !== props.itemToEdit?.name)
    .map((m) => m.port)
  const portResult = validateBondingPort(port.value, existingPorts)
  if (!portResult.valid) {
    errorBag.value.port =
      portResult.errMessage === 'error.bonding_port_conflict'
        ? t('Port already in use by another member.')
        : t('Port must be between 1024 and 65535.')
  }

  const weightNum = parseInt(weight.value, 10)
  const minWeight = props.wanMode === 'dual_standby' ? 0 : 1
  if (isNaN(weightNum) || weightNum < minWeight || weightNum > 100) {
    errorBag.value.weight = t(minWeight === 0 ? 'Weight must be 0-100 (0=standby).' : 'Weight must be between 1 and 100.')
  }

  const priorityNum = parseInt(priority.value, 10)
  if (isNaN(priorityNum) || priorityNum < 1 || priorityNum > 255) {
    errorBag.value.priority = t('Priority must be between 1 and 255.')
  }

  const costNum = parseInt(cost.value, 10)
  if (isNaN(costNum) || costNum < 0 || costNum > 255) {
    errorBag.value.cost = t('Cost must be between 0 and 255.')
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveMember() {
  if (!validate()) return

  saving.value = true
  error.value = { title: '', description: '' }

  const data: Record<string, any> = {
    interface: interfaceName.value.trim(),
    port: port.value,
    weight: weight.value,
    priority: priority.value,
    cost: cost.value,
    zone: zone.value,
    enabled: enabled.value ? '1' : '0'
  }

  if (gateway.value.trim()) {
    data.gateway = gateway.value.trim()
  }
  if (dstIp.value.trim()) {
    data.dst_ip = dstIp.value.trim()
  }
  if (props.wanMode === 'mpls_internet') {
    data.link_type = linkType.value
  }

  try {
    let res: any

    if (isEditMode.value && props.itemToEdit) {
      res = await editMember(props.itemToEdit.name, data)
    } else {
      res = await addMember(sectionName.value.trim(), data)
    }

    // NethSecurity validation errors come as res.validation, not res.error
    const validation = res?.validation
    if (validation) {
      const validationErrors = validation.errors || (Array.isArray(validation) ? validation : [])
      const messages = validationErrors.map((ve: any) => `${ve.parameter}: ${ve.message}`).filter(Boolean)
      error.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    // Check for generic API errors
    if (res?.error) {
      const errMsg = typeof res.error === 'string'
        ? res.error
        : (res.error as any)?.message || JSON.stringify(res.error)
      error.value = { title: t('Error'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: isEditMode.value ? Saved : Add,
      kind: 'success'
    })

    emit('save')
  } catch (err: any) {
    error.value = {
      title: t('Error'),
      description: err?.message || t('Failed to save member configuration.')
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
    :title="isEditMode ? t('Edit Member') : t('Add Member')"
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

    <form class="space-y-5" @submit.prevent="saveMember">
      <!-- Section Name (only for add mode) -->
      <NeTextInput
        v-if="!isEditMode"
        v-model="sectionName"
        :label="t('Section Name')"
        placeholder="e.g. wan1"
        :helperText="t('Unique identifier for this member (letters, numbers, underscores only)')"
        :invalid-message="errorBag.sectionName"
      />

      <!-- Interface (dropdown when available, text input fallback) -->
      <NeCombobox
        v-if="interfaceOptions.length > 0"
        v-model="interfaceName"
        :label="t('Interface')"
        :options="interfaceOptions"
        :placeholder="t('Select interface')"
        :helperText="t('Network interface for this WAN link')"
        :invalid-message="errorBag.interfaceName"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />
      <NeTextInput
        v-else
        v-model="interfaceName"
        :label="t('Interface')"
        placeholder="e.g. eth0"
        :helperText="t('Network interface name used for this WAN link')"
        :invalid-message="errorBag.interfaceName"
      />

      <!-- Gateway (optional) -->
      <NeTextInput
        v-model="gateway"
        :label="t('Gateway')"
        placeholder="e.g. 192.168.1.1"
        :helperText="t('Override default gateway for this WAN link')"
        :optionalLabel="t('common.optional')"
        :invalid-message="errorBag.gateway"
        optional
      />

      <!-- Link Type (shown when WAN mode is MPLS+Internet) -->
      <NeCombobox
        v-if="wanMode === 'mpls_internet'"
        v-model="linkType"
        :label="t('Link Type')"
        :options="linkTypeOptions"
        :helperText="t('Classify this link as Internet or MPLS for traffic steering')"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />

      <!-- Destination IP (optional, for MPLS+Internet hybrid WAN) -->
      <NeTextInput
        v-model="dstIp"
        :label="t('Hub Destination IP')"
        placeholder="e.g. 172.16.0.1"
        :helperText="t('Override hub IP for this link (for MPLS+Internet hybrid WAN where hub has different IPs per link type)')"
        :optionalLabel="t('common.optional')"
        :invalid-message="errorBag.dstIp"
        optional
      />

      <!-- Port -->
      <NeTextInput
        v-model="port"
        :label="t('Port')"
        type="number"
        placeholder="5511"
        :helperText="t('UDP port for bonding tunnel traffic (1024-65535)')"
        :invalid-message="errorBag.port"
      />

      <!-- Weight / Priority / Cost in a grid -->
      <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
        <NeTextInput
          v-model="weight"
          :label="t('Weight')"
          type="number"
          :placeholder="wanMode === 'dual_standby' ? '0 or 50' : '50'"
          :helperText="wanMode === 'dual_standby' ? t('0=standby, 1-100=active') : t('Traffic share (1-100)')"
          :invalid-message="errorBag.weight"
        />
        <NeTextInput
          v-model="priority"
          :label="t('Priority')"
          type="number"
          placeholder="10"
          :helperText="t('Lower = preferred (1-255)')"
          :invalid-message="errorBag.priority"
        />
        <NeTextInput
          v-model="cost"
          :label="t('Cost')"
          type="number"
          placeholder="0"
          :helperText="t('Link cost metric (0-255)')"
          :invalid-message="errorBag.cost"
        />
      </div>

      <!-- Zone -->
      <NeCombobox
        v-model="zone"
        :label="t('Zone')"
        :options="zoneOptions"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />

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
          @click.prevent="saveMember"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" />
          </template>
          {{ isEditMode ? t('common.save') : t('Add Member') }}
        </NeButton>
      </div>
    </form>
  </NeSideDrawer>
</template>
