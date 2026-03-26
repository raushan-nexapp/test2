<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Topology — CRUD for SD Controller topology rules
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'
import { getSDControllerApiEndpoint } from '@/lib/config'
import axios from 'axios'
import {
  NeHeading,
  NeButton,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeInlineNotification,
  NeSkeleton,
  NeSideDrawer,
  NeTextInput,
  NeToggle,
  NeCombobox,
  NeEmptyState,
  NeModal
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Types ----

export interface TopologyRule {
  name: string
  service: string
  topology_type: string
  uuid: string
  key: string
}

// ---- State ----

const notificationsStore = useNotificationsStore()

const loading = ref(true)
const saving = ref(false)
const rules = ref<TopologyRule[]>([])
const fetchError = ref({ title: '', description: '' })

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const drawerError = ref({ title: '', description: '' })
const errorBag = ref<Record<string, string>>({})

// Drawer form
const formService = ref(true)
const formName = ref('')
const formTopologyType = ref('')
const formUuid = ref('')
const formKey = ref('')

// Delete modal
const showDeleteModal = ref(false)
const deletingName = ref('')
const isDeleting = ref(false)

// ---- Options ----

const topologyTypeOptions = [
  { label: 'IPSEC', id: 'IPSEC' },
  { label: 'ZEROTIER', id: 'ZEROTIER' }
]

// ---- Data Fetching ----

async function fetchRules() {
  loading.value = true
  fetchError.value = { title: '', description: '' }
  try {
    const res = await axios.post(`${getSDControllerApiEndpoint()}/topology`, {
      method: 'get-config',
      payload: {}
    })
    if (res.data.code === 200) {
      rules.value = res.data.data || []
    } else {
      fetchError.value = { title: 'Error', description: 'Failed to load topology rules.' }
    }
  } catch {
    fetchError.value = { title: 'Error', description: 'Failed to load topology rules. SD Controller may not be configured.' }
  } finally {
    loading.value = false
  }
}

// ---- Drawer ----

function resetForm() {
  formService.value = true
  formName.value = ''
  formTopologyType.value = ''
  formUuid.value = ''
  formKey.value = ''
  errorBag.value = {}
  drawerError.value = { title: '', description: '' }
}

function openAddDrawer() {
  resetForm()
  isEditing.value = false
  showDrawer.value = true
}

function openEditDrawer(rule: TopologyRule) {
  resetForm()
  isEditing.value = true
  formName.value = rule.name
  formService.value = rule.service === 'enable'
  formTopologyType.value = rule.topology_type
  formUuid.value = rule.uuid
  formKey.value = rule.key
  showDrawer.value = true
}

function validate(): boolean {
  errorBag.value = {}
  if (!formName.value.trim()) errorBag.value.name = 'Name is required.'
  if (!formTopologyType.value) errorBag.value.topologyType = 'Topology type is required.'
  if (!formUuid.value.trim()) errorBag.value.uuid = 'UUID is required.'
  if (!formKey.value.trim()) errorBag.value.key = 'Key is required.'
  return Object.keys(errorBag.value).length === 0
}

async function saveRule() {
  if (!validate()) return

  saving.value = true
  drawerError.value = { title: '', description: '' }

  const payload = [{
    service: formService.value ? 'enable' : 'disable',
    name: formName.value.trim(),
    topology_type: formTopologyType.value,
    uuid: formUuid.value.trim(),
    key: formKey.value.trim()
  }]

  try {
    const res = await axios.post(`${getSDControllerApiEndpoint()}/topology`, {
      method: 'set-config',
      payload
    })
    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: 'Success',
        description: isEditing.value ? 'Topology rule updated.' : 'Topology rule added.',
        kind: 'success'
      })
      showDrawer.value = false
      fetchRules()
    } else {
      drawerError.value = { title: 'Error', description: 'Failed to save topology rule.' }
    }
  } catch {
    drawerError.value = { title: 'Error', description: 'Failed to save topology rule.' }
  } finally {
    saving.value = false
  }
}

// ---- Delete ----

function confirmDelete(name: string) {
  deletingName.value = name
  showDeleteModal.value = true
}

async function deleteRule() {
  isDeleting.value = true
  try {
    const res = await axios.post(`${getSDControllerApiEndpoint()}/topology`, {
      method: 'delete-config',
      payload: { name: deletingName.value }
    })
    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: 'Success',
        description: 'Topology rule deleted.',
        kind: 'success'
      })
      showDeleteModal.value = false
      fetchRules()
    }
  } catch {
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to delete topology rule.',
      kind: 'error'
    })
  } finally {
    isDeleting.value = false
  }
}

// ---- Lifecycle ----

onMounted(() => {
  fetchRules()
})
</script>

