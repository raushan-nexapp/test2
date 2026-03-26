<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Schedule — CRUD for scheduled tasks (SD Controller API)
-->

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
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

interface ScheduleTask {
  name: string
  service: string
  task_type: string
  action?: string
  time_mode: string
  clock?: string
  day?: string
  month?: string
  year?: string
  time_interval?: string
}

// ---- State ----

const notificationsStore = useNotificationsStore()

const loading = ref(true)
const saving = ref(false)
const tasks = ref<ScheduleTask[]>([])

// Drawer
const showDrawer = ref(false)
const isEditing = ref(false)
const errorBag = ref<Record<string, string>>({})

// Form
const formService = ref(true)
const formName = ref('')
const formTaskType = ref('')
const formAction = ref('')
const formTimeMode = ref('')
const formStartTime = ref('')
const formEndTime = ref('')
const formDay = ref('')
const formMonth = ref('')
const formYear = ref('')
const formInterval = ref('')

// Delete
const showDeleteModal = ref(false)
const deletingName = ref('')
const isDeleting = ref(false)

// ---- Options ----

const taskTypeOptions = [
  { label: 'Reboot', id: 'reboot' },
  { label: 'Custom Command', id: 'custom' }
]

const timeModeOptions = [
  { label: 'Range (specific time)', id: 'range' },
  { label: 'Interval (recurring)', id: 'interval' }
]

const monthOptions = [
  { label: 'Jan', id: 'Jan' },
  { label: 'Feb', id: 'Feb' },
  { label: 'Mar', id: 'Mar' },
  { label: 'Apr', id: 'Apr' },
  { label: 'May', id: 'May' },
  { label: 'Jun', id: 'Jun' },
  { label: 'Jul', id: 'Jul' },
  { label: 'Aug', id: 'Aug' },
  { label: 'Sep', id: 'Sep' },
  { label: 'Oct', id: 'Oct' },
  { label: 'Nov', id: 'Nov' },
  { label: 'Dec', id: 'Dec' }
]

// ---- Computed ----

const isRange = computed(() => formTimeMode.value === 'range')
const isInterval = computed(() => formTimeMode.value === 'interval')

// ---- Fetch ----

async function fetchTasks() {
  loading.value = true
  try {
    const res = await axios.post(`${getSDControllerApiEndpoint()}/schedule`, {
      method: 'get-config',
      payload: {}
    })
    if (res.data.code === 200) {
      tasks.value = res.data.data || []
    }
  } catch {
    // Silent — SD Controller backend may not be installed
  } finally {
    loading.value = false
  }
}

// ---- Drawer ----

function resetForm() {
  formService.value = true
  formName.value = ''
  formTaskType.value = ''
  formAction.value = ''
  formTimeMode.value = ''
  formStartTime.value = ''
  formEndTime.value = ''
  formDay.value = ''
  formMonth.value = ''
  formYear.value = ''
  formInterval.value = ''
  errorBag.value = {}
}

function openAddDrawer() {
  resetForm()
  isEditing.value = false
  showDrawer.value = true
}

function openEditDrawer(task: ScheduleTask) {
  resetForm()
  isEditing.value = true
  formService.value = task.service === 'enable'
  formName.value = task.name
  formTaskType.value = task.task_type || ''
  formAction.value = task.action || ''
  formTimeMode.value = task.time_mode || ''
  if (task.clock) {
    const parts = task.clock.split('-')
    formStartTime.value = parts[0] || ''
    formEndTime.value = parts[1] || ''
  }
  formDay.value = task.day || ''
  formMonth.value = task.month || ''
  formYear.value = task.year || ''
  formInterval.value = task.time_interval || ''
  showDrawer.value = true
}

