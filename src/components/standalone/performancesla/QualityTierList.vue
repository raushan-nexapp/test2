<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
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
  type NeComboboxOption
} from '@nethesis/vue-components'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listPathMonitors, addQualityTier, editQualityTier, deleteQualityTier } = useNsBonding()

// State
const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const error = ref({ title: '', description: '' })
const pathMonitors = ref<any[]>([])

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const editingName = ref('')

// Delete confirmation
const showDeleteConfirm = ref(false)
const deletingName = ref('')

// Form fields
const formPathMonitor = ref('')
const formTierId = ref('1')
const formLatencyMax = ref('')
const formJitterMax = ref('')
const formLossMax = ref('')
const formMosMin = ref('')

// Validation
const errorBag = ref<Record<string, string>>({})

// Flatten quality tiers from path monitors
interface FlatTier {
  name: string
  path_monitor: string
  tier_id: string
  latency_max: string
  jitter_max: string
  loss_max: string
  mos_min: string
}

const flatTiers = computed<FlatTier[]>(() => {
  const tiers: FlatTier[] = []
  for (const monitor of pathMonitors.value) {
    if (monitor.quality_tiers && Array.isArray(monitor.quality_tiers)) {
      for (const tier of monitor.quality_tiers) {
        tiers.push({
          name: tier.name || `${monitor.name}_tier${tier.tier_id}`,
          path_monitor: tier.path_monitor || monitor.name,
          tier_id: tier.tier_id || '0',
          latency_max: tier.latency_max || '0',
          jitter_max: tier.jitter_max || '0',
          loss_max: tier.loss_max || '0',
          mos_min: tier.mos_min || '0'
        })
      }
    }
  }
  return tiers
})

const pathMonitorOptions = computed<NeComboboxOption[]>(() =>
  pathMonitors.value.map((m: any) => ({
    id: m.name,
    label: m.name
  }))
)

const tierIdOptions: NeComboboxOption[] = Array.from({ length: 9 }, (_, i) => ({
  id: String(i + 1),
  label: `Tier ${i + 1}`
}))

// Format UCI section name into a readable display label
// e.g. 'qt_good' → 'Good', 'qt_acceptable' → 'Acceptable', 'health1_tier3' → 'Health1 Tier3'
function tierDisplayName(name: string): string {
  let display = name.replace(/^qt_/, '').replace(/_/g, ' ')
  return display.replace(/\b\w/g, (c) => c.toUpperCase())
}

// Format path monitor UCI name into a user-friendly label
// e.g. 'wan_monitor' → 'WAN Monitor', 'health1' → 'Health1', 'health_check1' → 'Health Check1'
function monitorDisplayName(name: string): string {
  let display = name.replace(/_/g, ' ')
  // Uppercase known acronyms
  display = display.replace(/\bwan\b/gi, 'WAN').replace(/\blan\b/gi, 'LAN').replace(/\bsla\b/gi, 'SLA')
  // Capitalize first letter of each word (skip already-uppercased acronyms)
  return display.replace(/\b[a-z]\w*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1))
}

function tierBadgeClass(tierId: string): string {
  const id = parseInt(tierId)
  if (id <= 3) {
    return 'rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900 dark:text-green-300'
  } else if (id <= 6) {
    return 'rounded-full bg-yellow-100 px-2.5 py-0.5 text-xs font-medium text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300'
  } else {
    return 'rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900 dark:text-red-300'
  }
}

