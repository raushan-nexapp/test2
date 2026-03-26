<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationsStore } from '@/stores/notifications'
import { useNsBonding } from '@/composables/useNsBonding'
import { DSCP_MARK_OPTIONS, QOS_TEMPLATES } from '@/constants/nsBonding'
import {
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeSideDrawer,
  NeTextInput,
  NeCombobox,
  NeToggle,
  type NeComboboxOption
} from '@nethesis/vue-components'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const {
  listSteeringPolicies,
  addSteeringPolicy,
  editSteeringPolicy,
  deleteSteeringPolicy,
  listPathMonitors,
  listMembers,
  applyQosTemplate,
  listDiscoveredApps,
  listDpiCategories
} = useNsBonding()

// State
const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const error = ref({ title: '', description: '' })
const policies = ref<any[]>([])
const pathMonitorOptions = ref<NeComboboxOption[]>([])
const dpiAppOptions = ref<NeComboboxOption[]>([])
const dpiCategoryOptions = ref<NeComboboxOption[]>([])
const memberOptions = ref<NeComboboxOption[]>([])

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const editingName = ref('')

// Delete confirmation
const showDeleteConfirm = ref(false)
const deletingName = ref('')

// Template state
const showTemplateModal = ref(false)
const applyingTemplate = ref(false)

// Form fields
const formName = ref('')
const formEnabled = ref(true)
const formPriority = ref('100')
const formStrategy = ref('best-quality')
const formAction = ref('tunnel')
const formSrcIp = ref('')
const formDstIp = ref('')
const formSrcPort = ref('')
const formDstPort = ref('')
const formProtocol = ref('')
const formDpiApp = ref('')
const formTrafficClass = ref('')
const formDscpMark = ref('')
const formDscpMatch = ref('')
const formDpiCategory = ref('')
const formPathMonitor = ref('')
const formTierId = ref('')
const formPathPreference = ref<NeComboboxOption[]>([{ id: 'overlay', label: 'overlay' }])
const formBreakoutWan = ref('')
const formHoldDownTime = ref('')
const formLinkCostFactor = ref('')
const formMinTrustLevel = ref('any')
const formDuplicate = ref(false)
const formFec = ref(false)
const formSlaLatencyMax = ref('')
const formSlaJitterMax = ref('')
const formSlaLossMax = ref('')
const formSlaMosMin = ref('')
const formSpilloverThreshold = ref('')
const formVolumeWeights = ref('')

// Auto-update path preference when action changes
watch(formAction, (newAction) => {
  const defaultPath = newAction === 'breakout' ? 'underlay' : 'overlay'
  formPathPreference.value = [{ id: defaultPath, label: defaultPath }]
})

// Show strategy-specific fields
const showPathPreference = computed(() =>
  ['manual', 'bonded', 'priority', 'spillover'].includes(formStrategy.value)
)
const showSpilloverThreshold = computed(() => formStrategy.value === 'spillover')
const showVolumeWeights = computed(() => formStrategy.value === 'volume')

// Validation
const errorBag = ref<Record<string, string>>({})

const strategyOptions: NeComboboxOption[] = [
  { id: 'best-quality', label: 'Best Quality' },
  { id: 'lowest-cost', label: 'Lowest Cost' },
  { id: 'manual', label: 'Manual' },
  { id: 'priority', label: 'Priority' },
  { id: 'load-balance', label: 'Load Balance' },
  { id: 'bonded', label: 'Bonded' },
  { id: 'volume', label: 'Volume (Weighted)' },
  { id: 'spillover', label: 'Spillover' },
  { id: 'session-hash', label: 'Session Hash' }
]

const actionOptions: NeComboboxOption[] = [
  { id: 'tunnel', label: 'Tunnel' },
  { id: 'breakout', label: 'Breakout' },
  { id: 'auto', label: 'Auto' },
  { id: 'drop', label: 'Drop' }
]

const protocolOptions: NeComboboxOption[] = [
  { id: '', label: 'Any' },
  { id: 'tcp', label: 'TCP' },
  { id: 'udp', label: 'UDP' },
  { id: 'icmp', label: 'ICMP' }
]