<template>
  <div>
    <NeHeading tag="h3" class="mb-7">Topology</NeHeading>
    <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
      Manage topology rules for SD Controller overlay networks.
    </p>

    <!-- Loading -->
    <NeSkeleton v-if="loading" :lines="6" size="lg" />

    <template v-else>
      <!-- Fetch error (silent — SD Controller backend may not be installed) -->
      <!-- Card -->
      <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <!-- Header row -->
        <div class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <FontAwesomeIcon :icon="['fas', 'diagram-project']" class="h-4 w-4 text-indigo-500" aria-hidden="true" />
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Topology Rules</h4>
            <NeBadge
              v-if="rules.length > 0"
              kind="secondary"
              :text="String(rules.length)"
            />
          </div>
          <NeButton kind="primary" size="md" @click="openAddDrawer">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Add
          </NeButton>
        </div>

        <!-- Empty state -->
        <NeEmptyState
          v-if="rules.length === 0"
          title="No topology rules"
          description="Add a topology rule to connect this device to the SD Controller overlay."
          :icon="['fas', 'diagram-project']"
          class="py-8"
        />

        <!-- Table -->
        <NeTable v-else cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>Name</NeTableHeadCell>
            <NeTableHeadCell>Type</NeTableHeadCell>
            <NeTableHeadCell>UUID</NeTableHeadCell>
            <NeTableHeadCell>Key</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(rule, i) in rules" :key="rule.name">
              <NeTableCell>{{ i + 1 }}</NeTableCell>
              <NeTableCell>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ rule.name }}</span>
              </NeTableCell>
              <NeTableCell>
                <NeBadge
                  :kind="rule.topology_type === 'IPSEC' ? 'primary' : 'secondary'"
                  :text="rule.topology_type"
                />
              </NeTableCell>
              <NeTableCell>
                <span class="font-mono text-xs text-gray-500 dark:text-gray-400">{{ rule.uuid }}</span>
              </NeTableCell>
              <NeTableCell>
                <span class="font-mono text-xs text-gray-500 dark:text-gray-400">{{ rule.key }}</span>
              </NeTableCell>
              <NeTableCell>
                <NeBadge
                  :kind="rule.service === 'enable' ? 'success' : 'secondary'"
                  :text="rule.service === 'enable' ? 'Enabled' : 'Disabled'"
                />
              </NeTableCell>
              <NeTableCell>
                <div class="flex items-center gap-2">
                  <NeButton kind="tertiary" size="sm" @click="openEditDrawer(rule)">
                    <template #prefix>
                      <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-3.5 w-3.5" aria-hidden="true" />
                    </template>
                    Edit
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="confirmDelete(rule.name)">
                    <template #prefix>
                      <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3.5 w-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                    </template>
                    Delete
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>

    <!-- Side Drawer -->
    <NeSideDrawer
      :isShown="showDrawer"
      :title="isEditing ? 'Edit Topology Rule' : 'Add Topology Rule'"
      closeAriaLabel="Close"
      @close="showDrawer = false"
    >
      <NeInlineNotification
        v-if="drawerError.title"
        kind="error"
        :title="drawerError.title"
        :description="drawerError.description"
        class="mb-4"
      />

      <div class="space-y-5">
        <!-- Service toggle -->
        <NeToggle
          v-model="formService"
          :label="formService ? 'Enabled' : 'Disabled'"
          topLabel="Service"
        />

        <!-- Name -->
        <NeTextInput
          v-model.trim="formName"
          label="Name"
          placeholder="e.g. my-topology"
          :invalidMessage="errorBag.name"
          :disabled="isEditing"
        />

        <!-- Topology Type -->
        <NeCombobox
          v-model="formTopologyType"
          :options="topologyTypeOptions"
          label="Topology Type"
          :noResultsLabel="'No results'"
          :limitedOptionsLabel="'More'"
          :noOptionsLabel="'None'"
          :selected-label="'Selected'"
          :user-input-label="'Custom'"
          :optionalLabel="''"
        />
        <span v-if="errorBag.topologyType" class="text-sm text-red-600 dark:text-red-400">
          {{ errorBag.topologyType }}
        </span>

        <!-- UUID -->
        <NeTextInput
          v-model.trim="formUuid"
          label="UUID"
          placeholder="Enter UUID"
          :invalidMessage="errorBag.uuid"
        />

        <!-- Key -->
        <NeTextInput
          v-model.trim="formKey"
          label="Key"
          placeholder="Enter key"
          :invalidMessage="errorBag.key"
        />
      </div>

      <!-- Actions -->
      <div class="mt-6 flex justify-end gap-3">
        <NeButton kind="tertiary" @click="showDrawer = false">Cancel</NeButton>
        <NeButton kind="primary" :loading="saving" :disabled="saving" @click="saveRule">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ isEditing ? 'Save Changes' : 'Add Rule' }}
        </NeButton>
      </div>
    </NeSideDrawer>

    <!-- Delete Modal -->
    <NeModal
      :visible="showDeleteModal"
      kind="warning"
      title="Delete Topology Rule"
      :primaryLabel="'Delete'"
      :primaryButtonDisabled="isDeleting"
      :primaryButtonLoading="isDeleting"
      :close-aria-label="'Close'"
      @primaryClick="deleteRule"
      @close="showDeleteModal = false"
    >
      Are you sure you want to delete topology rule
      <strong>{{ deletingName }}</strong>? This action cannot be undone.
    </NeModal>
  </div>
</template>
