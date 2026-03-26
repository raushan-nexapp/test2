<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationsStore } from '@/stores/notifications'
import { useNsBonding } from '@/composables/useNsBonding'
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
const { listPathMonitors, addPathMonitor, editPathMonitor, deletePathMonitor, listMembers } =
  useNsBonding()

// State
const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const error = ref({ title: '', description: '' })
const pathMonitors = ref<any[]>([])
const memberOptions = ref<NeComboboxOption[]>([])

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const editingName = ref('')

// Delete confirmation
const showDeleteConfirm = ref(false)
const deletingName = ref('')

// Form fields
const formName = ref('')
const formProtocol = ref('ping')
const formServer = ref('')
const formInterval = ref('5000')
const formFailtime = ref('3')
const formRecovertime = ref('3')
const formTarget = ref('overlay')
const formMembers = ref<NeComboboxOption[]>([])
const formEnabled = ref(true)

// SLA threshold fields (0 or empty = no limit)
const formLatencyMax = ref('')
const formJitterMax = ref('')
const formLossMax = ref('')
const formMosMin = ref('')

// Auto-populate members when target is underlay — always select all WAN members
watch(formTarget, (newTarget) => {
  if (newTarget === 'underlay') {
    formMembers.value = [...memberOptions.value]
  } else if (newTarget === 'overlay') {
    formMembers.value = []
  }
})

// Validation
const errorBag = ref<Record<string, string>>({})

const protocolOptions: NeComboboxOption[] = [
  { id: 'ping', label: 'ping' },
  { id: 'http', label: 'http' },
  { id: 'tcp', label: 'tcp' }
]

const targetOptions = ref<NeComboboxOption[]>([
  { id: 'overlay', label: 'overlay', description: 'SD-WAN Tunnel' },
  { id: 'underlay', label: 'underlay', description: 'WAN Interfaces' }
])

// Normalize legacy health_check field names to canonical path_monitor names.
// Defense in depth — the RPCD backend also normalizes, but this catches
// cases where an older backend is deployed.
function normalizeMonitor(m: any): any {
  return {
    ...m,
    protocol: m.protocol || 'ping',
    server: m.server || '',
    // Legacy: probe_interval is in seconds, interval is in ms
    interval: m.interval || (m.probe_interval ? String(Number(m.probe_interval) * 1000) : '1000'),
    failtime: m.failtime || '5',
    recovertime: m.recovertime || '5',
    target: m.target || 'overlay',
    enabled: m.enabled ?? '1',
    members: m.members || [],
    // SLA thresholds (0 = no limit)
    latency_max: m.latency_max || '0',
    jitter_max: m.jitter_max || '0',
    loss_max: m.loss_max || '0',
    mos_min: m.mos_min || '0'
  }
}

