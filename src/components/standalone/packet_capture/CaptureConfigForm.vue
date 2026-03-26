<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeButton,
  NeTextInput,
  NeCombobox,
  NeRadioSelection,
  NeToggle,
  NeInlineNotification
} from '@nethesis/vue-components'
import type { NeComboboxOption } from '@nethesis/vue-components'
import { startCapture, type StartCaptureParams } from '@/composables/usePacketCapture'
import { usePacketCaptureStore } from '@/stores/standalone/packetCapture'
import QuickFilterBar from './QuickFilterBar.vue'

const { t } = useI18n()
const store = usePacketCaptureStore()

// --- Form Fields ---
const stage = ref<'receive' | 'transmit' | 'firewall' | 'drop'>('receive')
const selectedInterface = ref<string>('')
const host = ref<string>('')
const srcIp = ref<string>('')
const dstIp = ref<string>('')
const srcPort = ref<string>('')
const dstPort = ref<string>('')
const protocol = ref<string>('')
const duration = ref<string>('')
const maxSizeMb = ref<string>('')
const maxPackets = ref<string>('')
const fullPayload = ref<boolean>(false)

// --- UI State ---
const isStarting = ref<boolean>(false)
const startError = ref<string>('')

// --- Stage Options ---
const stageOptions = computed(() => [
  {
    id: 'receive',
    label: t('standalone.packet_capture.form.stage_receive'),
    description: t('standalone.packet_capture.form.stage_receive_description')
  },
  {
    id: 'transmit',
    label: t('standalone.packet_capture.form.stage_transmit'),
    description: t('standalone.packet_capture.form.stage_transmit_description')
  },
  {
    id: 'firewall',
    label: t('standalone.packet_capture.form.stage_firewall'),
    description: t('standalone.packet_capture.form.stage_firewall_description')
  },
  {
    id: 'drop',
    label: t('standalone.packet_capture.form.stage_drop'),
    description: t('standalone.packet_capture.form.stage_drop_description')
  }
])

// --- NFLOG Detection ---
const isNflogStage = computed(() => ['firewall', 'drop'].includes(stage.value))

// Clear interface when switching to NFLOG stage (interface not applicable)
watch(isNflogStage, (nflog) => {
  if (nflog) {
    selectedInterface.value = ''
  }
})

// --- Interface Options ---
const interfaceOptions = computed<NeComboboxOption[]>(() => {
  const upInterfaces: NeComboboxOption[] = []
  const downInterfaces: NeComboboxOption[] = []

  for (const iface of store.interfaces) {
    const label = iface.zone
      ? `${iface.name} (${iface.type}, ${iface.zone})`
      : `${iface.name} (${iface.type})`

    const option: NeComboboxOption = {
      id: iface.name,
      label: iface.operstate !== 'up' ? `${label} (down)` : label
    }

    if (iface.operstate === 'up') {
      upInterfaces.push(option)
    } else {
      downInterfaces.push(option)
    }
  }

  return [...upInterfaces, ...downInterfaces]
})

// --- Protocol Options ---
const protocolOptions: NeComboboxOption[] = [
  { id: 'tcp', label: 'TCP' },
  { id: 'udp', label: 'UDP' },
  { id: 'icmp', label: 'ICMP' },
  { id: 'icmp6', label: 'ICMPv6' },
  { id: 'arp', label: 'ARP' },
  { id: 'stp', label: 'STP' },
  { id: 'lldp', label: 'LLDP' },
  { id: 'ipv6', label: 'IPv6' }
]

// --- Computed ---
const canStart = computed(() => {
  if (isNflogStage.value) return !isStarting.value
  return selectedInterface.value !== '' && !isStarting.value
})

// --- Handlers ---

function applyQuickFilter(preset: Partial<StartCaptureParams>) {
  // Clear all filter fields first
  clearFilter()

  // Apply preset values
  if (preset.protocol) protocol.value = preset.protocol
  if (preset.dst_port) dstPort.value = String(preset.dst_port)
  if (preset.src_port) srcPort.value = String(preset.src_port)
  if (preset.host) host.value = preset.host
  if (preset.src_ip) srcIp.value = preset.src_ip
  if (preset.dst_ip) dstIp.value = preset.dst_ip
}

function clearFilter() {
  host.value = ''
  srcIp.value = ''
  dstIp.value = ''
  srcPort.value = ''
  dstPort.value = ''
  protocol.value = ''
}

