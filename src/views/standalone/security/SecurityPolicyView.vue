<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onMounted, ref } from 'vue'
import {
  NeHeading, NeButton, NeSkeleton,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell,
  NeInlineNotification, NeBadge, NeToggle
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import CreateOrEditPolicyDrawer from '@/components/standalone/security_policy/CreateOrEditPolicyDrawer.vue'
import DeletePolicyModal from '@/components/standalone/security_policy/DeletePolicyModal.vue'
import ZoneSecurityCard from '@/components/standalone/security_policy/ZoneSecurityCard.vue'
import PolicyAuditLog from '@/components/standalone/security_policy/PolicyAuditLog.vue'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const loading = ref(true)
const applying = ref(false)
const policies = ref<any[]>([])
const error = ref('')

// Drawers
const showPolicyDrawer = ref(false)
const showDeleteModal = ref(false)
const editingPolicy = ref<any>(null)
const deletingPolicy = ref<any>(null)

const fetchData = async () => {
  try {
    loading.value = true
    const res = await ubusCall('ns.secpolicy', 'list-policies', {})
    policies.value = res.data?.policies || []
  } catch (err: any) {
    error.value = err?.message || 'Failed to load policies'
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)

const togglePolicy = async (policy: any) => {
  try {
    const method = policy.enabled === '1' ? 'disable-policy' : 'enable-policy'
    const res = await ubusCall('ns.secpolicy', method, { id: policy.id })
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || 'Failed to toggle policy.', kind: 'error' })
    }
    await fetchData()
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to toggle policy.', kind: 'error' })
  }
}

const applyPolicies = async () => {
  try {
    applying.value = true
    const res = await ubusCall('ns.secpolicy', 'apply-policies', {})
    if (!res.data?.error) {
      const applied = res.data?.applied || 0
      const services = res.data?.services_updated || []
      notificationsStore.createNotification({
        title: 'Success',
        description: `${applied} policies applied. Services updated: ${services.join(', ') || 'none'}.`,
        kind: 'success'
      })
    } else {
      notificationsStore.createNotification({
        title: 'Error',
        description: res.data.message || 'Failed to apply policies.',
        kind: 'error'
      })
    }
  } catch (err: any) {
    notificationsStore.createNotification({
      title: 'Error',
      description: err?.message || 'Failed to apply policies.',
      kind: 'error'
    })
  } finally {
    applying.value = false
  }
}

const onPolicySaved = () => {
  showPolicyDrawer.value = false
  fetchData()
}

const onPolicyDeleted = () => {
  showDeleteModal.value = false
  fetchData()
}