const trafficClassOptions: NeComboboxOption[] = [
  { id: '', label: 'None' },
  { id: 'voice', label: 'Voice' },
  { id: 'video', label: 'Video' },
  { id: 'interactive', label: 'Interactive' },
  { id: 'besteffort', label: 'Best Effort' },
  { id: 'bulk', label: 'Bulk' },
  { id: 'management', label: 'Management' }
]

const pathPreferenceOptions: NeComboboxOption[] = [
  { id: 'overlay', label: 'overlay' },
  { id: 'underlay', label: 'underlay' }
]

const tierIdOptions: NeComboboxOption[] = [
  { id: '', label: 'None' },
  ...Array.from({ length: 9 }, (_, i) => ({
    id: String(i + 1),
    label: `Tier ${i + 1}`
  }))
]

const trustLevelOptions: NeComboboxOption[] = [
  { id: 'any', label: 'Any (Default)' },
  { id: 'authenticated', label: 'Authenticated' },
  { id: 'encrypted', label: 'Encrypted' }
]

const dscpMatchOptions: NeComboboxOption[] = [
  { id: '', label: 'None (match all)' },
  { id: 'EF', label: 'EF (Voice)' },
  { id: 'AF41', label: 'AF41 (Video)' },
  { id: 'AF31', label: 'AF31 (Streaming)' },
  { id: 'AF21', label: 'AF21 (Transactional)' },
  { id: 'AF11', label: 'AF11 (Bulk)' },
  { id: 'CS6', label: 'CS6 (Network Control)' },
  { id: 'CS0', label: 'CS0 (Best Effort)' },
  { id: 'LE', label: 'LE (Scavenger)' }
]

function strategyBadgeClass(strategy: string): string {
  switch (strategy) {
    case 'best-quality':
      return 'rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900 dark:text-green-300'
    case 'lowest-cost':
      return 'rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900 dark:text-blue-300'
    case 'bonded':
      return 'rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-800 dark:bg-purple-900 dark:text-purple-300'
    case 'load-balance':
      return 'rounded-full bg-cyan-100 px-2.5 py-0.5 text-xs font-medium text-cyan-800 dark:bg-cyan-900 dark:text-cyan-300'
    default:
      return 'rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-800 dark:bg-gray-700 dark:text-gray-300'
  }
}

function actionBadgeClass(action: string): string {
  switch (action) {
    case 'tunnel':
      return 'rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-800 dark:bg-indigo-900 dark:text-indigo-300'
    case 'breakout':
      return 'rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-300'
    case 'drop':
      return 'rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900 dark:text-red-300'
    default:
      return 'rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-800 dark:bg-gray-700 dark:text-gray-300'
  }
}

function trafficMatchSummary(policy: any): string {
  const parts: string[] = []
  if (policy.src_ip) parts.push(`src=${policy.src_ip}`)
  if (policy.dst_ip) parts.push(`dst=${policy.dst_ip}`)
  if (policy.protocol) parts.push(`proto=${policy.protocol}`)
  if (policy.src_port) parts.push(`sport=${policy.src_port}`)
  if (policy.dst_port) parts.push(`dport=${policy.dst_port}`)
  if (policy.dpi_app) parts.push(`app=${policy.dpi_app}`)
  if (policy.dpi_category) parts.push(`cat=${policy.dpi_category}`)
  if (policy.dscp_mark) parts.push(`dscp=${policy.dscp_mark}`)
  if (policy.dscp_match) parts.push(`match-dscp=${policy.dscp_match}`)
  if (policy.traffic_class) parts.push(`class=${policy.traffic_class}`)
  if (policy.breakout_wan) parts.push(`wan=${policy.breakout_wan}`)
  if (policy.duplicate === '1') parts.push('dup')
  if (policy.fec === '1') parts.push('fec')
  return parts.length > 0 ? parts.join(', ') : 'any'
}

