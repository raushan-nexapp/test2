<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import DeleteModal from '@/components/DeleteModal.vue'
import VRFDrawer from '@/components/standalone/vrf/vrf_drawer.vue'
import {
  NeHeading,
  NeButton,
  NeBadge,
  NeToggle,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeSkeleton,
  NeEmptyState
} from '@nethesis/vue-components'

// ---- Types ----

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

interface VRFStatusItem {
  name: string
  table_id: string
  state: string
  interfaces: string[]
  routes: number
  bgp_configured: boolean
}

// ---- State ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listVrf, getVrfStatus, deleteVrf, setVrf } = useNsBonding()

const loading = ref(true)
const vrfList = ref<VRFItem[]>([])
const vrfStatus = ref<Record<string, VRFStatusItem>>({})

const vrfEnabled = ref(localStorage.getItem('vrf_enabled') === '1')
const togglingGlobal = ref(false)

const showDrawer = ref(false)
const selectedItem = ref<VRFItem | null>(null)
const showDeleteModal = ref(false)
const itemToDelete = ref<VRFItem | null>(null)

// ---- Data Loading ----

async function loadData() {
  loading.value = true
  try {
    const [listRes, statusRes] = await Promise.allSettled([
      listVrf(),
      getVrfStatus()
    ])

    if (listRes.status === 'fulfilled' && listRes.value?.result) {
      vrfList.value = listRes.value.result
    }

    if (statusRes.status === 'fulfilled' && statusRes.value?.result) {
      const statusMap: Record<string, VRFStatusItem> = {}
      for (const s of statusRes.value.result) {
        statusMap[s.name] = s
      }
      vrfStatus.value = statusMap
    }
    // Auto-enable if VRFs exist
    if (vrfList.value.length > 0) {
      vrfEnabled.value = true
      localStorage.setItem('vrf_enabled', '1')
    }
  } catch {
    // individual failures handled by allSettled
  } finally {
    loading.value = false
  }
}

// ---- Global Toggle ----

function toggleGlobalVrf(val: boolean) {
  vrfEnabled.value = val
  localStorage.setItem('vrf_enabled', val ? '1' : '0')
  if (val) {
    loadData()
  }
}

// ---- Actions ----

function openAddDrawer() {
  selectedItem.value = null
  showDrawer.value = true
}

function openEditDrawer(item: VRFItem) {
  selectedItem.value = item
  showDrawer.value = true
}

function closeDrawer() {
  selectedItem.value = null
  showDrawer.value = false
}

function openDeleteModal(item: VRFItem) {
  itemToDelete.value = item
  showDeleteModal.value = true
}

async function performDelete() {
  if (!itemToDelete.value) return
  await deleteVrf(itemToDelete.value.name)
  notificationsStore.createNotification({
    title: t('common.success'),
    description: 'VRF deleted successfully.',
    kind: 'success'
  })
  itemToDelete.value = null
  await loadData()
}

function getStatusForVrf(name: string): VRFStatusItem | undefined {
  return vrfStatus.value[name]
}

function getStateBadge(name: string): { kind: string; label: string } {
  const status = getStatusForVrf(name)
  if (!status) return { kind: 'secondary', label: 'Unknown' }
  if (status.state === 'up') return { kind: 'success', label: 'Up' }
  if (status.state === 'down') return { kind: 'error', label: 'Down' }
  if (status.state === 'not_found') return { kind: 'warning', label: 'Not Created' }
  return { kind: 'secondary', label: status.state }
}

const togglingVrf = ref<string | null>(null)

async function toggleVrf(vrf: VRFItem) {
  togglingVrf.value = vrf.name
  try {
    const newEnabled = vrf.enabled === '1' ? '0' : '1'
    await setVrf({
      name: vrf.name,
      vrf_id: vrf.vrf_id,
      table_id: vrf.table_id,
      rd: vrf.rd,
      rt_import: vrf.rt_import,
      rt_export: vrf.rt_export,
      interfaces: vrf.interfaces,
      enabled: newEnabled
    })
    notificationsStore.createNotification({
      title: t('common.success'),
      description: `VRF "${vrf.name}" ${newEnabled === '1' ? 'enabled' : 'disabled'}.`,
      kind: 'success'
    })
    await loadData()
  } catch {
    notificationsStore.createNotification({
      title: t('error.generic_error'),
      description: `Failed to toggle VRF "${vrf.name}".`,
      kind: 'error'
    })
  } finally {
    togglingVrf.value = null
  }
}

function onSaved() {
  closeDrawer()
  loadData()
}

