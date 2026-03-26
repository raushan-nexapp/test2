<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationsStore } from '@/stores/notifications'
import { useNsBonding } from '@/composables/useNsBonding'
import { TENANT_DEFAULTS } from '@/constants/nsBonding'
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
  NeToggle,
  NeBadge
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listTenants, addTenant, editTenant, deleteTenant, applyTenantQos } = useNsBonding()

// State
const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const recalculating = ref(false)
const error = ref({ title: '', description: '' })
const tenants = ref<any[]>([])

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const editingId = ref('')

// Delete confirmation
const showDeleteConfirm = ref(false)
const deletingId = ref('')
const deletingName = ref('')

// Form fields
const formName = ref('')
const formSrcIp = ref('')
const formBandwidth = ref(TENANT_DEFAULTS.bandwidth)
const formPriority = ref(TENANT_DEFAULTS.priority)
const formEnabled = ref(true)
const formDescription = ref('')

// Validation
const errorBag = ref<Record<string, string>>({})

// Fair share result
const lastAllocation = ref<Record<string, string> | null>(null)

async function fetchData() {
  try {
    loading.value = true
    error.value = { title: '', description: '' }

    const res = await listTenants()
    if (res.error) {
      error.value = {
        title: t('Error loading tenants'),
        description: typeof res.error === 'string' ? res.error : JSON.stringify(res.error)
      }
    } else {
      const result = res.result ?? []
      tenants.value = Array.isArray(result) ? result : []
    }
  } catch (err: any) {
    error.value = {
      title: t('Error loading tenants'),
      description: err.toString()
    }
  } finally {
    loading.value = false
  }
}

function openAddDrawer() {
  isEditing.value = false
  editingId.value = ''
  resetForm()
  showDrawer.value = true
}

function openEditDrawer(tenant: any) {
  isEditing.value = true
  editingId.value = tenant.id

  formName.value = tenant.name || ''
  formSrcIp.value = tenant.src_ip || ''
  formBandwidth.value = tenant.bandwidth || TENANT_DEFAULTS.bandwidth
  formPriority.value = tenant.priority || TENANT_DEFAULTS.priority
  formEnabled.value = tenant.enabled !== '0'
  formDescription.value = tenant.description || ''

  showDrawer.value = true
}

function resetForm() {
  formName.value = ''
  formSrcIp.value = ''
  formBandwidth.value = TENANT_DEFAULTS.bandwidth
  formPriority.value = TENANT_DEFAULTS.priority
  formEnabled.value = true
  formDescription.value = ''
  errorBag.value = {}
}

function validate(): boolean {
  errorBag.value = {}

  if (!isEditing.value) {
    if (!formName.value.trim()) {
      errorBag.value.name = t('Name is required')
    } else if (!/^[a-zA-Z0-9_]+$/.test(formName.value)) {
      errorBag.value.name = t('Name must contain only letters, numbers, and underscores')
    }
  }

  if (!formSrcIp.value.trim()) {
    errorBag.value.src_ip = t('Subnet (CIDR) is required')
  } else if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\/\d{1,2}$/.test(formSrcIp.value)) {
    errorBag.value.src_ip = t('Must be a valid CIDR (e.g. 10.0.1.0/24)')
  }

  if (formBandwidth.value && !/^\d+(kbit|mbit|gbit)$/i.test(formBandwidth.value)) {
    errorBag.value.bandwidth = t('Invalid format. Use e.g. 10mbit, 1gbit, 500kbit')
  }

  const priority = parseInt(formPriority.value)
  if (isNaN(priority) || priority < 1 || priority > 100) {
    errorBag.value.priority = t('Priority must be between 1 and 100')
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveTenant() {
  if (!validate()) return

  saving.value = true
  error.value = { title: '', description: '' }

  const data: Record<string, any> = {
    src_ip: formSrcIp.value,
    bandwidth: formBandwidth.value,
    priority: formPriority.value,
    enabled: formEnabled.value ? '1' : '0',
    description: formDescription.value
  }

  try {
    let response
    if (isEditing.value) {
      data.id = editingId.value
      response = await editTenant(data)
    } else {
      data.name = formName.value
      response = await addTenant(data)
    }

    const validation = (response as any)?.validation
    if (validation) {
      const validationErrors = validation.errors || (Array.isArray(validation) ? validation : [])
      for (const ve of validationErrors) {
        if (ve.parameter) errorBag.value[ve.parameter] = ve.message
      }
      if (Object.keys(errorBag.value).length > 0) {
        saving.value = false
        return
      }
    }

    if (response.error) {
      error.value = {
        title: t('Error saving tenant'),
        description: typeof response.error === 'string' ? response.error : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: isEditing.value ? t('Tenant updated successfully') : t('Tenant created successfully'),
        kind: 'success'
      })
      showDrawer.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error saving tenant'),
      description: err.toString()
    }
  } finally {
    saving.value = false
  }
}