function validate(): boolean {
  errorBag.value = {}

  if (!formName.value.trim()) {
    errorBag.value.name = 'Task name is required.'
  } else if (formName.value.length > 64) {
    errorBag.value.name = 'Task name must be max 64 characters.'
  }

  if (formService.value) {
    if (!formTaskType.value) errorBag.value.taskType = 'Task type is required.'
    if (!formTimeMode.value) errorBag.value.timeMode = 'Time mode is required.'

    if (isRange.value) {
      if (!formStartTime.value || !formEndTime.value) {
        errorBag.value.clock = 'Start and end times are required.'
      } else if (formStartTime.value >= formEndTime.value) {
        errorBag.value.clock = 'Start time must be before end time.'
      }
      if (!formDay.value.trim()) errorBag.value.day = 'Day is required.'
      if (!formMonth.value) errorBag.value.month = 'Month is required.'
      if (!formYear.value.trim()) errorBag.value.year = 'Year is required.'
    }

    if (isInterval.value) {
      const n = Number(formInterval.value)
      if (!formInterval.value.trim()) {
        errorBag.value.interval = 'Interval is required.'
      } else if (isNaN(n) || n < 1 || n > 1440) {
        errorBag.value.interval = 'Interval must be 1–1440 minutes.'
      }
    }
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveTask() {
  if (!validate()) return

  saving.value = true
  const rule: Record<string, string> = {
    name: formName.value.trim(),
    service: formService.value ? 'enable' : 'disable',
    task_type: formTaskType.value,
    time_mode: formTimeMode.value
  }

  if (formTaskType.value === 'custom') {
    rule.action = formAction.value.trim()
  }

  if (isRange.value) {
    rule.clock = `${formStartTime.value}-${formEndTime.value}`
    rule.day = formDay.value.trim()
    rule.month = formMonth.value
    rule.year = formYear.value.trim()
  }

  if (isInterval.value) {
    rule.time_interval = formInterval.value.trim()
  }

  try {
    const res = await axios.post(`${getSDControllerApiEndpoint()}/schedule`, {
      method: 'set-config',
      payload: [rule]
    })
    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: 'Success',
        description: isEditing.value ? 'Schedule task updated.' : 'Schedule task added.',
        kind: 'success'
      })
      showDrawer.value = false
      fetchTasks()
    }
  } catch {
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to save schedule task.',
      kind: 'error'
    })
  } finally {
    saving.value = false
  }
}

// ---- Delete ----

function confirmDelete(name: string) {
  deletingName.value = name
  showDeleteModal.value = true
}

async function deleteTask() {
  isDeleting.value = true
  try {
    const res = await axios.post(`${getSDControllerApiEndpoint()}/schedule`, {
      method: 'delete-config',
      payload: { name: deletingName.value }
    })
    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: 'Success',
        description: 'Schedule task deleted.',
        kind: 'success'
      })
      showDeleteModal.value = false
      fetchTasks()
    }
  } catch {
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to delete schedule task.',
      kind: 'error'
    })
  } finally {
    isDeleting.value = false
  }
}

// ---- Helpers ----

function formatDetails(task: ScheduleTask): string {
  if (task.time_mode === 'range') {
    return `${task.clock || '–'} | Day ${task.day || '*'} | ${task.month || '*'} ${task.year || '*'}`
  }
  if (task.time_mode === 'interval') {
    return `Every ${task.time_interval || '?'} min`
  }
  return '–'
}

// ---- Lifecycle ----

onMounted(() => {
  fetchTasks()
})
</script>