async function fetchData() {
  try {
    loading.value = true
    error.value = { title: '', description: '' }

    const response = await listPathMonitors()

    if (response.error) {
      error.value = {
        title: t('Error loading quality tiers'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      const result = response.result ?? []
      pathMonitors.value = Array.isArray(result) ? result : []
    }
  } catch (err: any) {
    error.value = {
      title: t('Error loading quality tiers'),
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

function openEditDrawer(tier: FlatTier) {
  isEditing.value = true
  editingName.value = tier.name

  formPathMonitor.value = tier.path_monitor
  formTierId.value = tier.tier_id
  formLatencyMax.value = tier.latency_max
  formJitterMax.value = tier.jitter_max
  formLossMax.value = tier.loss_max
  formMosMin.value = tier.mos_min

  showDrawer.value = true
}

function resetForm() {
  formPathMonitor.value = pathMonitorOptions.value[0]?.id || ''
  formTierId.value = '1'
  formLatencyMax.value = '100'
  formJitterMax.value = '30'
  formLossMax.value = '1'
  formMosMin.value = ''
  errorBag.value = {}
}

function validate(): boolean {
  errorBag.value = {}

  if (!formPathMonitor.value) {
    errorBag.value.path_monitor = t('Path monitor is required')
  }

  if (!formTierId.value) {
    errorBag.value.tier_id = t('Tier ID is required')
  }

  const latency = parseInt(formLatencyMax.value)
  if (isNaN(latency) || latency < 1 || latency > 10000) {
    errorBag.value.latency_max = t('Latency must be between 1 and 10000 ms')
  }

  const jitter = parseInt(formJitterMax.value)
  if (isNaN(jitter) || jitter < 1 || jitter > 5000) {
    errorBag.value.jitter_max = t('Jitter must be between 1 and 5000 ms')
  }

  const loss = parseFloat(formLossMax.value)
  if (isNaN(loss) || loss < 0 || loss > 100) {
    errorBag.value.loss_max = t('Loss must be between 0 and 100 %')
  }

  // MOS is optional — only validate if provided
  if (formMosMin.value && formMosMin.value !== '0') {
    const mos = parseFloat(formMosMin.value)
    if (isNaN(mos) || mos < 1.0 || mos > 4.4) {
      errorBag.value.mos_min = t('MOS must be between 1.0 and 4.4')
    }
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveTier() {
  if (!validate()) return

  saving.value = true
  error.value = { title: '', description: '' }

  const tierName = isEditing.value
    ? editingName.value
    : `${formPathMonitor.value}_tier${formTierId.value}`

  const data = {
    path_monitor: formPathMonitor.value,
    tier_id: formTierId.value,
    latency_max: formLatencyMax.value,
    jitter_max: formJitterMax.value,
    loss_max: formLossMax.value,
    mos_min: formMosMin.value || '0'
  }

  try {
    const response = isEditing.value
      ? await editQualityTier(tierName, data)
      : await addQualityTier(tierName, data)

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
          ? t('Error updating quality tier')
          : t('Error creating quality tier'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: isEditing.value
          ? t('Quality tier updated successfully')
          : t('Quality tier created successfully'),
        kind: 'success'
      })
      showDrawer.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error saving quality tier'),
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
    const response = await deleteQualityTier(deletingName.value)
    if (response.error) {
      error.value = {
        title: t('Error deleting quality tier'),
        description:
          typeof response.error === 'string'
            ? response.error
            : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: t('Quality tier deleted successfully'),
        kind: 'success'
      })
      showDeleteConfirm.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error deleting quality tier'),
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
          {{
            t(
              'Each tier sets maximum latency, jitter, and loss limits. Links meeting a tier are classified for SD-WAN steering decisions.'
            )
          }}
        </p>
        <NeButton kind="primary" :disabled="pathMonitors.length === 0" @click="openAddDrawer">
          <template #prefix>
            <font-awesome-icon
              :icon="['fas', 'circle-plus']"
              class="h-4 w-4"
              aria-hidden="true"
            />
          </template>
          {{ t('Add Quality Tier') }}
        </NeButton>
      </div>

      <NeInlineNotification
        v-if="pathMonitors.length === 0"
        kind="info"
        :title="t('No path monitors')"
        :description="t('Create a path monitor first before adding quality tiers.')"
      />

      <div v-else-if="flatTiers.length === 0" class="py-8 text-center">
        <font-awesome-icon
          :icon="['fas', 'layer-group']"
          class="mb-3 h-12 w-12 text-gray-300 dark:text-gray-600"
          aria-hidden="true"
        />
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ t('No quality tiers configured. Click "Add Quality Tier" to create one.') }}
        </p>
      </div>

      <NeTable v-else cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Path Monitor') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Tier ID') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Max Latency (ms)') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Max Jitter (ms)') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Max Loss (%)') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Min MOS') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="tier in flatTiers" :key="tier.name">
            <NeTableCell :data-label="t('Name')">
              <span class="font-medium">{{ tierDisplayName(tier.name) }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Path Monitor')">
              <span
                class="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900 dark:text-blue-300"
              >
                {{ monitorDisplayName(tier.path_monitor) }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="t('Tier ID')">
              <span :class="tierBadgeClass(tier.tier_id)">
                {{ t('Tier') }} {{ tier.tier_id }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="t('Max Latency (ms)')">
              {{ tier.latency_max }}
            </NeTableCell>
            <NeTableCell :data-label="t('Max Jitter (ms)')">
              {{ tier.jitter_max }}
            </NeTableCell>
            <NeTableCell :data-label="t('Max Loss (%)')">
              {{ tier.loss_max }}
            </NeTableCell>
            <NeTableCell :data-label="t('Min MOS')">
              {{ tier.mos_min && tier.mos_min !== '0' ? tier.mos_min : '-' }}
            </NeTableCell>
            <NeTableCell :data-label="t('Actions')">
              <div class="flex gap-2">
                <NeButton kind="tertiary" size="lg" :disabled="deleting" @click="openEditDrawer(tier)">
                  <template #prefix>
                    <font-awesome-icon
                      :icon="['fas', 'pen-to-square']"
                      class="h-4 w-4"
                      aria-hidden="true"
                    />
                  </template>
                  {{ t('common.edit') }}
                </NeButton>
                <NeButton kind="tertiary" size="lg" :disabled="deleting" @click="confirmDelete(tier.name)">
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
        t('Are you sure you want to delete quality tier') + ' \'' + deletingName + '\'?'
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
      :title="isEditing ? t('Edit Quality Tier') : t('Add Quality Tier')"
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
        <NeCombobox
          v-model="formPathMonitor"
          :options="pathMonitorOptions"
          :label="t('Path Monitor')"
          :disabled="isEditing"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
          :invalid-message="errorBag.path_monitor"
        />

        <NeCombobox
          v-model="formTierId"
          :options="tierIdOptions"
          :label="t('Tier ID')"
          :disabled="isEditing"
          :no-results-label="t('ne_combobox.no_results')"
          :no-options-label="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')"
          :optional-label="t('common.optional')"
          :invalid-message="errorBag.tier_id"
        />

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
          :placeholder="t('e.g. 3.5 (optional, 1.0-4.4)')"
          :optional-label="t('common.optional')"
          :invalid-message="errorBag.mos_min"
          :helper-text="t('Minimum Mean Opinion Score for voice quality. Leave empty for no limit.')"
        />

        <hr />

        <div class="flex justify-end gap-4">
          <NeButton kind="tertiary" @click="closeDrawer">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton kind="primary" :disabled="saving" :loading="saving" @click="saveTier">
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
