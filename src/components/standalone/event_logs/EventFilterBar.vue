<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeDropdownFilter,
  NeTextInput,
  NeButton,
  type FilterOption
} from '@nethesis/vue-components'
import { VueDatePicker } from '@vuepic/vue-datepicker'
import { useThemeStore } from '@/stores/theme'
import { getTimeRange, type EventFilters } from '@/composables/useEventLogs'
import { faXmark, faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const props = defineProps<{
  modelValue: EventFilters
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', filters: EventFilters): void
}>()

const { t } = useI18n()
const theme = useThemeStore()

// Advanced search toggle
const showAdvanced = ref(false)

// Severity filter options
const severityOptions = ref<FilterOption[]>([
  { id: 'any', label: t('common.any') },
  { id: 'emergency', label: t('standalone.event_logs.filters.severity_emergency') },
  { id: 'alert', label: t('standalone.event_logs.filters.severity_alert') },
  { id: 'critical', label: t('standalone.event_logs.filters.severity_critical') },
  { id: 'error', label: t('standalone.event_logs.filters.severity_error') },
  { id: 'warning', label: t('standalone.event_logs.filters.severity_warning') },
  { id: 'notification', label: t('standalone.event_logs.filters.severity_notification') },
  { id: 'information', label: t('standalone.event_logs.filters.severity_information') },
  { id: 'debug', label: t('standalone.event_logs.filters.severity_debug') }
])

// Action filter options
const actionOptions = ref<FilterOption[]>([
  { id: 'any', label: t('common.any') },
  { id: 'accept', label: t('standalone.event_logs.filters.action_accept') },
  { id: 'drop', label: t('standalone.event_logs.filters.action_drop') },
  { id: 'reject', label: t('standalone.event_logs.filters.action_reject') },
  { id: 'allow', label: t('standalone.event_logs.filters.action_allow') },
  { id: 'deny', label: t('standalone.event_logs.filters.action_deny') },
  { id: 'block', label: t('standalone.event_logs.filters.action_block') }
])

// Protocol filter options (protocol names are technical abbreviations, no translation needed)
const protocolOptions = ref<FilterOption[]>([
  { id: 'any', label: t('common.any') },
  { id: 'tcp', label: 'TCP' },
  { id: 'udp', label: 'UDP' },
  { id: 'icmp', label: 'ICMP' },
  { id: 'icmpv6', label: 'ICMPv6' },
  { id: 'gre', label: 'GRE' },
  { id: 'esp', label: 'ESP' },
  { id: 'ah', label: 'AH' },
  { id: 'sctp', label: 'SCTP' }
])

// Local filter state for dropdowns (NeDropdownFilter uses arrays)
const severityFilter = ref<string[]>(['any'])
const actionFilter = ref<string[]>(['any'])
const protocolFilter = ref<string[]>(['any'])

// Local debounced text inputs
const localSourceIp = ref(props.modelValue.source_ip)
const localDestinationIp = ref(props.modelValue.destination_ip)
const localSearch = ref(props.modelValue.search)
const localUsername = ref(props.modelValue.username)
const localInterface = ref(props.modelValue.interface)

// Search input ref for keyboard shortcut focus
const searchInputRef = ref<any>(null)

defineExpose({
  focusSearch() {
    const input = searchInputRef.value?.$el?.querySelector('input') || searchInputRef.value
    input?.focus()
  }
})

// Time range preset tracking
type TimePreset = 'today' | '7days' | '30days' | 'all' | 'custom'
const activePreset = ref<TimePreset>('all')
const showDatePicker = ref(false)
const customDateRange = ref<Date[] | null>(null)

// Debounce timers
let sourceIpTimer: ReturnType<typeof setTimeout> | null = null
let destIpTimer: ReturnType<typeof setTimeout> | null = null
let searchTimer: ReturnType<typeof setTimeout> | null = null
let usernameTimer: ReturnType<typeof setTimeout> | null = null
let interfaceTimer: ReturnType<typeof setTimeout> | null = null

// Check if any filter is active
const hasActiveFilters = computed(() => {
  return (
    props.modelValue.severity !== '' ||
    props.modelValue.action !== '' ||
    props.modelValue.source_ip !== '' ||
    props.modelValue.destination_ip !== '' ||
    props.modelValue.protocol !== '' ||
    props.modelValue.username !== '' ||
    props.modelValue.interface !== '' ||
    props.modelValue.search !== '' ||
    props.modelValue.time_from !== null ||
    props.modelValue.time_to !== null
  )
})

// Count of active advanced filters (for badge)
const advancedFilterCount = computed(() => {
  let count = 0
  if (props.modelValue.protocol) count++
  if (props.modelValue.username) count++
  if (props.modelValue.interface) count++
  if (props.modelValue.time_from !== null) count++
  return count
})

// Active filter chips for display
const activeFilterChips = computed(() => {
  const chips: Array<{ field: string; label: string; value: string }> = []
  const f = props.modelValue
  if (f.severity) chips.push({ field: 'severity', label: t('standalone.event_logs.filters.severity'), value: capitalize(f.severity) })
  if (f.action) chips.push({ field: 'action', label: t('standalone.event_logs.filters.action'), value: capitalize(f.action) })
  if (f.source_ip) chips.push({ field: 'source_ip', label: t('standalone.event_logs.filters.source_ip'), value: f.source_ip })
  if (f.destination_ip) chips.push({ field: 'destination_ip', label: t('standalone.event_logs.filters.destination_ip'), value: f.destination_ip })
  if (f.protocol) chips.push({ field: 'protocol', label: t('standalone.event_logs.filters.protocol'), value: f.protocol.toUpperCase() })
  if (f.username) chips.push({ field: 'username', label: t('standalone.event_logs.filters.username'), value: f.username })
  if (f.interface) chips.push({ field: 'interface', label: t('standalone.event_logs.filters.interface_name'), value: f.interface })
  if (f.search) chips.push({ field: 'search', label: t('standalone.event_logs.filters.search'), value: f.search })
  if (f.time_from !== null) {
    let timeLabel: string = activePreset.value
    if (activePreset.value === 'custom' && customDateRange.value && customDateRange.value.length === 2) {
      const from = customDateRange.value[0]!.toLocaleDateString()
      const to = customDateRange.value[1]!.toLocaleDateString()
      timeLabel = `${from} – ${to}`
    }
    chips.push({ field: 'time_range', label: t('standalone.event_logs.filters.time_range'), value: timeLabel })
  }
  return chips
})

function capitalize(str: string): string {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1)
}

