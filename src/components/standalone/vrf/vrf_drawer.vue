<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import {
  NeSideDrawer,
  NeButton,
  NeTextInput,
  NeToggle,
  NeCombobox,
  type NeComboboxOption
} from '@nethesis/vue-components'

interface VRFItem {
  name: string
  vrf_id: string
  table_id: string
  rd: string
  rt_import: string
  rt_export: string
  interfaces: string[]
  enabled: string
}

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { setVrf, setBgpAddressFamily, listRoutingInterfaces } = useNsBonding()

const props = defineProps({
  isShown: { type: Boolean, default: false },
  itemToEdit: { type: Object as PropType<VRFItem | null>, default: null }
})

const emit = defineEmits(['close', 'saved'])

// ---- Form State ----

const saving = ref(false)
const name = ref('')
const vrfId = ref('')
const tableId = ref('')
const rd = ref('')
const rtImport = ref('')
const rtExport = ref('')
const selectedInterfaces = ref<NeComboboxOption[]>([])
const enabled = ref(true)

// BGP address-family
const bgpEnabled = ref(false)
const bgpAs = ref('')

const errorBag = ref<Record<string, string>>({})

// Interface options from router
const availableInterfaces = ref<NeComboboxOption[]>([])
const loadingInterfaces = ref(false)

async function fetchInterfaces() {
  loadingInterfaces.value = true
  try {
    const res = await listRoutingInterfaces()
    const data = (res?.result ?? res) as any
    const ifaces = data?.interfaces || []
    availableInterfaces.value = ifaces.map((i: any) => ({
      id: i.name,
      label: i.label || i.name
    }))
  } catch {
    availableInterfaces.value = []
  } finally {
    loadingInterfaces.value = false
  }
}

// ---- Preload / Reset ----

function resetForm() {
  name.value = ''
  vrfId.value = ''
  tableId.value = ''
  rd.value = ''
  rtImport.value = ''
  rtExport.value = ''
  selectedInterfaces.value = []
  enabled.value = true
  bgpEnabled.value = false
  bgpAs.value = ''
  errorBag.value = {}
}

function preload(item: VRFItem) {
  name.value = item.name || ''
  vrfId.value = item.vrf_id || ''
  tableId.value = item.table_id || ''
  rd.value = item.rd || ''
  rtImport.value = item.rt_import || ''
  rtExport.value = item.rt_export || ''
  selectedInterfaces.value = (item.interfaces || []).map((name) => ({ id: name, label: name }))
  enabled.value = item.enabled !== '0'
  bgpEnabled.value = false
  bgpAs.value = ''
  errorBag.value = {}
}

watch(
  () => props.isShown,
  (shown) => {
    if (shown) {
      fetchInterfaces()
      if (props.itemToEdit) {
        preload(props.itemToEdit)
      } else {
        resetForm()
      }
    }
  }
)

// ---- Validation ----

function validate(): boolean {
  errorBag.value = {}

  if (!name.value.trim()) errorBag.value.name = 'Name is required.'
  else if (name.value.length > 15) errorBag.value.name = 'Max 15 characters (Linux IFNAMSIZ).'
  else if (!/^[a-zA-Z0-9_.-]+$/.test(name.value)) errorBag.value.name = 'Only alphanumeric, underscore, dot, hyphen.'

  if (!vrfId.value) errorBag.value.vrfId = 'VRF ID is required.'
  else {
    const id = parseInt(vrfId.value)
    if (isNaN(id) || id < 1 || id > 65535) errorBag.value.vrfId = 'Must be 1-65535.'
  }

  if (!tableId.value) errorBag.value.tableId = 'Table ID is required.'
  else {
    const tid = parseInt(tableId.value)
    if (isNaN(tid) || tid < 100 || tid > 65535) errorBag.value.tableId = 'Must be 100-65535.'
  }

  const rdRtRe = /^\d{1,10}:\d{1,10}$/
  if (!rd.value) errorBag.value.rd = 'Route Distinguisher is required.'
  else if (!rdRtRe.test(rd.value)) errorBag.value.rd = 'Format: ASN:NN (e.g. 65000:100).'

  if (!rtImport.value) errorBag.value.rtImport = 'RT Import is required.'
  else if (!rdRtRe.test(rtImport.value)) errorBag.value.rtImport = 'Format: ASN:NN.'

  if (!rtExport.value) errorBag.value.rtExport = 'RT Export is required.'
  else if (!rdRtRe.test(rtExport.value)) errorBag.value.rtExport = 'Format: ASN:NN.'

  if (bgpEnabled.value && !bgpAs.value) {
    errorBag.value.bgpAs = 'BGP AS number is required when BGP is enabled.'
  }

  return Object.keys(errorBag.value).length === 0
}