async function fetchData() {
  try {
    loading.value = true
    error.value = { title: '', description: '' }

    const [monitorsResp, membersResp] = await Promise.all([listPathMonitors(), listMembers()])

    if (monitorsResp.error) {
      error.value = {
        title: t('Error loading path monitors'),
        description:
          typeof monitorsResp.error === 'string'
            ? monitorsResp.error
            : JSON.stringify(monitorsResp.error)
      }
    } else {
      const result = monitorsResp.result ?? []
      pathMonitors.value = Array.isArray(result) ? result.map(normalizeMonitor) : []
    }

    if (!membersResp.error) {
      const membersResult = membersResp.result ?? []
      const members = Array.isArray(membersResult) ? membersResult : []
      memberOptions.value = members.map((m: any) => ({
        id: m.name,
        label: m.name
      }))
    }
  } catch (err: any) {
    error.value = {
      title: t('Error loading path monitors'),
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

function openEditDrawer(monitor: any) {
  isEditing.value = true
  editingName.value = monitor.name

  formName.value = monitor.name
  formProtocol.value = monitor.protocol || 'ping'
  formServer.value = monitor.server || ''
  formInterval.value = monitor.interval || '5000'
  formFailtime.value = monitor.failtime || '3'
  formRecovertime.value = monitor.recovertime || '3'
  formTarget.value = monitor.target || 'overlay'
  formEnabled.value = monitor.enabled !== '0'

  // SLA thresholds
  formLatencyMax.value = monitor.latency_max || ''
  formJitterMax.value = monitor.jitter_max || ''
  formLossMax.value = monitor.loss_max || ''
  formMosMin.value = monitor.mos_min || ''

  // For underlay target, always select all available WAN members
  // For overlay, load saved members (usually empty)
  if ((monitor.target || 'overlay') === 'underlay') {
    formMembers.value = [...memberOptions.value]
  } else {
    const members = monitor.members || []
    formMembers.value = members.map((m: string) => ({
      id: m,
      label: m
    }))
  }

  showDrawer.value = true
}

function resetForm() {
  formName.value = ''
  formProtocol.value = 'ping'
  formServer.value = ''
  formInterval.value = '5000'
  formFailtime.value = '3'
  formRecovertime.value = '3'
  formTarget.value = 'overlay'
  formMembers.value = []
  formEnabled.value = true
  formLatencyMax.value = ''
  formJitterMax.value = ''
  formLossMax.value = ''
  formMosMin.value = ''
  errorBag.value = {}
}

function validate(): boolean {
  errorBag.value = {}

  if (!formName.value.trim()) {
    errorBag.value.name = t('Name is required')
  } else if (!/^[a-zA-Z0-9_]+$/.test(formName.value)) {
    errorBag.value.name = t('Name must contain only letters, numbers, and underscores')
  } else if (!isEditing.value && pathMonitors.value.some((m: any) => m.name === formName.value.trim())) {
    errorBag.value.name = t('A path monitor with this name already exists')
  }

  if (!formServer.value.trim()) {
    errorBag.value.server = t('Server is required')
  }

  const interval = parseInt(formInterval.value)
  if (isNaN(interval) || interval < 100 || interval > 60000) {
    errorBag.value.interval = t('Interval must be between 100 and 60000 ms')
  }

  const failtime = parseInt(formFailtime.value)
  if (isNaN(failtime) || failtime < 1 || failtime > 100) {
    errorBag.value.failtime = t('Failtime must be between 1 and 100')
  }

  const recovertime = parseInt(formRecovertime.value)
  if (isNaN(recovertime) || recovertime < 1 || recovertime > 100) {
    errorBag.value.recovertime = t('Recovertime must be between 1 and 100')
  }

  // Target validation
  if (!formTarget.value || !['overlay', 'underlay'].includes(formTarget.value)) {
    errorBag.value.target = t('Target must be overlay or underlay')
  }

  // Members required for underlay target
  if (formTarget.value === 'underlay' && formMembers.value.length === 0) {
    errorBag.value.members = t('At least one WAN member is required for underlay monitoring')
  }

  // SLA thresholds (optional — validate only if non-empty)
  if (formLatencyMax.value && formLatencyMax.value !== '0') {
    const v = parseInt(formLatencyMax.value)
    if (isNaN(v) || v < 1 || v > 10000) {
      errorBag.value.latency_max = t('Must be between 1 and 10000 ms')
    }
  }
  if (formJitterMax.value && formJitterMax.value !== '0') {
    const v = parseInt(formJitterMax.value)
    if (isNaN(v) || v < 1 || v > 5000) {
      errorBag.value.jitter_max = t('Must be between 1 and 5000 ms')
    }
  }
  if (formLossMax.value && formLossMax.value !== '0') {
    const v = parseFloat(formLossMax.value)
    if (isNaN(v) || v < 0 || v > 100) {
      errorBag.value.loss_max = t('Must be between 0 and 100 %')
    }
  }
  if (formMosMin.value && formMosMin.value !== '0') {
    const v = parseFloat(formMosMin.value)
    if (isNaN(v) || v < 1.0 || v > 4.4) {
      errorBag.value.mos_min = t('Must be between 1.0 and 4.4')
    }
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveMonitor() {
  if (!validate()) return

  saving.value = true
  error.value = { title: '', description: '' }

  const data: Record<string, any> = {
    protocol: formProtocol.value,
    server: formServer.value,
    interval: formInterval.value,
    failtime: formFailtime.value,
    recovertime: formRecovertime.value,
    target: formTarget.value,
    enabled: formEnabled.value ? '1' : '0',
    members: formMembers.value.map((m) => m.id),
    // SLA thresholds (always send — 0 or empty means no limit)
    latency_max: formLatencyMax.value || '0',
    jitter_max: formJitterMax.value || '0',
    loss_max: formLossMax.value || '0',
    mos_min: formMosMin.value || '0'
  }

  try {
    const response = isEditing.value
      ? await editPathMonitor(editingName.value, data)
      : await addPathMonitor(formName.value, data)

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
        title: isEditing.value ? t('Error updating path monitor') : t('Error creating path monitor'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: isEditing.value
          ? t('Path monitor updated successfully')
          : t('Path monitor created successfully'),
        kind: 'success'
      })
      showDrawer.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error saving path monitor'),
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
    const response = await deletePathMonitor(deletingName.value)
    showDeleteConfirm.value = false
    if (response.error) {
      error.value = {
        title: t('Error deleting path monitor'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: t('Path monitor deleted successfully'),
        kind: 'success'
      })
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error deleting path monitor'),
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
          {{ t('Add monitors to check link quality using ping, HTTP, or TCP probes at configurable intervals.') }}
        </p>
        <NeButton kind="primary" @click="openAddDrawer">
          <template #prefix>
            <font-awesome-icon
              :icon="['fas', 'circle-plus']"
              class="h-4 w-4"
              aria-hidden="true"
            />
          </template>
          {{ t('Add Path Monitor') }}
        </NeButton>
      </div>

      <div v-if="pathMonitors.length === 0" class="py-8 text-center">
        <font-awesome-icon
          :icon="['fas', 'stethoscope']"
          class="mb-3 h-12 w-12 text-gray-300 dark:text-gray-600"
          aria-hidden="true"
        />
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ t('No path monitors configured. Click "Add Path Monitor" to create one.') }}
        </p>
      </div>

      <NeTable v-else cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Protocol') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Server') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Interval') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Fail After') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Recover After') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('SLA Thresholds') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Members') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Enabled') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="monitor in pathMonitors" :key="monitor.name" :class="{ 'opacity-50': monitor.enabled === '0' }">
            <NeTableCell :data-label="t('Name')">
              <span class="font-medium">{{ monitor.name }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Protocol')">
              <span
                class="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900 dark:text-blue-300"
              >
                {{ monitor.protocol }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="t('Server')">
              {{ monitor.server }}
            </NeTableCell>
            <NeTableCell :data-label="t('Interval')">
              {{ monitor.interval }} ms
            </NeTableCell>
            <NeTableCell :data-label="t('Fail After')">
              {{ monitor.failtime }} {{ t('failures') }}
            </NeTableCell>
            <NeTableCell :data-label="t('Recover After')">
              {{ monitor.recovertime }} {{ t('successes') }}
            </NeTableCell>
            <NeTableCell :data-label="t('SLA Thresholds')">
              <div
                v-if="(monitor.latency_max && monitor.latency_max !== '0') || (monitor.jitter_max && monitor.jitter_max !== '0') || (monitor.loss_max && monitor.loss_max !== '0') || (monitor.mos_min && monitor.mos_min !== '0')"
                class="flex flex-wrap gap-1 text-xs"
              >
                <span v-if="monitor.latency_max && monitor.latency_max !== '0'" class="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                  lat &le; {{ monitor.latency_max }}ms
                </span>
                <span v-if="monitor.jitter_max && monitor.jitter_max !== '0'" class="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                  jit &le; {{ monitor.jitter_max }}ms
                </span>
                <span v-if="monitor.loss_max && monitor.loss_max !== '0'" class="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                  loss &le; {{ monitor.loss_max }}%
                </span>
                <span v-if="monitor.mos_min && monitor.mos_min !== '0'" class="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                  MOS &ge; {{ monitor.mos_min }}
                </span>
              </div>
              <span v-else class="text-xs text-gray-400">{{ t('No limits') }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Members')">
              <div class="flex flex-wrap gap-1">
                <span
                  v-for="member in monitor.members || []"
                  :key="member"
                  class="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-700 dark:text-gray-300"
                >
                  {{ member }}
                </span>
                <span
                  v-if="!monitor.members || monitor.members.length === 0"
                  class="text-xs text-gray-400"
                >
                  {{ t('None') }}
                </span>
              </div>
            </NeTableCell>
            <NeTableCell :data-label="t('Enabled')">
              <div class="flex items-center gap-1">
                <font-awesome-icon
                  :icon="['fas', monitor.enabled !== '0' ? 'circle-check' : 'circle-xmark']"
                  :class="[
                    'h-5 w-5',
                    monitor.enabled !== '0'
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-gray-400'
                  ]"
                  aria-hidden="true"
                />
              </div>
            </NeTableCell>
            <NeTableCell :data-label="t('Actions')">
              <div class="flex gap-2">
                <NeButton kind="tertiary" size="lg" :disabled="deleting" @click="openEditDrawer(monitor)">
                  <template #prefix>
                    <font-awesome-icon
                      :icon="['fas', 'pen-to-square']"
                      class="h-4 w-4"
                      aria-hidden="true"
                    />
                  </template>
                  {{ t('common.edit') }}
                </NeButton>
                <NeButton kind="tertiary" size="lg" :disabled="deleting" @click="confirmDelete(monitor.name)">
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
      :description="t('Are you sure you want to delete path monitor') + ' \'' + deletingName + '\'?'"
    >
      <template #details>
        <div class="mt-3 flex gap-2">
          <NeButton kind="danger" size="sm" :loading="deleting" :disabled="deleting" @click="handleDelete">
            {{ t('common.delete') }}
          </NeButton>
          <NeButton kind="tertiary" size="sm" :disabled="deleting" @click="showDeleteConfirm = false">
            {{ t('common.cancel') }}
          </NeButton>
        </div>
      </template>
    </NeInlineNotification>

    <!-- Add/Edit Drawer -->
    <NeSideDrawer
      :is-shown="showDrawer"
      :close-aria-label="t('common.shell.close_side_drawer')"
      :title="isEditing ? t('Edit Path Monitor') : t('Add Path Monitor')"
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
        <NeTextInput
          v-model="formName"
          :label="t('Name')"
          :placeholder="t('e.g. wan_monitor')"
          :disabled="isEditing"
          :invalid-message="errorBag.name"
        />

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

        <NeTextInput
          v-model="formServer"
          :label="t('Server')"
          :placeholder="t('e.g. 8.8.8.8 or https://example.com')"
          :invalid-message="errorBag.server"
        />

        <NeTextInput
          v-model="formInterval"
          type="number"
          :label="t('Interval (ms)')"
          :placeholder="t('e.g. 5000')"
          :invalid-message="errorBag.interval"
        />

        <NeTextInput
          v-model="formFailtime"
          type="number"
          :label="t('Failtime (failures before marking down)')"
          :placeholder="t('e.g. 3')"
          :invalid-message="errorBag.failtime"
        />

        <NeTextInput
          v-model="formRecovertime"
          type="number"
          :label="t('Recovertime (successes before marking up)')"
          :placeholder="t('e.g. 3')"
          :invalid-message="errorBag.recovertime"
        />

        <NeCombobox
          v-model="formTarget"
          :options="targetOptions"
          :label="t('Target')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
          :invalid-message="errorBag.target"
        />
        <p class="text-xs text-gray-500 dark:text-gray-400 -mt-2">
          {{ formTarget === 'overlay' ? t('Probes route through the SD-WAN tunnel to test overlay health') : t('Probes bind to WAN interfaces to test per-link internet reachability') }}
        </p>

        <NeCombobox
          v-model="formMembers"
          multiple
          :options="memberOptions"
          :label="formTarget === 'underlay' ? t('Members (required)') : t('Members (optional)')"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
          :invalid-message="errorBag.members"
        />

        <NeToggle
          v-model="formEnabled"
          :top-label="t('Status')"
          :label="formEnabled ? t('Enabled') : t('Disabled')"
        />

        <hr />

        <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
          {{ t('SLA Thresholds') }}
        </p>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          {{ t('Set maximum acceptable values. Links exceeding any threshold are marked as SLA violated. Leave empty or 0 for no limit.') }}
        </p>

        <div class="grid grid-cols-2 gap-4">
          <NeTextInput
            v-model="formLatencyMax"
            type="number"
            :label="t('Max Latency (ms)')"
            :placeholder="t('e.g. 100')"
            :invalid-message="errorBag.latency_max"
          />
          <NeTextInput
            v-model="formJitterMax"
            type="number"
            :label="t('Max Jitter (ms)')"
            :placeholder="t('e.g. 30')"
            :invalid-message="errorBag.jitter_max"
          />
          <NeTextInput
            v-model="formLossMax"
            type="number"
            :label="t('Max Loss (%)')"
            :placeholder="t('e.g. 1')"
            :invalid-message="errorBag.loss_max"
          />
          <NeTextInput
            v-model="formMosMin"
            type="number"
            :label="t('Min MOS Score')"
            :placeholder="t('e.g. 3.5')"
            :invalid-message="errorBag.mos_min"
          />
        </div>

        <hr />

        <div class="flex justify-end gap-4">
          <NeButton kind="tertiary" @click="closeDrawer">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton
            kind="primary"
            :disabled="saving"
            :loading="saving"
            @click="saveMonitor"
          >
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