function removeFilterChip(field: string) {
  if (field === 'time_range') {
    activePreset.value = 'all'
    showDatePicker.value = false
    customDateRange.value = null
    emitFilters({ time_from: null, time_to: null })
  } else {
    emitFilters({ [field]: '' })
  }
}

// Emit updated filters
function emitFilters(partial: Partial<EventFilters>) {
  emit('update:modelValue', { ...props.modelValue, ...partial })
}

// Watch severity dropdown (guard: only emit when value actually changed)
watch(severityFilter, (newVal) => {
  const severity = newVal[0] === 'any' ? '' : newVal[0] || ''
  if (severity !== props.modelValue.severity) {
    emitFilters({ severity })
  }
})

// Watch action dropdown (guard: only emit when value actually changed)
watch(actionFilter, (newVal) => {
  const action = newVal[0] === 'any' ? '' : newVal[0] || ''
  if (action !== props.modelValue.action) {
    emitFilters({ action })
  }
})

// Watch protocol dropdown (guard: only emit when value actually changed)
watch(protocolFilter, (newVal) => {
  const protocol = newVal[0] === 'any' ? '' : newVal[0] || ''
  if (protocol !== props.modelValue.protocol) {
    emitFilters({ protocol })
  }
})

// Debounced source IP
watch(localSourceIp, (newVal) => {
  if (sourceIpTimer) clearTimeout(sourceIpTimer)
  sourceIpTimer = setTimeout(() => {
    emitFilters({ source_ip: newVal })
  }, 500)
})

// Debounced destination IP
watch(localDestinationIp, (newVal) => {
  if (destIpTimer) clearTimeout(destIpTimer)
  destIpTimer = setTimeout(() => {
    emitFilters({ destination_ip: newVal })
  }, 500)
})

// Debounced search
watch(localSearch, (newVal) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    emitFilters({ search: newVal })
  }, 500)
})

// Debounced username
watch(localUsername, (newVal) => {
  if (usernameTimer) clearTimeout(usernameTimer)
  usernameTimer = setTimeout(() => {
    emitFilters({ username: newVal })
  }, 500)
})

// Debounced interface
watch(localInterface, (newVal) => {
  if (interfaceTimer) clearTimeout(interfaceTimer)
  interfaceTimer = setTimeout(() => {
    emitFilters({ interface: newVal })
  }, 500)
})