async function fetchData() {
  try {
    loading.value = true
    error.value = { title: '', description: '' }

    const [policiesResp, monitorsResp, dpiResp, catResp, membersResp] = await Promise.all([
      listSteeringPolicies(),
      listPathMonitors(),
      listDiscoveredApps('', '', 200),
      listDpiCategories(),
      listMembers()
    ])

    if (policiesResp.error) {
      error.value = {
        title: t('Error loading steering policies'),
        description:
          typeof policiesResp.error === 'string'
            ? policiesResp.error
            : JSON.stringify(policiesResp.error)
      }
    } else {
      const result = policiesResp.result ?? []
      policies.value = Array.isArray(result) ? result : []
    }

    if (!monitorsResp.error) {
      const monitorsResult = monitorsResp.result ?? []
      const monitors = Array.isArray(monitorsResult) ? monitorsResult : []
      pathMonitorOptions.value = [
        { id: '', label: 'None' },
        ...monitors.map((m: any) => ({ id: m.name, label: m.name }))
      ]
    }

    if (!dpiResp.error && dpiResp.result) {
      const apps = (dpiResp.result as any)?.apps ?? []
      dpiAppOptions.value = [
        { id: '', label: 'None' },
        ...apps.map((a: any) => ({
          id: a.app_tag || a.app_name,
          label: `${a.app_name || a.app_tag}${a.category ? ` (${a.category})` : ''}`
        }))
      ]
    }

    if (!catResp.error && catResp.result) {
      const cats = (catResp.result as any)?.categories ?? []
      dpiCategoryOptions.value = [
        { id: '', label: 'None' },
        ...cats.map((c: string) => ({ id: c, label: c }))
      ]
    }

    if (!membersResp.error && membersResp.result) {
      const members = Array.isArray(membersResp.result) ? membersResp.result : []
      memberOptions.value = [
        { id: '', label: 'Auto (any WAN)' },
        ...members.map((m: any) => ({
          id: m.name,
          label: `${m.name} (${m.interface})`
        }))
      ]
    }
  } catch (err: any) {
    error.value = {
      title: t('Error loading steering policies'),
      description: err.toString()
    }
  } finally {
    loading.value = false
  }
}

function openAddDrawer() {
  isEditing.value = false
  editingName.value = ''
  resetForm()
  showDrawer.value = true
}

function openEditDrawer(policy: any) {
  isEditing.value = true
  editingName.value = policy.name

  formName.value = policy.name
  formEnabled.value = policy.enabled !== '0'
  formPriority.value = policy.priority || '100'
  formStrategy.value = policy.strategy || 'best-quality'
  formAction.value = policy.action || 'tunnel'
  formSrcIp.value = policy.src_ip || ''
  formDstIp.value = policy.dst_ip || ''
  formSrcPort.value = policy.src_port || ''
  formDstPort.value = policy.dst_port || ''
  formProtocol.value = policy.protocol || ''
  formDpiApp.value = policy.dpi_app || ''
  formTrafficClass.value = policy.traffic_class || ''
  formDscpMark.value = policy.dscp_mark || ''
  formDscpMatch.value = policy.dscp_match || ''
  formDpiCategory.value = policy.dpi_category || ''
  formPathMonitor.value = policy.path_monitor || ''
  formTierId.value = policy.tier_id || ''
  formBreakoutWan.value = policy.breakout_wan || ''
  formHoldDownTime.value = policy.hold_down_time || ''
  formLinkCostFactor.value = policy.link_cost_factor || ''
  formMinTrustLevel.value = policy.min_trust_level || 'any'
  formDuplicate.value = policy.duplicate === '1'
  formFec.value = policy.fec === '1'
  formSlaLatencyMax.value = policy.sla_latency_max || ''
  formSlaJitterMax.value = policy.sla_jitter_max || ''
  formSlaLossMax.value = policy.sla_loss_max || ''
  formSlaMosMin.value = policy.sla_mos_min || ''
  formSpilloverThreshold.value = policy.spillover_threshold || ''
  const vw = policy.volume_weights || []
  formVolumeWeights.value = (Array.isArray(vw) ? vw : []).join(', ')

  const pp = policy.path_preference || []
  formPathPreference.value = (Array.isArray(pp) ? pp : [pp])
    .filter((v: string) => v)
    .map((v: string) => ({ id: v, label: v }))
  if (formPathPreference.value.length === 0) {
    // Default based on action: breakout policies use underlay, tunnel policies use overlay
    const defaultPath = (policy.action === 'breakout') ? 'underlay' : 'overlay'
    formPathPreference.value = [{ id: defaultPath, label: defaultPath }]
  }

  showDrawer.value = true
}