async function handleStartCapture() {
  startError.value = ''
  isStarting.value = true

  try {
    // Build params, only include non-empty values
    const params: StartCaptureParams = {
      stage: stage.value,
      ...(isNflogStage.value ? {} : { interface: selectedInterface.value })
    }

    if (host.value.trim()) params.host = host.value.trim()
    if (srcIp.value.trim()) params.src_ip = srcIp.value.trim()
    if (dstIp.value.trim()) params.dst_ip = dstIp.value.trim()
    if (srcPort.value.trim()) params.src_port = parseInt(srcPort.value.trim(), 10)
    if (dstPort.value.trim()) params.dst_port = parseInt(dstPort.value.trim(), 10)
    if (protocol.value) params.protocol = protocol.value

    if (duration.value.trim()) params.duration = parseInt(duration.value.trim(), 10)
    if (maxSizeMb.value.trim()) params.max_size_mb = parseInt(maxSizeMb.value.trim(), 10)
    if (maxPackets.value.trim()) params.max_packets = parseInt(maxPackets.value.trim(), 10)

    // Full payload: snaplen=0 means no limit; omit otherwise (backend default 128)
    if (fullPayload.value) {
      params.snaplen = 0
    }

    await startCapture(params)

    // Success: refresh status to show running capture
    await store.fetchStatus()
  } catch (err: any) {
    // Check for validation errors
    if (err?.response?.data?.validation?.errors) {
      const validationErrors = err.response.data.validation.errors
      startError.value = validationErrors
        .map((e: any) => `${e.parameter}: ${e.message}`)
        .join('; ')
    } else {
      startError.value =
        err?.response?.data?.error ||
        err?.message ||
        t('standalone.packet_capture.errors.start_failed')
    }
  } finally {
    isStarting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Error notification -->
    <NeInlineNotification
      v-if="startError"
      kind="error"
      :title="t('standalone.packet_capture.errors.start_failed')"
      :description="startError"
      class="mb-4"
    />

    <!-- Stage selector -->
    <div>
      <NeRadioSelection
        v-model="stage"
        :label="t('standalone.packet_capture.form.stage')"
        :options="stageOptions"
      />
    </div>

    <!-- NFLOG performance warning -->
    <NeInlineNotification
      v-if="isNflogStage"
      kind="warning"
      :title="t('standalone.packet_capture.form.nflog_warning_title')"
      :description="t('standalone.packet_capture.form.nflog_warning_description')"
      class="mb-4"
    />

    <!-- Interface selector (hidden for NFLOG stages) -->
    <div v-if="!isNflogStage" class="max-w-md">
      <NeCombobox
        v-model="selectedInterface"
        :options="interfaceOptions"
        :label="t('standalone.packet_capture.form.interface')"
        :placeholder="t('standalone.packet_capture.form.interface_placeholder')"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />
    </div>

    <!-- Quick Filters -->
    <QuickFilterBar @apply="applyQuickFilter" @clear="clearFilter" />

    <!-- Filter fields -->
    <div>
      <h4 class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('standalone.packet_capture.form.filters') }}
      </h4>
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <NeTextInput
          v-model="host"
          :label="t('standalone.packet_capture.form.host')"
          :placeholder="t('standalone.packet_capture.form.host_placeholder')"
        />
        <NeTextInput
          v-model="srcIp"
          :label="t('standalone.packet_capture.form.src_ip')"
          :placeholder="t('standalone.packet_capture.form.src_ip_placeholder')"
        />
        <NeTextInput
          v-model="dstIp"
          :label="t('standalone.packet_capture.form.dst_ip')"
          :placeholder="t('standalone.packet_capture.form.dst_ip_placeholder')"
        />
        <NeTextInput
          v-model="srcPort"
          type="number"
          :label="t('standalone.packet_capture.form.src_port')"
          :placeholder="t('standalone.packet_capture.form.src_port_placeholder')"
        />
        <NeTextInput
          v-model="dstPort"
          type="number"
          :label="t('standalone.packet_capture.form.dst_port')"
          :placeholder="t('standalone.packet_capture.form.dst_port_placeholder')"
        />
        <NeCombobox
          v-model="protocol"
          :options="protocolOptions"
          :label="t('standalone.packet_capture.form.protocol')"
          :placeholder="t('standalone.packet_capture.form.protocol_placeholder')"
          :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optionalLabel="t('common.optional')"
        />
      </div>
    </div>

    <!-- Limits section -->
    <div>
      <h4 class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
        {{ t('standalone.packet_capture.form.limits') }}
      </h4>
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <NeTextInput
          v-model="duration"
          type="number"
          :label="t('standalone.packet_capture.form.duration')"
          :placeholder="t('standalone.packet_capture.form.duration_placeholder')"
        />
        <NeTextInput
          v-model="maxSizeMb"
          type="number"
          :label="t('standalone.packet_capture.form.max_size_mb')"
          :placeholder="t('standalone.packet_capture.form.max_size_mb_placeholder')"
        />
        <NeTextInput
          v-model="maxPackets"
          type="number"
          :label="t('standalone.packet_capture.form.max_packets')"
          :placeholder="t('standalone.packet_capture.form.max_packets_placeholder')"
        />
        <div class="flex items-end pb-1">
          <NeToggle
            v-model="fullPayload"
            :label="t('standalone.packet_capture.form.full_payload')"
            :topLabel="t('standalone.packet_capture.form.snaplen')"
          />
        </div>
      </div>
      <p v-if="fullPayload" class="mt-2 text-xs text-amber-600 dark:text-amber-400">
        {{ t('standalone.packet_capture.form.full_payload_description') }}
      </p>
    </div>

    <!-- Start button -->
    <div class="flex items-center gap-3">
      <NeButton
        kind="primary"
        :disabled="!canStart"
        :loading="isStarting"
        @click="handleStartCapture"
      >
        {{ t('standalone.packet_capture.form.start_capture') }}
      </NeButton>
    </div>
  </div>
</template>

<style scoped>
@reference "@/assets/main.css";
</style>