// Export (#32)
const exporting = ref(false)
const exportConfig = async () => {
  try {
    exporting.value = true
    const res = await ubusCall('ns.secpolicy', 'export-config', {})
    const data = res.data || {}
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `nexappos-security-config-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    notificationsStore.createNotification({
      title: t('common.success'),
      description: t('standalone.security_policy.export_success'),
      kind: 'success'
    })
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: err?.message || 'Export failed',
      kind: 'error'
    })
  } finally {
    exporting.value = false
  }
}

const reordering = ref(false)

const movePolicyUp = async (index: number) => {
  if (index <= 0 || reordering.value) return
  reordering.value = true
  try {
    const arr = [...policies.value]
    const tmp = arr[index]
    arr[index] = arr[index - 1]
    arr[index - 1] = tmp
    policies.value = arr
    const order = arr.map((p: any) => p.id)
    const res = await ubusCall('ns.secpolicy', 'reorder-policies', { order })
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || 'Failed to reorder.', kind: 'error' })
    }
    await fetchData()
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to reorder.', kind: 'error' })
    await fetchData()
  } finally {
    reordering.value = false
  }
}

const movePolicyDown = async (index: number) => {
  if (index >= policies.value.length - 1 || reordering.value) return
  reordering.value = true
  try {
    const arr = [...policies.value]
    const tmp = arr[index]
    arr[index] = arr[index + 1]
    arr[index + 1] = tmp
    policies.value = arr
    const order = arr.map((p: any) => p.id)
    const res = await ubusCall('ns.secpolicy', 'reorder-policies', { order })
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || 'Failed to reorder.', kind: 'error' })
    }
    await fetchData()
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to reorder.', kind: 'error' })
    await fetchData()
  } finally {
    reordering.value = false
  }
}
</script>

<template>
  <div class="flex flex-col">
    <div class="flex items-center justify-between mb-7">
      <NeHeading tag="h3">{{ t('Security Policies') }}</NeHeading>
      <div class="flex gap-3">
        <NeButton kind="tertiary" :loading="exporting" @click="exportConfig">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'download']" class="h-4 w-4" />
          </template>
          {{ t('standalone.security_policy.export_config') }}
        </NeButton>
        <NeButton kind="secondary" :loading="applying" @click="applyPolicies">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'bolt']" class="h-4 w-4" />
          </template>
          Apply Policies
        </NeButton>
        <NeButton kind="primary" @click="editingPolicy = null; showPolicyDrawer = true">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" />
          </template>
          Add Policy
        </NeButton>
      </div>
    </div>

    <NeInlineNotification v-if="error" kind="error" title="Error" :description="error" class="mb-4" />
    <NeSkeleton v-if="loading" :lines="8" size="lg" />

    <template v-else>
      <NeTable cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>Name</NeTableHeadCell>
          <NeTableHeadCell>Source Zone</NeTableHeadCell>
          <NeTableHeadCell>Dest Zone</NeTableHeadCell>
          <NeTableHeadCell>Profile Group</NeTableHeadCell>
          <NeTableHeadCell>Action</NeTableHeadCell>
          <NeTableHeadCell>Log</NeTableHeadCell>
          <NeTableHeadCell>Status</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(policy, index) in policies" :key="policy.id">
            <NeTableCell>{{ policy.priority || index + 1 }}</NeTableCell>
            <NeTableCell>{{ policy.name || policy.id }}</NeTableCell>
            <NeTableCell>
              <NeBadge :text="policy.src_zone || 'any'" kind="info" />
            </NeTableCell>
            <NeTableCell>
              <NeBadge :text="policy.dst_zone || 'any'" kind="info" />
            </NeTableCell>
            <NeTableCell>
              <NeBadge v-if="policy.profile_group" :text="policy.profile_group" kind="warning" />
              <span v-else class="text-gray-400">none</span>
            </NeTableCell>
            <NeTableCell>
              <NeBadge :text="policy.action || 'accept'"
                :kind="policy.action === 'deny' ? 'error' : policy.action === 'monitor' ? 'warning' : 'success'" />
            </NeTableCell>
            <NeTableCell>{{ policy.log === '1' ? 'Yes' : 'No' }}</NeTableCell>
            <NeTableCell>
              <NeToggle
                :modelValue="policy.enabled === '1'"
                @update:modelValue="togglePolicy(policy)"
                :label="policy.enabled === '1' ? 'On' : 'Off'" />
            </NeTableCell>
            <NeTableCell>
              <div class="flex gap-1 items-center">
                <NeButton
                  kind="tertiary"
                  size="sm"
                  :disabled="index === 0 || reordering"
                  @click="movePolicyUp(index)"
                  title="Move up">
                  <FontAwesomeIcon :icon="['fas', 'arrow-up']" class="h-3.5 w-3.5" />
                </NeButton>
                <NeButton
                  kind="tertiary"
                  size="sm"
                  :disabled="index === policies.length - 1 || reordering"
                  @click="movePolicyDown(index)"
                  title="Move down">
                  <FontAwesomeIcon :icon="['fas', 'arrow-down']" class="h-3.5 w-3.5" />
                </NeButton>
                <NeButton kind="tertiary" size="sm" @click="editingPolicy = policy; showPolicyDrawer = true">
                  <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" />
                </NeButton>
                <NeButton kind="tertiary" size="sm" @click="deletingPolicy = policy; showDeleteModal = true">
                  <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4" />
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>

      <div v-if="policies.length === 0" class="mt-4 text-sm text-gray-500">
        No security policies configured. Add a policy to enforce security profiles on traffic flows.
      </div>
    </template>

    <!-- #49: Per-zone security dashboard -->
    <ZoneSecurityCard class="mt-6" />

    <!-- #51: Security policy audit log -->
    <PolicyAuditLog class="mt-6" />

    <CreateOrEditPolicyDrawer
      :is-shown="showPolicyDrawer"
      :editing="editingPolicy"
      @close="showPolicyDrawer = false"
      @saved="onPolicySaved" />

    <DeletePolicyModal
      :visible="showDeleteModal"
      :item="deletingPolicy"
      @close="showDeleteModal = false"
      @deleted="onPolicyDeleted" />
  </div>
</template>