// Sync local state when modelValue changes externally (e.g., clear filters)
// Guards prevent creating new array refs when content hasn't changed, breaking watcher loops
watch(
  () => props.modelValue,
  (newFilters) => {
    const expectedSeverity = newFilters.severity === '' ? 'any' : newFilters.severity
    if (severityFilter.value[0] !== expectedSeverity) {
      severityFilter.value = [expectedSeverity]
    }
    const expectedAction = newFilters.action === '' ? 'any' : newFilters.action
    if (actionFilter.value[0] !== expectedAction) {
      actionFilter.value = [expectedAction]
    }
    const expectedProtocol = newFilters.protocol === '' ? 'any' : newFilters.protocol
    if (protocolFilter.value[0] !== expectedProtocol) {
      protocolFilter.value = [expectedProtocol]
    }
    if (newFilters.source_ip !== localSourceIp.value) {
      localSourceIp.value = newFilters.source_ip
    }
    if (newFilters.destination_ip !== localDestinationIp.value) {
      localDestinationIp.value = newFilters.destination_ip
    }
    if (newFilters.username !== localUsername.value) {
      localUsername.value = newFilters.username
    }
    if (newFilters.interface !== localInterface.value) {
      localInterface.value = newFilters.interface
    }
    if (newFilters.search !== localSearch.value) {
      localSearch.value = newFilters.search
    }
    if (newFilters.time_from === null && newFilters.time_to === null) {
      if (activePreset.value !== 'all') {
        activePreset.value = 'all'
        showDatePicker.value = false
        customDateRange.value = null
      }
    }
  },
  { deep: true }
)

// Time range preset handler
function setTimePreset(preset: TimePreset) {
  activePreset.value = preset

  if (preset === 'custom') {
    showDatePicker.value = true
    return
  }

  showDatePicker.value = false
  customDateRange.value = null

  const range = getTimeRange(preset)
  if (range) {
    emitFilters({ time_from: range.time_from, time_to: range.time_to })
  } else {
    emitFilters({ time_from: null, time_to: null })
  }
}

// Custom date range handler
function handleCustomDateChange(value: Date[] | null) {
  if (value && value.length === 2) {
    const timeFrom = Math.floor(value[0]!.getTime() / 1000)
    const timeTo = Math.floor(value[1]!.getTime() / 1000)
    emitFilters({ time_from: timeFrom, time_to: timeTo })
  }
}

// Cleanup debounce timers on unmount to prevent memory leaks
onUnmounted(() => {
  if (sourceIpTimer) clearTimeout(sourceIpTimer)
  if (destIpTimer) clearTimeout(destIpTimer)
  if (searchTimer) clearTimeout(searchTimer)
  if (usernameTimer) clearTimeout(usernameTimer)
  if (interfaceTimer) clearTimeout(interfaceTimer)
})

// Clear all filters
function clearFilters() {
  localSourceIp.value = ''
  localDestinationIp.value = ''
  localSearch.value = ''
  localUsername.value = ''
  localInterface.value = ''
  severityFilter.value = ['any']
  actionFilter.value = ['any']
  protocolFilter.value = ['any']
  activePreset.value = 'all'
  showDatePicker.value = false
  customDateRange.value = null
  emit('update:modelValue', {
    category: props.modelValue.category,
    severity: '',
    action: '',
    search: '',
    source_ip: '',
    destination_ip: '',
    protocol: '',
    username: '',
    interface: '',
    time_from: null,
    time_to: null
  })
}
</script>