function resetForm() {
  formName.value = ''
  formEnabled.value = true
  formPriority.value = '100'
  formStrategy.value = 'best-quality'
  formAction.value = 'tunnel'
  formSrcIp.value = ''
  formDstIp.value = ''
  formSrcPort.value = ''
  formDstPort.value = ''
  formProtocol.value = ''
  formDpiApp.value = ''
  formTrafficClass.value = ''
  formDscpMark.value = ''
  formDscpMatch.value = ''
  formDpiCategory.value = ''
  formPathMonitor.value = ''
  formTierId.value = ''
  formPathPreference.value = [{ id: 'overlay', label: 'overlay' }]
  formBreakoutWan.value = ''
  formHoldDownTime.value = ''
  formLinkCostFactor.value = ''
  formMinTrustLevel.value = 'any'
  formDuplicate.value = false
  formFec.value = false
  formSlaLatencyMax.value = ''
  formSlaJitterMax.value = ''
  formSlaLossMax.value = ''
  formSlaMosMin.value = ''
  formSpilloverThreshold.value = ''
  formVolumeWeights.value = ''
  errorBag.value = {}
}

function validate(): boolean {
  errorBag.value = {}

  if (!formName.value.trim()) {
    errorBag.value.name = t('Name is required')
  } else if (!/^[a-zA-Z0-9_]+$/.test(formName.value)) {
    errorBag.value.name = t('Name must contain only letters, numbers, and underscores')
  }

  const priority = parseInt(formPriority.value)
  if (isNaN(priority) || priority < 1 || priority > 999) {
    errorBag.value.priority = t('Priority must be between 1 and 999')
  }

  if (!formStrategy.value) {
    errorBag.value.strategy = t('Strategy is required')
  }

  if (showPathPreference.value && formPathPreference.value.length === 0 && formAction.value !== 'breakout') {
    errorBag.value.path_preference = t('At least one path preference is required')
  }

  if (showSpilloverThreshold.value && !formSpilloverThreshold.value) {
    errorBag.value.spillover_threshold = t('Spillover threshold (Mbps) is required')
  }

  return Object.keys(errorBag.value).length === 0
}