// ---- Save ----

async function save() {
  if (!validate()) return

  saving.value = true
  try {
    await setVrf({
      name: name.value,
      vrf_id: vrfId.value,
      table_id: tableId.value,
      rd: rd.value,
      rt_import: rtImport.value,
      rt_export: rtExport.value,
      interfaces: selectedInterfaces.value.map((o) => o.id),
      enabled: enabled.value ? '1' : '0'
    })

    // Configure BGP address-family if enabled
    if (bgpEnabled.value && bgpAs.value) {
      await setBgpAddressFamily({
        vrf_name: name.value,
        bgp_as: bgpAs.value,
        rd: rd.value,
        rt_import: rtImport.value,
        rt_export: rtExport.value
      })
    }

    notificationsStore.createNotification({
      title: t('common.success'),
      description: props.itemToEdit ? 'VRF updated successfully.' : 'VRF created successfully.',
      kind: 'success'
    })
    emit('saved')
  } catch {
    notificationsStore.createNotification({
      title: t('error.generic_error'),
      description: 'Failed to save VRF configuration.',
      kind: 'error'
    })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <NeSideDrawer
    :isShown="isShown"
    :title="props.itemToEdit ? 'Edit VRF' : 'Add VRF'"
    closeAriaLabel="Close"
    @close="emit('close')"
  >
    <form @submit.prevent="save">
      <div class="space-y-5">
        <NeTextInput
          v-model.trim="name"
          label="VRF Name"
          placeholder="vrf-tenant1"
          :invalidMessage="errorBag.name"
          :disabled="!!props.itemToEdit"
        />

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model.trim="vrfId"
            label="VRF ID"
            placeholder="100"
            :invalidMessage="errorBag.vrfId"
          />
          <NeTextInput
            v-model.trim="tableId"
            label="Table ID"
            placeholder="1100"
            :invalidMessage="errorBag.tableId"
          />
        </div>

        <NeTextInput
          v-model.trim="rd"
          label="Route Distinguisher"
          placeholder="65000:100"
          :invalidMessage="errorBag.rd"
        />

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model.trim="rtImport"
            label="RT Import"
            placeholder="65000:100"
            :invalidMessage="errorBag.rtImport"
          />
          <NeTextInput
            v-model.trim="rtExport"
            label="RT Export"
            placeholder="65000:100"
            :invalidMessage="errorBag.rtExport"
          />
        </div>

        <NeCombobox
          v-model="selectedInterfaces"
          :options="availableInterfaces"
          label="Interfaces"
          :placeholder="loadingInterfaces ? 'Loading...' : 'Select interfaces'"
          :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optionalLabel="t('common.optional')"
          multiple
          :disabled="loadingInterfaces"
        />

        <hr class="border-gray-200 dark:border-gray-700" />

        <NeToggle
          v-model="bgpEnabled"
          :label="bgpEnabled ? 'Configure BGP' : 'Skip BGP'"
          topLabel="BGP Address-Family"
        />

        <template v-if="bgpEnabled">
          <NeTextInput
            v-model.trim="bgpAs"
            label="BGP AS Number"
            placeholder="65000"
            :invalidMessage="errorBag.bgpAs"
          />
          <p class="text-xs text-gray-400">
            RD and RT values from above will be used for the BGP VRF address-family.
          </p>
        </template>
      </div>

      <div class="mt-6 flex justify-end gap-3">
        <NeButton kind="tertiary" @click.prevent="emit('close')">
          {{ t('common.cancel') }}
        </NeButton>
        <NeButton
          kind="primary"
          size="lg"
          :disabled="saving"
          :loading="saving"
          @click.prevent="save"
        >
          <template #prefix>
            <font-awesome-icon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('common.save') }}
        </NeButton>
      </div>
    </form>
  </NeSideDrawer>
</template>