function confirmDelete(tenant: any) {
  deletingId.value = tenant.id
  deletingName.value = tenant.name
  showDeleteConfirm.value = true
}

async function performDelete() {
  deleting.value = true
  try {
    const response = await deleteTenant(deletingId.value)
    if (response.error) {
      error.value = {
        title: t('Error deleting tenant'),
        description: typeof response.error === 'string' ? response.error : JSON.stringify(response.error)
      }
    } else {
      notificationsStore.createNotification({
        title: t('Success'),
        description: t('Tenant deleted successfully'),
        kind: 'success'
      })
      showDeleteConfirm.value = false
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error deleting tenant'),
      description: err.toString()
    }
  } finally {
    deleting.value = false
  }
}

async function recalculateFairShare() {
  recalculating.value = true
  error.value = { title: '', description: '' }
  try {
    const res = await applyTenantQos()
    const resAny = res.result as any
    if (res.error) {
      error.value = {
        title: t('Error recalculating fair share'),
        description: typeof res.error === 'string' ? res.error : JSON.stringify(res.error)
      }
    } else if (resAny?.error) {
      // Backend returned error inside result (legacy format)
      error.value = {
        title: t('Error recalculating fair share'),
        description: String(resAny.error)
      }
    } else if (resAny?.success && resAny?.allocations) {
      lastAllocation.value = resAny.allocations
      notificationsStore.createNotification({
        title: t('Success'),
        description: t('Fair-share bandwidth recalculated across {count} tenants', { count: Object.keys(resAny.allocations).length }),
        kind: 'success'
      })
      await fetchData()
    }
  } catch (err: any) {
    error.value = {
      title: t('Error recalculating fair share'),
      description: err.toString()
    }
  } finally {
    recalculating.value = false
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
              'Define per-subnet tenants for fair-share QoS bandwidth allocation. Each tenant gets bandwidth proportional to its priority weight.'
            )
          }}
        </p>
        <div class="flex gap-3">
          <NeButton
            v-if="tenants.length > 0"
            kind="secondary"
            :disabled="recalculating"
            :loading="recalculating"
            @click="recalculateFairShare"
          >
            <template #prefix>
              <font-awesome-icon :icon="['fas', 'calculator']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ t('Recalculate Fair Share') }}
          </NeButton>
          <NeButton kind="primary" @click="openAddDrawer">
            <template #prefix>
              <font-awesome-icon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ t('Add Tenant') }}
          </NeButton>
        </div>
      </div>

      <!-- Fair share allocation result -->
      <NeInlineNotification
        v-if="lastAllocation"
        kind="info"
        :title="t('Fair Share Allocation')"
        :description="Object.entries(lastAllocation).map(([n, bw]) => `${n}: ${bw}`).join(' | ')"
        :closeAriaLabel="t('common.close')"
        @close="lastAllocation = null"
      />

      <div v-if="tenants.length === 0" class="py-8 text-center">
        <font-awesome-icon
          :icon="['fas', 'building']"
          class="mb-3 h-12 w-12 text-gray-300 dark:text-gray-600"
          aria-hidden="true"
        />
        <p class="text-sm text-gray-500 dark:text-gray-400">
          {{ t('No tenants configured. Click "Add Tenant" to create one.') }}
        </p>
      </div>

      <NeTable v-else cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Subnet') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Bandwidth') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Priority') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="tenant in tenants" :key="tenant.id">
            <NeTableCell :data-label="t('Name')">
              <div>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ tenant.name }}</span>
                <p v-if="tenant.description" class="text-xs text-gray-500 dark:text-gray-400">
                  {{ tenant.description }}
                </p>
              </div>
            </NeTableCell>
            <NeTableCell :data-label="t('Subnet')">
              <span class="font-mono text-sm text-gray-900 dark:text-gray-100">{{ tenant.src_ip }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Bandwidth')">
              <span class="font-mono text-sm text-gray-900 dark:text-gray-100">
                {{ tenant.bandwidth || '-' }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="t('Priority')">
              <span class="text-sm text-gray-900 dark:text-gray-100">{{ tenant.priority }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('Status')">
              <NeBadge
                :kind="tenant.enabled === '1' ? 'success' : 'secondary'"
                :text="tenant.enabled === '1' ? t('Enabled') : t('Disabled')"
              />
            </NeTableCell>
            <NeTableCell :data-label="t('Actions')">
              <div class="flex gap-2">
                <NeButton kind="tertiary" size="sm" @click="openEditDrawer(tenant)">
                  <template #prefix>
                    <font-awesome-icon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                  </template>
                  {{ t('Edit') }}
                </NeButton>
                <NeButton kind="tertiary" size="sm" @click="confirmDelete(tenant)">
                  <template #prefix>
                    <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  </template>
                  {{ t('Delete') }}
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </template>

    <!-- Add/Edit Drawer -->
    <NeSideDrawer
      :is-shown="showDrawer"
      :title="isEditing ? t('Edit Tenant') : t('Add Tenant')"
      @close="closeDrawer"
    >
      <div class="space-y-6">
        <NeInlineNotification
          v-if="error.title && showDrawer"
          kind="error"
          :title="error.title"
          :description="error.description"
        />

        <NeTextInput
          v-if="!isEditing"
          v-model="formName"
          :label="t('Tenant Name')"
          :placeholder="t('e.g. engineering')"
          :invalidMessage="errorBag.name || ''"
          :isInvalid="!!errorBag.name"
        />

        <NeTextInput
          v-model="formSrcIp"
          :label="t('Subnet (CIDR)')"
          :placeholder="t('e.g. 10.0.1.0/24')"
          :invalidMessage="errorBag.src_ip || ''"
          :isInvalid="!!errorBag.src_ip"
        />

        <NeTextInput
          v-model="formBandwidth"
          :label="t('Bandwidth')"
          :placeholder="t('e.g. 10mbit, 1gbit')"
          :invalidMessage="errorBag.bandwidth || ''"
          :isInvalid="!!errorBag.bandwidth"
        />
        <p class="-mt-4 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Manual limit. Use "Recalculate Fair Share" to auto-calculate from total QoS bandwidth.') }}
        </p>

        <NeTextInput
          v-model="formPriority"
          :label="t('Priority Weight (1-100)')"
          :placeholder="t('e.g. 50')"
          :invalidMessage="errorBag.priority || ''"
          :isInvalid="!!errorBag.priority"
        />
        <p class="-mt-4 text-xs text-gray-500 dark:text-gray-400">
          {{ t('Higher priority = larger share when using fair-share recalculation.') }}
        </p>

        <NeToggle
          v-model="formEnabled"
          :label="formEnabled ? t('Enabled') : t('Disabled')"
          :topLabel="t('Status')"
        />

        <NeTextInput
          v-model="formDescription"
          :label="t('Description (optional)')"
          :placeholder="t('e.g. Engineering team subnet')"
        />

        <hr />

        <div class="flex justify-end gap-4">
          <NeButton kind="tertiary" @click="closeDrawer">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton kind="primary" :disabled="saving" :loading="saving" @click="saveTenant">
            <template #prefix>
              <font-awesome-icon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ isEditing ? t('common.save') : t('Add') }}
          </NeButton>
        </div>
      </div>
    </NeSideDrawer>

    <!-- Delete Confirmation -->
    <Teleport to="body">
      <div
        v-if="showDeleteConfirm"
        class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50"
        @click.self="showDeleteConfirm = false"
      >
        <div class="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-gray-800">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
            {{ t('Delete Tenant') }}
          </h3>
          <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">
            {{ t('Are you sure you want to delete tenant "{name}"? This will also remove its linked steering policy.', { name: deletingName }) }}
          </p>
          <div class="mt-4 flex justify-end gap-3">
            <NeButton kind="tertiary" @click="showDeleteConfirm = false">
              {{ t('common.cancel') }}
            </NeButton>
            <NeButton kind="danger" :disabled="deleting" :loading="deleting" @click="performDelete">
              {{ t('Delete') }}
            </NeButton>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