async function savePolicy() {
  if (!validate()) return

  saving.value = true
  error.value = { title: '', description: '' }

  const data: Record<string, any> = {
    enabled: formEnabled.value ? '1' : '0',
    priority: formPriority.value,
    strategy: formStrategy.value,
    action: formAction.value,
    path_preference: formPathPreference.value.map((p) => p.id)
  }

  // Optional traffic matchers
  if (formSrcIp.value) data.src_ip = formSrcIp.value
  if (formDstIp.value) data.dst_ip = formDstIp.value
  if (formSrcPort.value) data.src_port = formSrcPort.value
  if (formDstPort.value) data.dst_port = formDstPort.value
  if (formProtocol.value) data.protocol = formProtocol.value
  if (formDpiApp.value) data.dpi_app = formDpiApp.value
  if (formDpiCategory.value) data.dpi_category = formDpiCategory.value
  if (formTrafficClass.value) data.traffic_class = formTrafficClass.value
  if (formDscpMark.value) data.dscp_mark = formDscpMark.value
  if (formDscpMatch.value) data.dscp_match = formDscpMatch.value
  if (formPathMonitor.value) data.path_monitor = formPathMonitor.value
  if (formTierId.value) data.tier_id = formTierId.value
  if (formBreakoutWan.value) data.breakout_wan = formBreakoutWan.value
  if (formHoldDownTime.value) data.hold_down_time = formHoldDownTime.value
  if (formLinkCostFactor.value) data.link_cost_factor = formLinkCostFactor.value
  if (formMinTrustLevel.value && formMinTrustLevel.value !== 'any') data.min_trust_level = formMinTrustLevel.value

  // Boolean fields
  data.duplicate = formDuplicate.value ? '1' : '0'
  data.fec = formFec.value ? '1' : '0'

  // SLA override fields
  if (formSlaLatencyMax.value) data.sla_latency_max = formSlaLatencyMax.value
  if (formSlaJitterMax.value) data.sla_jitter_max = formSlaJitterMax.value
  if (formSlaLossMax.value) data.sla_loss_max = formSlaLossMax.value
  if (formSlaMosMin.value) data.sla_mos_min = formSlaMosMin.value

  // Strategy-specific fields
  if (formSpilloverThreshold.value) data.spillover_threshold = formSpilloverThreshold.value
  if (formVolumeWeights.value) {
    data.volume_weights = formVolumeWeights.value.split(',').map((s: string) => s.trim()).filter((s: string) => s)
  }

  try {
    const response = isEditing.value
      ? await editSteeringPolicy(editingName.value, data)
      : await addSteeringPolicy(formName.value, data)

    // NethSecurity validation errors come as response.validation, not response.error
    const validation = (response as any)?.validation
    if (validation) {
      const validationErrors = validation.errors || (Array.isArray(validation) ? validation : [])
      for (const ve of validationErrors) {
        if (ve.parameter) errorBag.value[ve.parameter] = ve.message
      }
      error.value = {
        title: t('Validation failed'),
        description: t('Please fix the highlighted fields')
      }
    } else if (response.error) {
      error.value = {
        title: isEditing.value
          ? t('Error updating steering policy')
          : t('Error creating steering policy'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: isEditing.value
          ? t('Steering policy updated successfully')
          : t('Steering policy created successfully'),
        kind: 'success'
      })
      showDrawer.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error saving steering policy'),
      description: err.toString()
    }
  } finally {
    saving.value = false
  }
}

function confirmDelete(name: string) {
  deletingName.value = name
  showDeleteConfirm.value = true
}

async function handleDelete() {
  deleting.value = true
  error.value = { title: '', description: '' }

  try {
    const response = await deleteSteeringPolicy(deletingName.value)
    if (response.error) {
      error.value = {
        title: t('Error deleting steering policy'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: t('Steering policy deleted successfully'),
        kind: 'success'
      })
      showDeleteConfirm.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error deleting steering policy'),
      description: err.toString()
    }
  } finally {
    deleting.value = false
  }
}

function closeDrawer() {
  if (!saving.value) {
    showDrawer.value = false
    errorBag.value = {}
  }
}