<template>
  <div>
    <NeHeading tag="h3" class="mb-7">Schedule</NeHeading>
    <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
      Configure scheduled tasks with specified operation times and associated services for automated management.
    </p>

    <!-- Loading -->
    <NeSkeleton v-if="loading" :lines="6" size="lg" />

    <template v-else>
      <!-- Card -->
      <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <!-- Header -->
        <div class="mb-4 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <FontAwesomeIcon :icon="['fas', 'clock']" class="h-4 w-4 text-indigo-500" aria-hidden="true" />
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Scheduled Tasks</h4>
            <NeBadge v-if="tasks.length > 0" kind="secondary" :text="String(tasks.length)" />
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
          v-if="tasks.length === 0"
          title="No scheduled tasks"
          description="Add a scheduled task to automate operations like reboots or custom commands."
          :icon="['fas', 'clock']"
          class="py-8"
        />

        <!-- Table -->
        <NeTable v-else cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>Name</NeTableHeadCell>
            <NeTableHeadCell>Type</NeTableHeadCell>
            <NeTableHeadCell>Mode</NeTableHeadCell>
            <NeTableHeadCell>Details</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(task, i) in tasks" :key="task.name">
              <NeTableCell>{{ i + 1 }}</NeTableCell>
              <NeTableCell>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ task.name }}</span>
              </NeTableCell>
              <NeTableCell>
                <NeBadge
                  :kind="task.task_type === 'reboot' ? 'warning' : 'secondary'"
                  :text="task.task_type === 'reboot' ? 'Reboot' : 'Custom'"
                />
              </NeTableCell>
              <NeTableCell>
                <NeBadge
                  :kind="task.time_mode === 'range' ? 'primary' : 'secondary'"
                  :text="task.time_mode === 'range' ? 'Range' : 'Interval'"
                />
              </NeTableCell>
              <NeTableCell>
                <span class="text-xs text-gray-500 dark:text-gray-400">{{ formatDetails(task) }}</span>
              </NeTableCell>
              <NeTableCell>
                <NeBadge
                  :kind="task.service === 'enable' ? 'success' : 'secondary'"
                  :text="task.service === 'enable' ? 'Enabled' : 'Disabled'"
                />
              </NeTableCell>
              <NeTableCell>
                <div class="flex items-center gap-2">
                  <NeButton kind="tertiary" size="sm" @click="openEditDrawer(task)">
                    <template #prefix>
                      <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-3.5 w-3.5" aria-hidden="true" />
                    </template>
                    Edit
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="confirmDelete(task.name)">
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
      :title="isEditing ? 'Edit Schedule Task' : 'Add Schedule Task'"
      closeAriaLabel="Close"
      @close="showDrawer = false"
    >
      <div class="space-y-5">
        <!-- Service toggle -->
        <NeToggle
          v-model="formService"
          :label="formService ? 'Enabled' : 'Disabled'"
          topLabel="Service"
        />

        <!-- Task Name -->
        <NeTextInput
          v-model.trim="formName"
          label="Task Name"
          placeholder="e.g. nightly-reboot"
          :invalidMessage="errorBag.name"
          :disabled="isEditing"
        />

        <template v-if="formService">
          <!-- Task Type -->
          <NeCombobox
            v-model="formTaskType"
            :options="taskTypeOptions"
            label="Task Type"
            :noResultsLabel="'No results'"
            :limitedOptionsLabel="'More'"
            :noOptionsLabel="'None'"
            :selected-label="'Selected'"
            :user-input-label="'Custom'"
            :optionalLabel="''"
          />
          <span v-if="errorBag.taskType" class="text-sm text-red-600 dark:text-red-400">
            {{ errorBag.taskType }}
          </span>

          <!-- Custom Action -->
          <NeTextInput
            v-if="formTaskType === 'custom'"
            v-model.trim="formAction"
            label="Action (Command)"
            placeholder="e.g. /usr/bin/my-script.sh"
          />

          <!-- Time Mode -->
          <NeCombobox
            v-model="formTimeMode"
            :options="timeModeOptions"
            label="Time Mode"
            :noResultsLabel="'No results'"
            :limitedOptionsLabel="'More'"
            :noOptionsLabel="'None'"
            :selected-label="'Selected'"
            :user-input-label="'Custom'"
            :optionalLabel="''"
          />
          <span v-if="errorBag.timeMode" class="text-sm text-red-600 dark:text-red-400">
            {{ errorBag.timeMode }}
          </span>

          <!-- Range fields -->
          <template v-if="isRange">
            <div>
              <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Clock Range</label>
              <div class="flex items-center gap-2">
                <input
                  v-model="formStartTime"
                  type="time"
                  class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                />
                <span class="text-sm font-medium text-gray-500">to</span>
                <input
                  v-model="formEndTime"
                  type="time"
                  class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                />
              </div>
              <span v-if="errorBag.clock" class="mt-1 text-sm text-red-600 dark:text-red-400">
                {{ errorBag.clock }}
              </span>
            </div>

            <div class="grid grid-cols-3 gap-3">
              <NeTextInput
                v-model.trim="formDay"
                label="Day"
                placeholder="1–31"
                :invalidMessage="errorBag.day"
              />
              <div>
                <NeCombobox
                  v-model="formMonth"
                  :options="monthOptions"
                  label="Month"
                  :noResultsLabel="'No results'"
                  :limitedOptionsLabel="'More'"
                  :noOptionsLabel="'None'"
                  :selected-label="'Selected'"
                  :user-input-label="'Custom'"
                  :optionalLabel="''"
                />
                <span v-if="errorBag.month" class="text-sm text-red-600 dark:text-red-400">
                  {{ errorBag.month }}
                </span>
              </div>
              <NeTextInput
                v-model.trim="formYear"
                label="Year"
                placeholder="e.g. 2026"
                :invalidMessage="errorBag.year"
              />
            </div>
          </template>

          <!-- Interval field -->
          <NeTextInput
            v-if="isInterval"
            v-model.trim="formInterval"
            label="Interval (minutes)"
            placeholder="1–1440"
            :invalidMessage="errorBag.interval"
          />
        </template>
      </div>

      <!-- Actions -->
      <div class="mt-6 flex justify-end gap-3">
        <NeButton kind="tertiary" @click="showDrawer = false">Cancel</NeButton>
        <NeButton kind="primary" :loading="saving" :disabled="saving" @click="saveTask">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ isEditing ? 'Save Changes' : 'Add Task' }}
        </NeButton>
      </div>
    </NeSideDrawer>

    <!-- Delete Modal -->
    <NeModal
      :visible="showDeleteModal"
      kind="warning"
      title="Delete Schedule Task"
      :primaryLabel="'Delete'"
      :primaryButtonDisabled="isDeleting"
      :primaryButtonLoading="isDeleting"
      :close-aria-label="'Close'"
      @primaryClick="deleteTask"
      @close="showDeleteModal = false"
    >
      Are you sure you want to delete schedule task
      <strong>{{ deletingName }}</strong>? This action cannot be undone.
    </NeModal>
  </div>
</template>