onMounted(() => {
  if (vrfEnabled.value) {
    loadData()
  }
})
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-col justify-between md:flex-row md:items-center">
      <NeHeading tag="h3" class="mb-7">VRF Management</NeHeading>
    </div>

    <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
      Configure VRF instances for multi-tenant network isolation with MP-BGP address families.
    </p>

    <!-- Global VRF Enable/Disable -->
    <div class="mb-6 flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
      <NeToggle
        :modelValue="vrfEnabled"
        :disabled="togglingGlobal"
        @update:modelValue="toggleGlobalVrf"
      />
      <div>
        <p class="text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ vrfEnabled ? 'VRF Management Enabled' : 'VRF Management Disabled' }}
        </p>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          {{ vrfEnabled ? 'VRF instances are active and routing traffic.' : 'Enable to start configuring VRF instances.' }}
        </p>
      </div>
    </div>

    <template v-if="vrfEnabled">
      <div class="mb-4 flex items-center gap-3">
        <NeButton kind="primary" @click="openAddDrawer">
          <template #prefix>
            <font-awesome-icon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Add VRF
        </NeButton>
        <NeButton kind="secondary" @click="loadData">
          <template #prefix>
            <font-awesome-icon :icon="['fas', 'arrows-rotate']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Refresh
        </NeButton>
      </div>

      <NeSkeleton v-if="loading" :lines="6" size="lg" />

      <NeEmptyState
        v-else-if="vrfList.length === 0"
        title="No VRF instances"
        description="Create a VRF to isolate tenant traffic with dedicated routing tables."
        :icon="['fas', 'network-wired']"
      >
        <NeButton kind="primary" @click="openAddDrawer">Add VRF</NeButton>
      </NeEmptyState>

      <div v-else class="overflow-x-auto">
        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>Name</NeTableHeadCell>
            <NeTableHeadCell>VRF ID</NeTableHeadCell>
            <NeTableHeadCell>Table ID</NeTableHeadCell>
            <NeTableHeadCell>RD</NeTableHeadCell>
            <NeTableHeadCell>RT Import</NeTableHeadCell>
            <NeTableHeadCell>RT Export</NeTableHeadCell>
            <NeTableHeadCell>Interfaces</NeTableHeadCell>
            <NeTableHeadCell>State</NeTableHeadCell>
            <NeTableHeadCell>Routes</NeTableHeadCell>
            <NeTableHeadCell>BGP</NeTableHeadCell>
            <NeTableHeadCell>{{ t('common.actions') }}</NeTableHeadCell>
          </NeTableHead>

          <NeTableBody>
            <NeTableRow v-for="vrf in vrfList" :key="vrf.name">
              <NeTableCell>
                <strong>{{ vrf.name }}</strong>
              </NeTableCell>
              <NeTableCell>{{ vrf.vrf_id }}</NeTableCell>
              <NeTableCell>{{ vrf.table_id }}</NeTableCell>
              <NeTableCell class="font-mono text-xs">{{ vrf.rd }}</NeTableCell>
              <NeTableCell class="font-mono text-xs">{{ vrf.rt_import }}</NeTableCell>
              <NeTableCell class="font-mono text-xs">{{ vrf.rt_export }}</NeTableCell>
              <NeTableCell>
                <div class="flex flex-wrap gap-1">
                  <NeBadge
                    v-for="iface in (vrf.interfaces || [])"
                    :key="iface"
                    :text="iface"
                    kind="secondary"
                    size="sm"
                  />
                  <span v-if="!vrf.interfaces || vrf.interfaces.length === 0" class="text-gray-400">-</span>
                </div>
              </NeTableCell>
              <NeTableCell>
                <NeBadge
                  :text="getStateBadge(vrf.name).label"
                  :kind="getStateBadge(vrf.name).kind as any"
                  size="sm"
                />
              </NeTableCell>
              <NeTableCell>{{ getStatusForVrf(vrf.name)?.routes ?? '-' }}</NeTableCell>
              <NeTableCell>
                <NeBadge
                  v-if="getStatusForVrf(vrf.name)?.bgp_configured"
                  text="Configured"
                  kind="success"
                  size="sm"
                />
                <span v-else class="text-gray-400">-</span>
              </NeTableCell>
              <NeTableCell>
                <div class="flex gap-2">
                  <NeButton kind="tertiary" size="lg" @click="openEditDrawer(vrf)">
                    <template #prefix>
                      <font-awesome-icon :icon="['fas', 'pen-to-square']" class="h-4 w-4" />
                    </template>
                    {{ t('common.edit') }}
                  </NeButton>
                  <NeButton kind="tertiary" size="lg" @click="openDeleteModal(vrf)">
                    <template #prefix>
                      <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4" />
                    </template>
                    {{ t('common.delete') }}
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>
  </div>

  <VRFDrawer
    :is-shown="showDrawer"
    :item-to-edit="selectedItem"
    @close="closeDrawer"
    @saved="onSaved"
  />

  <DeleteModal
    :visible="showDeleteModal"
    title="Delete VRF"
    :deleteButtonLabel="t('common.delete')"
    errorNotificationTitle="Cannot delete VRF"
    :deleteFunction="performDelete"
    @close="showDeleteModal = false"
    @reloadData="loadData"
  >
    Are you sure you want to delete VRF "{{ itemToDelete?.name }}"? This will remove the VRF
    device, unbind interfaces, and delete the associated BGP configuration.
  </DeleteModal>
</template>