async function applyTemplate(template: (typeof QOS_TEMPLATES)[number]) {
  applyingTemplate.value = true
  error.value = { title: '', description: '' }
  try {
    const res = await applyQosTemplate(template.id, template.policies)
    if (res.error) {
      error.value = {
        title: t('Error applying template'),
        description: typeof res.error === 'string' ? res.error : JSON.stringify(res.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: t('Template "{name}" applied successfully', { name: template.label }),
        kind: 'success'
      })
      showTemplateModal.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error applying template'),
      description: err.toString()
    }
  } finally {
    applyingTemplate.value = false
  }
}

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="flex flex-col gap-y-6">
    <NeInlineNotification
      v-if="error.title"
      kind="error"
      :title="error.title"
      :description="error.description"
    />

    <NeSkeleton v-if="loading" :lines="8" size="lg" />

    <template v-else>
      <div class="flex items-center justify-between">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{
            t(
              'Policies are matched in priority order (lowest number first). Specify traffic matchers and preferred paths for each policy.'
            )
          }}
        </p>
        <div class="flex gap-3">
          <NeButton kind="secondary" @click="showTemplateModal = !showTemplateModal">
            <template #prefix>
              <font-awesome-icon
                :icon="['fas', 'wand-magic-sparkles']"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </template>
            {{ t('Apply Template') }}
          </NeButton>
          <NeButton kind="primary" @click="openAddDrawer">
            <template #prefix>
              <font-awesome-icon
                :icon="['fas', 'circle-plus']"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </template>
            {{ t('Add Steering Policy') }}
          </NeButton>
        </div>
      </div>

      <!-- Template Cards -->
      <div
        v-if="showTemplateModal"
        class="rounded-lg border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-800 dark:bg-indigo-950"
      >
        <div class="mb-3 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ t('QoS Templates') }}
          </h4>
          <NeButton kind="tertiary" size="sm" @click="showTemplateModal = false">
            <font-awesome-icon :icon="['fas', 'xmark']" class="h-4 w-4" aria-hidden="true" />
          </NeButton>
        </div>
        <p class="mb-4 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Apply a pre-built set of steering policies. Existing template policies will be replaced.') }}
        </p>
        <div class="grid gap-3 sm:grid-cols-3">
          <div
            v-for="tpl in QOS_TEMPLATES"
            :key="tpl.id"
            class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
          >
            <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ tpl.label }}</h5>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ tpl.description }}</p>
            <ul class="mt-2 space-y-1">
              <li
                v-for="p in tpl.policies"
                :key="p.name"
                class="text-xs text-gray-600 dark:text-gray-300"
              >
                <span class="font-mono">{{ p.name }}</span>
                <span v-if="p.dscp_mark" class="ml-1 text-indigo-600 dark:text-indigo-400">
                  DSCP={{ p.dscp_mark }}
                </span>
              </li>
            </ul>
            <NeButton
              kind="secondary"
              size="sm"
              class="mt-3 w-full"
              :disabled="applyingTemplate"
              :loading="applyingTemplate"
              @click="applyTemplate(tpl)"
            >
              {{ t('Apply') }}
            </NeButton>
          </div>
        </div>
      </div>

      <div v-if="policies.length === 0" class="py-8 text-center">
        <font-awesome-icon
          :icon="['fas', 'route']"
          class="mb-3 h-12 w-12 text-gray-300 dark:text-gray-600"
          aria-hidden="true"
        />
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ t('No steering policies configured. Click "Add Steering Policy" to create one.') }}
        </p>
      </div>

      <NeTable v-else cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>{{ t('Priority') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Strategy') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Action') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Traffic Match') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Enabled') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="policy in policies" :key="policy.name">
            <NeTableCell :data-label="t('Priority')">
              <span class="font-mono text-sm font-bold">{{ policy.priority || '-' }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Name')">
              <span class="font-medium">{{ policy.name }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Strategy')">
              <span :class="strategyBadgeClass(policy.strategy || '')">
                {{ policy.strategy || 'default' }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="t('Action')">
              <span :class="actionBadgeClass(policy.action || 'tunnel')">
                {{ policy.action || 'tunnel' }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="t('Traffic Match')">
              <span class="text-xs text-gray-600 dark:text-gray-400">
                {{ trafficMatchSummary(policy) }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="t('Enabled')">
              <font-awesome-icon
                :icon="['fas', policy.enabled !== '0' ? 'circle-check' : 'circle-xmark']"
                :class="[
                  'h-5 w-5',
                  policy.enabled !== '0'
                    ? 'text-green-600 dark:text-green-400'
                    : 'text-gray-400'
                ]"
                aria-hidden="true"
              />
            </NeTableCell>
            <NeTableCell :data-label="t('Actions')">
              <div class="flex gap-2">
                <NeButton kind="tertiary" size="lg" :disabled="deleting" @click="openEditDrawer(policy)">
                  <template #prefix>
                    <font-awesome-icon
                      :icon="['fas', 'pen-to-square']"
                      class="h-4 w-4"
                      aria-hidden="true"
                    />
                  </template>
                  {{ t('common.edit') }}
                </NeButton>
                <NeButton kind="tertiary" size="lg" :disabled="deleting" @click="confirmDelete(policy.name)">
                  <template #prefix>
                    <font-awesome-icon
                      :icon="['fas', 'trash']"
                      class="h-4 w-4"
                      aria-hidden="true"
                    />
                  </template>
                  {{ t('common.delete') }}
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </template>

    <!-- Delete confirmation inline -->
    <NeInlineNotification
      v-if="showDeleteConfirm"
      kind="warning"
      :title="t('Confirm deletion')"
      :description="
        t('Are you sure you want to delete steering policy') + ' \'' + deletingName + '\'?'
      "
    >
      <template #details>
        <div class="mt-3 flex gap-2">
          <NeButton
            kind="danger"
            size="sm"
            :loading="deleting"
            :disabled="deleting"
            @click="handleDelete"
          >
            {{ t('common.delete') }}
          </NeButton>
          <NeButton
            kind="tertiary"
            size="sm"
            :disabled="deleting"
            @click="showDeleteConfirm = false"
          >
            {{ t('common.cancel') }}
          </NeButton>
        </div>
      </template>
    </NeInlineNotification>

    <!-- Add/Edit Drawer -->
    <NeSideDrawer
      :is-shown="showDrawer"
      :close-aria-label="t('common.shell.close_side_drawer')"
      :title="isEditing ? t('Edit Steering Policy') : t('Add Steering Policy')"
      @close="closeDrawer"
    >
      <NeInlineNotification
        v-if="error.title && showDrawer"
        :title="error.title"
        :description="error.description"
        class="mb-6"
        kind="error"
      />
      <div class="flex flex-col gap-y-6">
        <!-- Basic settings -->
        <NeTextInput
          v-model="formName"
          :label="t('Name')"
          :placeholder="t('e.g. policy_voip')"
          :disabled="isEditing"
          :invalid-message="errorBag.name"
        />

        <NeToggle
          v-model="formEnabled"
          :top-label="t('Status')"
          :label="formEnabled ? t('Enabled') : t('Disabled')"
        />

        <NeTextInput
          v-model="formPriority"
          type="number"
          :label="t('Priority (1-999, lower = higher priority)')"
          :placeholder="t('e.g. 100')"
          :invalid-message="errorBag.priority"
        />

        <NeCombobox
          v-model="formStrategy"
          :options="strategyOptions"
          :label="t('Strategy')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
          :invalid-message="errorBag.strategy"
        />

        <NeCombobox
          v-model="formAction"
          :options="actionOptions"
          :label="t('Action')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <NeCombobox
          v-if="showPathPreference"
          v-model="formPathPreference"
          multiple
          :options="pathPreferenceOptions"
          :label="t('Path Preference')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
          :invalid-message="errorBag.path_preference"
        />

        <!-- Spillover threshold (only for spillover strategy) -->
        <NeTextInput
          v-if="showSpilloverThreshold"
          v-model="formSpilloverThreshold"
          :label="t('Spillover Threshold (Mbps)')"
          :helper-text="t('Traffic overflows to next link when primary exceeds this bandwidth')"
          type="number"
          :invalid-message="errorBag.spillover_threshold"
        />

        <!-- Volume weights (only for volume strategy) -->
        <NeTextInput
          v-if="showVolumeWeights"
          v-model="formVolumeWeights"
          :label="t('Volume Weights')"
          :helper-text="t('Comma-separated member:weight pairs, e.g. wan1:70, wan2:30')"
          :invalid-message="errorBag.volume_weights"
        />

        <!-- Traffic matching section -->
        <hr />
        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('Traffic Matching (optional)') }}
        </p>

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model="formSrcIp"
            :label="t('Source IP/CIDR')"
            :placeholder="t('e.g. 192.168.1.0/24')"
          />

          <NeTextInput
            v-model="formDstIp"
            :label="t('Destination IP/CIDR')"
            :placeholder="t('e.g. 10.0.0.0/8')"
          />
        </div>

        <NeCombobox
          v-model="formProtocol"
          :options="protocolOptions"
          :label="t('Protocol')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model="formSrcPort"
            :label="t('Source Port')"
            :placeholder="t('e.g. 5060')"
          />

          <NeTextInput
            v-model="formDstPort"
            :label="t('Destination Port')"
            :placeholder="t('e.g. 443')"
          />
        </div>

        <NeCombobox
          v-if="dpiAppOptions.length > 1"
          v-model="formDpiApp"
          :options="dpiAppOptions"
          :label="t('DPI Application')"
          :placeholder="t('Select application')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />
        <NeTextInput
          v-else
          v-model="formDpiApp"
          :label="t('DPI Application')"
          :placeholder="t('e.g. Microsoft.Teams')"
        />

        <NeCombobox
          v-if="dpiCategoryOptions.length > 1"
          v-model="formDpiCategory"
          :options="dpiCategoryOptions"
          :label="t('DPI Category')"
          :placeholder="t('Select category')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />
        <NeTextInput
          v-else
          v-model="formDpiCategory"
          :label="t('DPI Category')"
          :placeholder="t('e.g. streaming-media')"
        />

        <NeCombobox
          v-model="formDscpMatch"
          :options="dscpMatchOptions"
          :label="t('DSCP Match (incoming)')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <!-- Quality settings -->
        <hr />
        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('Quality Settings (optional)') }}
        </p>

        <NeCombobox
          v-model="formTrafficClass"
          :options="trafficClassOptions"
          :label="t('Traffic Class')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <NeCombobox
          v-model="formDscpMark"
          :options="DSCP_MARK_OPTIONS"
          :label="t('DSCP Mark')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <NeCombobox
          v-model="formPathMonitor"
          :options="pathMonitorOptions"
          :label="t('Path Monitor')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <NeCombobox
          v-model="formTierId"
          :options="tierIdOptions"
          :label="t('Required Tier')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <!-- Path & Breakout settings -->
        <hr />
        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('Path & Breakout Settings (optional)') }}
        </p>

        <NeCombobox
          v-model="formBreakoutWan"
          :options="memberOptions"
          :label="t('Breakout WAN')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />
        <p class="-mt-4 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Which WAN to use for breakout action. Leave as Auto to let the daemon decide.') }}
        </p>

        <NeCombobox
          v-model="formMinTrustLevel"
          :options="trustLevelOptions"
          :label="t('Minimum Trust Level')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
        />

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model="formHoldDownTime"
            :label="t('Hold Down Time (sec)')"
            :placeholder="t('e.g. 30')"
          />
          <NeTextInput
            v-model="formLinkCostFactor"
            :label="t('Link Cost Factor')"
            :placeholder="t('e.g. 1.5')"
          />
        </div>

        <!-- SLA Override settings -->
        <hr />
        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('Per-Policy SLA Overrides (optional)') }}
        </p>
        <p class="-mt-2 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Override global SLA thresholds for this specific policy. Leave empty to use global defaults.') }}
        </p>

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model="formSlaLatencyMax"
            :label="t('Max Latency (ms)')"
            :placeholder="t('e.g. 50')"
          />
          <NeTextInput
            v-model="formSlaJitterMax"
            :label="t('Max Jitter (ms)')"
            :placeholder="t('e.g. 20')"
          />
        </div>

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model="formSlaLossMax"
            :label="t('Max Packet Loss (%)')"
            :placeholder="t('e.g. 1')"
          />
          <NeTextInput
            v-model="formSlaMosMin"
            :label="t('Min MOS Score')"
            :placeholder="t('e.g. 3.6')"
          />
        </div>

        <!-- Advanced settings -->
        <hr />
        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('Advanced (optional)') }}
        </p>

        <NeToggle
          v-model="formDuplicate"
          :label="formDuplicate ? t('Enabled') : t('Disabled')"
          :topLabel="t('Packet Duplication')"
        />
        <p class="-mt-4 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Send traffic on all available paths simultaneously for maximum reliability. Uses more bandwidth.') }}
        </p>

        <NeToggle
          v-model="formFec"
          :label="formFec ? t('Enabled') : t('Disabled')"
          :topLabel="t('Forward Error Correction (FEC)')"
        />
        <p class="-mt-4 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Add redundancy packets to recover from loss without retransmission. Adds ~10-25% overhead.') }}
        </p>

        <hr />

        <div class="flex justify-end gap-4">
          <NeButton kind="tertiary" @click="closeDrawer">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton kind="primary" :disabled="saving" :loading="saving" @click="savePolicy">
            <template #prefix>
              <font-awesome-icon
                :icon="['fas', 'floppy-disk']"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </template>
            {{ isEditing ? t('common.save') : t('Add') }}
          </NeButton>
        </div>
      </div>
    </NeSideDrawer>
  </div>
</template>