<template>
  <div class="space-y-2">
    <!-- Row 1: Compact inline filter bar -->
    <div class="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200/80 bg-gray-50/70 px-3 py-2 dark:border-gray-700/60 dark:bg-gray-900/50">
      <!-- Severity dropdown -->
      <NeDropdownFilter
        v-model="severityFilter"
        :label="t('standalone.event_logs.filters.severity')"
        :options="severityOptions"
        kind="radio"
        :clear-filter-label="t('ne_dropdown_filter.clear_filter')"
        :clear-search-label="t('ne_dropdown_filter.clear_search')"
        :open-menu-aria-label="t('ne_dropdown_filter.open_filter')"
        :no-options-label="t('ne_dropdown_filter.no_options')"
        :more-options-hidden-label="t('ne_dropdown_filter.more_options_hidden')"
      />

      <!-- Action dropdown -->
      <NeDropdownFilter
        v-model="actionFilter"
        :label="t('standalone.event_logs.filters.action')"
        :options="actionOptions"
        kind="radio"
        :clear-filter-label="t('ne_dropdown_filter.clear_filter')"
        :clear-search-label="t('ne_dropdown_filter.clear_search')"
        :open-menu-aria-label="t('ne_dropdown_filter.open_filter')"
        :no-options-label="t('ne_dropdown_filter.no_options')"
        :more-options-hidden-label="t('ne_dropdown_filter.more_options_hidden')"
      />

      <!-- Source IP -->
      <NeTextInput
        v-model.trim="localSourceIp"
        :placeholder="t('standalone.event_logs.filters.source_ip')"
        size="sm"
        class="w-32"
      />

      <!-- Destination IP -->
      <NeTextInput
        v-model.trim="localDestinationIp"
        :placeholder="t('standalone.event_logs.filters.destination_ip')"
        size="sm"
        class="w-32"
      />

      <!-- Search -->
      <NeTextInput
        ref="searchInputRef"
        v-model.trim="localSearch"
        :placeholder="t('standalone.event_logs.filters.search')"
        is-search
        size="sm"
        class="w-40"
      />

      <!-- Advanced toggle button -->
      <NeButton
        kind="tertiary"
        size="sm"
        @click="showAdvanced = !showAdvanced"
      >
        <template #prefix>
          <FontAwesomeIcon :icon="showAdvanced ? faChevronUp : faChevronDown" class="h-3 w-3" aria-hidden="true" />
        </template>
        {{ t('standalone.event_logs.filters.advanced') }}
        <span
          v-if="advancedFilterCount > 0"
          class="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white"
        >
          {{ advancedFilterCount }}
        </span>
      </NeButton>

      <!-- Clear button -->
      <NeButton
        v-if="hasActiveFilters"
        kind="tertiary"
        size="sm"
        @click="clearFilters"
      >
        {{ t('standalone.event_logs.filters.clear_filters') }}
      </NeButton>
    </div>

    <!-- Row 2: Advanced filters (collapsible) -->
    <div
      v-if="showAdvanced"
      class="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200/80 bg-gray-50/70 px-3 py-2 dark:border-gray-700/60 dark:bg-gray-900/50"
    >
      <!-- Protocol dropdown -->
      <NeDropdownFilter
        v-model="protocolFilter"
        :label="t('standalone.event_logs.filters.protocol')"
        :options="protocolOptions"
        kind="radio"
        :clear-filter-label="t('ne_dropdown_filter.clear_filter')"
        :clear-search-label="t('ne_dropdown_filter.clear_search')"
        :open-menu-aria-label="t('ne_dropdown_filter.open_filter')"
        :no-options-label="t('ne_dropdown_filter.no_options')"
        :more-options-hidden-label="t('ne_dropdown_filter.more_options_hidden')"
      />

      <!-- Username -->
      <NeTextInput
        v-model.trim="localUsername"
        :placeholder="t('standalone.event_logs.filters.username')"
        size="sm"
        class="w-32"
      />

      <!-- Interface -->
      <NeTextInput
        v-model.trim="localInterface"
        :placeholder="t('standalone.event_logs.filters.interface_name')"
        size="sm"
        class="w-32"
      />

      <!-- Time range presets -->
      <span class="ml-2 text-xs text-gray-500 dark:text-gray-400">
        {{ t('standalone.event_logs.filters.time_range') }}:
      </span>

      <NeButton
        :kind="activePreset === 'today' ? 'primary' : 'tertiary'"
        size="xs"
        @click="setTimePreset('today')"
      >
        {{ t('standalone.event_logs.filters.today') }}
      </NeButton>

      <NeButton
        :kind="activePreset === '7days' ? 'primary' : 'tertiary'"
        size="xs"
        @click="setTimePreset('7days')"
      >
        {{ t('standalone.event_logs.filters.last_7_days') }}
      </NeButton>

      <NeButton
        :kind="activePreset === '30days' ? 'primary' : 'tertiary'"
        size="xs"
        @click="setTimePreset('30days')"
      >
        {{ t('standalone.event_logs.filters.last_30_days') }}
      </NeButton>

      <NeButton
        :kind="activePreset === 'all' ? 'primary' : 'tertiary'"
        size="xs"
        @click="setTimePreset('all')"
      >
        {{ t('standalone.event_logs.filters.all_time') }}
      </NeButton>

      <NeButton
        :kind="activePreset === 'custom' ? 'primary' : 'tertiary'"
        size="xs"
        @click="setTimePreset('custom')"
      >
        {{ t('standalone.event_logs.filters.custom') }}
      </NeButton>

      <!-- Custom date range picker -->
      <div v-if="showDatePicker" class="ml-1">
        <VueDatePicker
          v-model="customDateRange"
          range
          :dark="!theme.isLight"
          :clearable="true"
          :enable-time-picker="false"
          :max-date="new Date()"
          auto-apply
          @update:model-value="handleCustomDateChange"
        />
      </div>
    </div>

    <!-- Row 3: Active filter chips (conditional) -->
    <div
      v-if="activeFilterChips.length > 0"
      class="flex flex-wrap items-center gap-2 px-1"
    >
      <span class="text-xs text-gray-500 dark:text-gray-400">
        {{ t('standalone.event_logs.filters.active_filters') }}:
      </span>

      <div
        v-for="chip in activeFilterChips"
        :key="chip.field"
        class="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
      >
        <span class="text-gray-500 dark:text-gray-400">{{ chip.label }}:</span>
        <span>{{ chip.value }}</span>
        <button
          type="button"
          class="ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full hover:bg-primary-200 dark:hover:bg-primary-800"
          @click="removeFilterChip(chip.field)"
        >
          <FontAwesomeIcon :icon="faXmark" class="h-2 w-2" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>
