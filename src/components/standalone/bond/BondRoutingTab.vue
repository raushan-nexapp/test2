<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Dynamic Routing Tab — BGP + OSPF configuration and status
-->

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import {
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeButton,
  NeBadge,
  NeTextInput,
  NeToggle,
  NeInlineNotification,
  NeSkeleton,
  NeCombobox,
  type NeComboboxOption
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import DeleteModal from '@/components/DeleteModal.vue'

// ---- Types ----

interface BGPNeighborRow {
  name: string
  neighbor_ip: string
  neighbor_as: string
  interface?: string
  password?: string
  enabled?: string
}

interface BGPNetworkRow {
  name: string
  network: string
}

interface OSPFNetworkRow {
  name: string
  network: string
  area: string
}

interface OSPFInterfaceRow {
  name: string
  interface: string
  cost?: string
  network_type?: string
  hello_interval?: string
  dead_interval?: string
  passive?: string
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const uciChangesStore = useUciPendingChangesStore()
const {
  getBgpConfig, setBgpConfig, addBgpNeighbor, editBgpNeighbor, deleteBgpNeighbor,
  addBgpNetwork, editBgpNetwork, deleteBgpNetwork, getBgpStatus,
  getOspfConfig, setOspfConfig, addOspfNetwork, editOspfNetwork, deleteOspfNetwork,
  addOspfInterface, editOspfInterface, deleteOspfInterface, getOspfStatus,
  listRoutingInterfaces
} = useNsBonding()

// ---- Loading / Error ----

const pageLoading = ref(true)
const bgpSaving = ref(false)
const ospfSaving = ref(false)
const bgpError = ref({ title: '', description: '' })
const ospfError = ref({ title: '', description: '' })

// ---- Active Section ----

const activeSection = ref<'bgp' | 'ospf'>('bgp')

// ---- BGP State ----

const bgpEnabled = ref(false)
const bgpRouterAs = ref('')
const bgpRouterId = ref('')
const bgpRedistConnected = ref(false)
const bgpRedistStatic = ref(false)
const bgpNeighbors = ref<BGPNeighborRow[]>([])
const bgpNetworks = ref<BGPNetworkRow[]>([])
const bgpStatusData = ref<Record<string, any> | null>(null)

// BGP neighbor form
const showBgpNeighborForm = ref(false)
const editingBgpNeighbor = ref<BGPNeighborRow | null>(null)
const bgpNeighborForm = ref({
  name: '',
  neighbor_ip: '',
  neighbor_as: '',
  interface: '',
  password: '',
  enabled: '1'
})

// BGP network form
const showBgpNetworkForm = ref(false)
const editingBgpNetwork = ref<BGPNetworkRow | null>(null)
const bgpNetworkForm = ref({ name: '', network: '' })

// ---- OSPF State ----

const ospfEnabled = ref(false)
const ospfRouterId = ref('')
const ospfRedistConnected = ref(false)
const ospfRedistStatic = ref(false)
const ospfRedistKernel = ref(false)
const ospfNetworks = ref<OSPFNetworkRow[]>([])
const ospfInterfaces = ref<OSPFInterfaceRow[]>([])
const ospfStatusData = ref<Record<string, any> | null>(null)

// OSPF network form
const showOspfNetworkForm = ref(false)
const editingOspfNetwork = ref<OSPFNetworkRow | null>(null)
const ospfNetworkForm = ref({ name: '', network: '', area: '0' })

// OSPF interface form
const showOspfInterfaceForm = ref(false)
const editingOspfInterface = ref<OSPFInterfaceRow | null>(null)
const ospfInterfaceForm = ref({
  name: '',
  interface: '',
  cost: '10',
  network_type: 'broadcast',
  hello_interval: '10',
  dead_interval: '40',
  passive: '0'
})

// ---- Routing Interfaces (for combobox) ----

const routingInterfaces = ref<NeComboboxOption[]>([])

// Delete modal
const showDeleteModal = ref(false)
const deleteTarget = ref<{ type: string; name: string; label: string } | null>(null)

// ---- OSPF network type options ----

const ospfNetworkTypeOptions: NeComboboxOption[] = [
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'point-to-point', label: 'Point-to-Point' },
  { id: 'point-to-multipoint', label: 'Point-to-Multipoint' },
  { id: 'non-broadcast', label: 'Non-Broadcast (NBMA)' }
]

// ---- Fetch ----

async function fetchAll() {
  pageLoading.value = true
  try {
    const [bgpRes, ospfRes, ifRes] = await Promise.all([
      getBgpConfig(),
      getOspfConfig(),
      listRoutingInterfaces()
    ])

    // BGP
    const bgp = (bgpRes?.result ?? bgpRes) as any
    if (bgp) {
      bgpEnabled.value = bgp.enabled === '1'
      bgpRouterAs.value = bgp.router_as || ''
      bgpRouterId.value = bgp.router_id || ''
      bgpRedistConnected.value = bgp.redistribute_connected === '1'
      bgpRedistStatic.value = bgp.redistribute_static === '1'
      bgpNeighbors.value = bgp.neighbors || []
      bgpNetworks.value = bgp.networks || []
    }

    // OSPF
    const ospf = (ospfRes?.result ?? ospfRes) as any
    if (ospf) {
      ospfEnabled.value = ospf.enabled === '1'
      ospfRouterId.value = ospf.router_id || ''
      ospfRedistConnected.value = ospf.redistribute_connected === '1'
      ospfRedistStatic.value = ospf.redistribute_static === '1'
      ospfRedistKernel.value = ospf.redistribute_kernel === '1'
      ospfNetworks.value = ospf.networks || []
      ospfInterfaces.value = ospf.interfaces || []
    }

    // Interfaces
    const ifData = (ifRes?.result ?? ifRes) as any
    if (ifData?.interfaces) {
      routingInterfaces.value = ifData.interfaces.map((i: any) => ({
        id: i.name,
        label: i.label || i.name
      }))
    }
  } catch (err: any) {
    bgpError.value = { title: 'Error', description: err?.message || 'Failed to load routing config' }
  } finally {
    pageLoading.value = false
  }
}

async function fetchBgpStatus() {
  try {
    const res = await getBgpStatus()
    bgpStatusData.value = res?.result ?? res ?? null
  } catch {
    bgpStatusData.value = { status: 'not_available' }
  }
}

async function fetchOspfStatus() {
  try {
    const res = await getOspfStatus()
    ospfStatusData.value = res?.result ?? res ?? null
  } catch {
    ospfStatusData.value = { status: 'not_available' }
  }
}

// ---- BGP Save ----

async function saveBgpConfig() {
  bgpSaving.value = true
  bgpError.value = { title: '', description: '' }
  try {
    const res = await setBgpConfig({
      enabled: bgpEnabled.value ? '1' : '0',
      router_as: bgpRouterAs.value,
      router_id: bgpRouterId.value,
      redistribute_connected: bgpRedistConnected.value ? '1' : '0',
      redistribute_static: bgpRedistStatic.value ? '1' : '0'
    })
    if (res?.error) {
      bgpError.value = { title: 'Error', description: typeof res.error === 'string' ? res.error : res.error.message }
      return
    }
    notificationsStore.createNotification({ title: 'BGP Configuration Saved', kind: 'success' })
    await uciChangesStore.getChanges()
    fetchBgpStatus()
  } catch (err: any) {
    bgpError.value = { title: 'Error', description: err?.message || 'Failed to save BGP config' }
  } finally {
    bgpSaving.value = false
  }
}

// ---- BGP Neighbor CRUD ----

function openAddBgpNeighbor() {
  editingBgpNeighbor.value = null
  bgpNeighborForm.value = { name: '', neighbor_ip: '', neighbor_as: '', interface: '', password: '', enabled: '1' }
  showBgpNeighborForm.value = true
}

function openEditBgpNeighbor(n: BGPNeighborRow) {
  editingBgpNeighbor.value = n
  bgpNeighborForm.value = { ...n, password: n.password || '', interface: n.interface || '', enabled: n.enabled || '1' }
  showBgpNeighborForm.value = true
}

async function saveBgpNeighbor() {
  bgpSaving.value = true
  bgpError.value = { title: '', description: '' }
  try {
    const data = { ...bgpNeighborForm.value }
    const name = data.name || `nbr_${data.neighbor_ip.replace(/\./g, '_')}`
    delete (data as any).name

    let res
    if (editingBgpNeighbor.value) {
      res = await editBgpNeighbor(editingBgpNeighbor.value.name, data)
    } else {
      res = await addBgpNeighbor(name, data)
    }
    if (res?.error) {
      bgpError.value = { title: 'Error', description: typeof res.error === 'string' ? res.error : (res.error as any).message || JSON.stringify(res.error) }
      return
    }
    showBgpNeighborForm.value = false
    notificationsStore.createNotification({ title: editingBgpNeighbor.value ? 'Neighbor Updated' : 'Neighbor Added', kind: 'success' })
    await fetchAll()
  } catch (err: any) {
    bgpError.value = { title: 'Error', description: err?.message || 'Failed to save neighbor' }
  } finally {
    bgpSaving.value = false
  }
}

// ---- BGP Network CRUD ----

function openAddBgpNetwork() {
  editingBgpNetwork.value = null
  bgpNetworkForm.value = { name: '', network: '' }
  showBgpNetworkForm.value = true
}

function openEditBgpNetwork(n: BGPNetworkRow) {
  editingBgpNetwork.value = n
  bgpNetworkForm.value = { ...n }
  showBgpNetworkForm.value = true
}

async function saveBgpNetwork() {
  bgpSaving.value = true
  bgpError.value = { title: '', description: '' }
  try {
    const data = { network: bgpNetworkForm.value.network }
    const name = bgpNetworkForm.value.name || `bgpnet_${bgpNetworkForm.value.network.replace(/[\/.]/g, '_')}`

    let res
    if (editingBgpNetwork.value) {
      res = await editBgpNetwork(editingBgpNetwork.value.name, data)
    } else {
      res = await addBgpNetwork(name, data)
    }
    if (res?.error) {
      bgpError.value = { title: 'Error', description: typeof res.error === 'string' ? res.error : (res.error as any).message || JSON.stringify(res.error) }
      return
    }
    showBgpNetworkForm.value = false
    notificationsStore.createNotification({ title: editingBgpNetwork.value ? 'Network Updated' : 'Network Added', kind: 'success' })
    await fetchAll()
  } catch (err: any) {
    bgpError.value = { title: 'Error', description: err?.message || 'Failed to save network' }
  } finally {
    bgpSaving.value = false
  }
}

// ---- OSPF Save ----

async function saveOspfConfig() {
  ospfSaving.value = true
  ospfError.value = { title: '', description: '' }
  try {
    const res = await setOspfConfig({
      enabled: ospfEnabled.value ? '1' : '0',
      router_id: ospfRouterId.value,
      redistribute_connected: ospfRedistConnected.value ? '1' : '0',
      redistribute_static: ospfRedistStatic.value ? '1' : '0',
      redistribute_kernel: ospfRedistKernel.value ? '1' : '0'
    })
    if (res?.error) {
      ospfError.value = { title: 'Error', description: typeof res.error === 'string' ? res.error : res.error.message }
      return
    }
    notificationsStore.createNotification({ title: 'OSPF Configuration Saved', kind: 'success' })
    await uciChangesStore.getChanges()
    fetchOspfStatus()
  } catch (err: any) {
    ospfError.value = { title: 'Error', description: err?.message || 'Failed to save OSPF config' }
  } finally {
    ospfSaving.value = false
  }
}

// ---- OSPF Network CRUD ----

function openAddOspfNetwork() {
  editingOspfNetwork.value = null
  ospfNetworkForm.value = { name: '', network: '', area: '0' }
  showOspfNetworkForm.value = true
}

function openEditOspfNetwork(n: OSPFNetworkRow) {
  editingOspfNetwork.value = n
  ospfNetworkForm.value = { ...n }
  showOspfNetworkForm.value = true
}

async function saveOspfNetwork() {
  ospfSaving.value = true
  ospfError.value = { title: '', description: '' }
  try {
    const data = { network: ospfNetworkForm.value.network, area: ospfNetworkForm.value.area }
    const name = ospfNetworkForm.value.name || `ospfnet_${ospfNetworkForm.value.network.replace(/[\/.]/g, '_')}`

    let res
    if (editingOspfNetwork.value) {
      res = await editOspfNetwork(editingOspfNetwork.value.name, data)
    } else {
      res = await addOspfNetwork(name, data)
    }
    if (res?.error) {
      ospfError.value = { title: 'Error', description: typeof res.error === 'string' ? res.error : (res.error as any).message || JSON.stringify(res.error) }
      return
    }
    showOspfNetworkForm.value = false
    notificationsStore.createNotification({ title: editingOspfNetwork.value ? 'Network Updated' : 'Network Added', kind: 'success' })
    await fetchAll()
  } catch (err: any) {
    ospfError.value = { title: 'Error', description: err?.message || 'Failed to save OSPF network' }
  } finally {
    ospfSaving.value = false
  }
}

// ---- OSPF Interface CRUD ----

function openAddOspfInterface() {
  editingOspfInterface.value = null
  ospfInterfaceForm.value = { name: '', interface: '', cost: '10', network_type: 'broadcast', hello_interval: '10', dead_interval: '40', passive: '0' }
  showOspfInterfaceForm.value = true
}

function openEditOspfInterface(n: OSPFInterfaceRow) {
  editingOspfInterface.value = n
  ospfInterfaceForm.value = {
    ...n,
    cost: n.cost || '10',
    network_type: n.network_type || 'broadcast',
    hello_interval: n.hello_interval || '10',
    dead_interval: n.dead_interval || '40',
    passive: n.passive || '0'
  }
  showOspfInterfaceForm.value = true
}

async function saveOspfInterface() {
  ospfSaving.value = true
  ospfError.value = { title: '', description: '' }
  try {
    const data = { ...ospfInterfaceForm.value }
    const name = data.name || `ospfif_${data.interface.replace(/[\/.]/g, '_')}`
    delete (data as any).name

    let res
    if (editingOspfInterface.value) {
      res = await editOspfInterface(editingOspfInterface.value.name, data)
    } else {
      res = await addOspfInterface(name, data)
    }
    if (res?.error) {
      ospfError.value = { title: 'Error', description: typeof res.error === 'string' ? res.error : (res.error as any).message || JSON.stringify(res.error) }
      return
    }
    showOspfInterfaceForm.value = false
    notificationsStore.createNotification({ title: editingOspfInterface.value ? 'Interface Updated' : 'Interface Added', kind: 'success' })
    await fetchAll()
  } catch (err: any) {
    ospfError.value = { title: 'Error', description: err?.message || 'Failed to save OSPF interface' }
  } finally {
    ospfSaving.value = false
  }
}

// ---- Delete (generic) ----

function openDelete(type: string, name: string, label: string) {
  deleteTarget.value = { type, name, label }
  showDeleteModal.value = true
}

async function doDelete(): Promise<void> {
  if (!deleteTarget.value) return
  const { type, name } = deleteTarget.value
  let res: any
  switch (type) {
    case 'bgp_neighbor': res = await deleteBgpNeighbor(name); break
    case 'bgp_network': res = await deleteBgpNetwork(name); break
    case 'ospf_network': res = await deleteOspfNetwork(name); break
    case 'ospf_interface': res = await deleteOspfInterface(name); break
    default: return
  }
  if (res?.error) {
    throw new Error(typeof res.error === 'string' ? res.error : (res.error as any).message || 'Delete failed')
  }
  notificationsStore.createNotification({ title: 'Deleted', kind: 'success' })
}

function handleDeleteClose() {
  showDeleteModal.value = false
  deleteTarget.value = null
}

async function handleDeleteReload() {
  deleteTarget.value = null
  await fetchAll()
  await uciChangesStore.getChanges()
}

// ---- Init ----

onMounted(() => {
  fetchAll()
})
</script>

<template>
  <div class="space-y-6">
    <!-- Section Toggle -->
    <div class="flex items-center gap-2 border-b border-gray-200 dark:border-gray-700 pb-3">
      <NeButton
        :kind="activeSection === 'bgp' ? 'primary' : 'tertiary'"
        size="sm"
        @click="activeSection = 'bgp'"
      >
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'network-wired']" class="h-3.5 w-3.5" />
        </template>
        BGP
      </NeButton>
      <NeButton
        :kind="activeSection === 'ospf' ? 'primary' : 'tertiary'"
        size="sm"
        @click="activeSection = 'ospf'"
      >
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'diagram-project']" class="h-3.5 w-3.5" />
        </template>
        OSPF
      </NeButton>
    </div>

    <NeSkeleton v-if="pageLoading" :lines="8" />

    <!-- ======================================= -->
    <!-- BGP SECTION                             -->
    <!-- ======================================= -->
    <template v-if="!pageLoading && activeSection === 'bgp'">
      <NeInlineNotification
        v-if="bgpError.title"
        kind="error"
        :title="bgpError.title"
        :description="bgpError.description"
        class="mb-4"
      />

      <!-- BGP Global Config -->
      <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h3 class="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
          BGP Configuration
        </h3>

        <div class="space-y-4">
          <NeToggle
            v-model="bgpEnabled"
            :label="bgpEnabled ? t('Enabled') : t('Disabled')"
          />

          <div v-if="bgpEnabled" class="grid grid-cols-1 gap-4 md:grid-cols-3">
            <NeTextInput
              v-model="bgpRouterAs"
              label="Router AS Number"
              placeholder="e.g. 65001"
            />
            <NeTextInput
              v-model="bgpRouterId"
              label="Router ID"
              placeholder="e.g. 10.254.0.2"
            />
          </div>

          <div v-if="bgpEnabled" class="flex items-center gap-6">
            <NeToggle
              v-model="bgpRedistConnected"
              label="Redistribute Connected"
            />
            <NeToggle
              v-model="bgpRedistStatic"
              label="Redistribute Static"
            />
          </div>

          <div class="flex items-center gap-2 pt-2">
            <NeButton kind="primary" size="sm" :loading="bgpSaving" :disabled="bgpSaving" @click="saveBgpConfig">
              <template #prefix>
                <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-3 w-3" />
              </template>
              {{ t('common.save') }}
            </NeButton>
            <NeButton kind="tertiary" size="sm" @click="fetchBgpStatus">
              <template #prefix>
                <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="h-3 w-3" />
              </template>
              Refresh Status
            </NeButton>
          </div>
        </div>
      </div>

      <!-- BGP Status -->
      <div v-if="bgpStatusData" class="rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
        <h4 class="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">BGP Status</h4>
        <pre class="max-h-48 overflow-auto text-xs text-gray-700 dark:text-gray-300">{{ JSON.stringify(bgpStatusData, null, 2) }}</pre>
      </div>

      <!-- BGP Neighbors -->
      <div v-if="bgpEnabled" class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
            BGP Neighbors
          </h3>
          <NeButton kind="secondary" size="sm" @click="openAddBgpNeighbor">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" />
            </template>
            Add Neighbor
          </NeButton>
        </div>

        <!-- Neighbor inline form -->
        <div v-if="showBgpNeighborForm" class="mb-4 rounded-md border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950">
          <h4 class="mb-3 text-xs font-semibold text-blue-700 dark:text-blue-300">
            {{ editingBgpNeighbor ? 'Edit Neighbor' : 'Add Neighbor' }}
          </h4>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-4">
            <NeTextInput
              v-model="bgpNeighborForm.neighbor_ip"
              label="Neighbor IP"
              placeholder="e.g. 10.254.0.1"
            />
            <NeTextInput
              v-model="bgpNeighborForm.neighbor_as"
              label="Remote AS"
              placeholder="e.g. 65000"
            />
            <NeCombobox
              v-model="bgpNeighborForm.interface"
              :options="routingInterfaces"
              label="Interface (optional)"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selectedLabel="t('ne_combobox.selected')"
              :userInputLabel="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
              :optional="true"
            />
            <NeTextInput
              v-model="bgpNeighborForm.password"
              label="Password (optional)"
              placeholder="MD5 password"
              is-password
            />
          </div>
          <div class="mt-3 flex gap-2">
            <NeButton kind="primary" size="sm" :loading="bgpSaving" @click="saveBgpNeighbor">
              {{ editingBgpNeighbor ? t('common.save') : 'Add' }}
            </NeButton>
            <NeButton kind="tertiary" size="sm" @click="showBgpNeighborForm = false">
              {{ t('common.cancel') }}
            </NeButton>
          </div>
        </div>

        <NeTable v-if="bgpNeighbors.length > 0" :ariaLabel="'BGP Neighbors'">
          <NeTableHead>
            <NeTableHeadCell>Neighbor IP</NeTableHeadCell>
            <NeTableHeadCell>Remote AS</NeTableHeadCell>
            <NeTableHeadCell>Interface</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="n in bgpNeighbors" :key="n.name">
              <NeTableCell :data-label="'Neighbor IP'">
                <span class="font-mono text-xs">{{ n.neighbor_ip }}</span>
              </NeTableCell>
              <NeTableCell :data-label="'Remote AS'">{{ n.neighbor_as }}</NeTableCell>
              <NeTableCell :data-label="'Interface'">{{ n.interface || '--' }}</NeTableCell>
              <NeTableCell :data-label="'Status'">
                <NeBadge size="xs" :kind="n.enabled !== '0' ? 'success' : 'secondary'" :text="n.enabled !== '0' ? 'Active' : 'Disabled'" />
              </NeTableCell>
              <NeTableCell :data-label="'Actions'">
                <div class="flex items-center gap-1">
                  <NeButton kind="tertiary" size="sm" @click="openEditBgpNeighbor(n)">
                    <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="openDelete('bgp_neighbor', n.name, n.neighbor_ip)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
        <p v-else class="text-xs text-gray-400 italic">No BGP neighbors configured.</p>
      </div>

      <!-- BGP Networks -->
      <div v-if="bgpEnabled" class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
            BGP Networks
          </h3>
          <NeButton kind="secondary" size="sm" @click="openAddBgpNetwork">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" />
            </template>
            Add Network
          </NeButton>
        </div>

        <!-- Network inline form -->
        <div v-if="showBgpNetworkForm" class="mb-4 rounded-md border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950">
          <h4 class="mb-3 text-xs font-semibold text-blue-700 dark:text-blue-300">
            {{ editingBgpNetwork ? 'Edit Network' : 'Add Network' }}
          </h4>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <NeTextInput
              v-model="bgpNetworkForm.network"
              label="Network (CIDR)"
              placeholder="e.g. 10.0.0.0/8"
            />
          </div>
          <div class="mt-3 flex gap-2">
            <NeButton kind="primary" size="sm" :loading="bgpSaving" @click="saveBgpNetwork">
              {{ editingBgpNetwork ? t('common.save') : 'Add' }}
            </NeButton>
            <NeButton kind="tertiary" size="sm" @click="showBgpNetworkForm = false">
              {{ t('common.cancel') }}
            </NeButton>
          </div>
        </div>

        <NeTable v-if="bgpNetworks.length > 0" :ariaLabel="'BGP Networks'">
          <NeTableHead>
            <NeTableHeadCell>Network</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="n in bgpNetworks" :key="n.name">
              <NeTableCell :data-label="'Network'">
                <span class="font-mono text-xs">{{ n.network }}</span>
              </NeTableCell>
              <NeTableCell :data-label="'Actions'">
                <div class="flex items-center gap-1">
                  <NeButton kind="tertiary" size="sm" @click="openEditBgpNetwork(n)">
                    <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="openDelete('bgp_network', n.name, n.network)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
        <p v-else class="text-xs text-gray-400 italic">No BGP networks configured.</p>
      </div>
    </template>

    <!-- ======================================= -->
    <!-- OSPF SECTION                            -->
    <!-- ======================================= -->
    <template v-if="!pageLoading && activeSection === 'ospf'">
      <NeInlineNotification
        v-if="ospfError.title"
        kind="error"
        :title="ospfError.title"
        :description="ospfError.description"
        class="mb-4"
      />

      <!-- OSPF Global Config -->
      <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h3 class="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
          OSPF Configuration
        </h3>

        <div class="space-y-4">
          <NeToggle
            v-model="ospfEnabled"
            :label="ospfEnabled ? t('Enabled') : t('Disabled')"
          />

          <div v-if="ospfEnabled" class="grid grid-cols-1 gap-4 md:grid-cols-3">
            <NeTextInput
              v-model="ospfRouterId"
              label="Router ID"
              placeholder="e.g. 10.254.0.2"
            />
          </div>

          <div v-if="ospfEnabled" class="flex flex-wrap items-center gap-6">
            <NeToggle
              v-model="ospfRedistConnected"
              label="Redistribute Connected"
            />
            <NeToggle
              v-model="ospfRedistStatic"
              label="Redistribute Static"
            />
            <NeToggle
              v-model="ospfRedistKernel"
              label="Redistribute Kernel"
            />
          </div>

          <div class="flex items-center gap-2 pt-2">
            <NeButton kind="primary" size="sm" :loading="ospfSaving" :disabled="ospfSaving" @click="saveOspfConfig">
              <template #prefix>
                <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-3 w-3" />
              </template>
              {{ t('common.save') }}
            </NeButton>
            <NeButton kind="tertiary" size="sm" @click="fetchOspfStatus">
              <template #prefix>
                <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="h-3 w-3" />
              </template>
              Refresh Status
            </NeButton>
          </div>
        </div>
      </div>

      <!-- OSPF Status -->
      <div v-if="ospfStatusData" class="rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
        <h4 class="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">OSPF Status</h4>
        <pre class="max-h-48 overflow-auto text-xs text-gray-700 dark:text-gray-300">{{ JSON.stringify(ospfStatusData, null, 2) }}</pre>
      </div>

      <!-- OSPF Networks -->
      <div v-if="ospfEnabled" class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
            OSPF Networks
          </h3>
          <NeButton kind="secondary" size="sm" @click="openAddOspfNetwork">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" />
            </template>
            Add Network
          </NeButton>
        </div>

        <!-- Network inline form -->
        <div v-if="showOspfNetworkForm" class="mb-4 rounded-md border border-green-200 bg-green-50 p-4 dark:border-green-800 dark:bg-green-950">
          <h4 class="mb-3 text-xs font-semibold text-green-700 dark:text-green-300">
            {{ editingOspfNetwork ? 'Edit Network' : 'Add Network' }}
          </h4>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <NeTextInput
              v-model="ospfNetworkForm.network"
              label="Network (CIDR)"
              placeholder="e.g. 10.0.0.0/24"
            />
            <NeTextInput
              v-model="ospfNetworkForm.area"
              label="Area"
              placeholder="e.g. 0 or 0.0.0.0"
            />
          </div>
          <div class="mt-3 flex gap-2">
            <NeButton kind="primary" size="sm" :loading="ospfSaving" @click="saveOspfNetwork">
              {{ editingOspfNetwork ? t('common.save') : 'Add' }}
            </NeButton>
            <NeButton kind="tertiary" size="sm" @click="showOspfNetworkForm = false">
              {{ t('common.cancel') }}
            </NeButton>
          </div>
        </div>

        <NeTable v-if="ospfNetworks.length > 0" :ariaLabel="'OSPF Networks'">
          <NeTableHead>
            <NeTableHeadCell>Network</NeTableHeadCell>
            <NeTableHeadCell>Area</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="n in ospfNetworks" :key="n.name">
              <NeTableCell :data-label="'Network'">
                <span class="font-mono text-xs">{{ n.network }}</span>
              </NeTableCell>
              <NeTableCell :data-label="'Area'">{{ n.area }}</NeTableCell>
              <NeTableCell :data-label="'Actions'">
                <div class="flex items-center gap-1">
                  <NeButton kind="tertiary" size="sm" @click="openEditOspfNetwork(n)">
                    <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="openDelete('ospf_network', n.name, n.network)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
        <p v-else class="text-xs text-gray-400 italic">No OSPF networks configured.</p>
      </div>

      <!-- OSPF Interfaces -->
      <div v-if="ospfEnabled" class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
            OSPF Interfaces
          </h3>
          <NeButton kind="secondary" size="sm" @click="openAddOspfInterface">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'plus']" class="h-3 w-3" />
            </template>
            Add Interface
          </NeButton>
        </div>

        <!-- Interface inline form -->
        <div v-if="showOspfInterfaceForm" class="mb-4 rounded-md border border-green-200 bg-green-50 p-4 dark:border-green-800 dark:bg-green-950">
          <h4 class="mb-3 text-xs font-semibold text-green-700 dark:text-green-300">
            {{ editingOspfInterface ? 'Edit Interface' : 'Add Interface' }}
          </h4>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
            <NeCombobox
              v-model="ospfInterfaceForm.interface"
              :options="routingInterfaces"
              label="Interface"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selectedLabel="t('ne_combobox.selected')"
              :userInputLabel="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
            />
            <NeTextInput
              v-model="ospfInterfaceForm.cost"
              label="Cost"
              placeholder="e.g. 10"
            />
            <NeCombobox
              v-model="ospfInterfaceForm.network_type"
              :options="ospfNetworkTypeOptions"
              label="Network Type"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selectedLabel="t('ne_combobox.selected')"
              :userInputLabel="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
            />
          </div>
          <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            <NeTextInput
              v-model="ospfInterfaceForm.hello_interval"
              label="Hello Interval (s)"
              placeholder="10"
            />
            <NeTextInput
              v-model="ospfInterfaceForm.dead_interval"
              label="Dead Interval (s)"
              placeholder="40"
            />
            <div class="flex items-end">
              <NeToggle
                :model-value="ospfInterfaceForm.passive === '1'"
                @update:model-value="ospfInterfaceForm.passive = $event ? '1' : '0'"
                label="Passive"
              />
            </div>
          </div>
          <div class="mt-3 flex gap-2">
            <NeButton kind="primary" size="sm" :loading="ospfSaving" @click="saveOspfInterface">
              {{ editingOspfInterface ? t('common.save') : 'Add' }}
            </NeButton>
            <NeButton kind="tertiary" size="sm" @click="showOspfInterfaceForm = false">
              {{ t('common.cancel') }}
            </NeButton>
          </div>
        </div>

        <NeTable v-if="ospfInterfaces.length > 0" :ariaLabel="'OSPF Interfaces'">
          <NeTableHead>
            <NeTableHeadCell>Interface</NeTableHeadCell>
            <NeTableHeadCell>Cost</NeTableHeadCell>
            <NeTableHeadCell>Type</NeTableHeadCell>
            <NeTableHeadCell>Hello/Dead</NeTableHeadCell>
            <NeTableHeadCell>Passive</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="iface in ospfInterfaces" :key="iface.name">
              <NeTableCell :data-label="'Interface'">
                <span class="font-mono text-xs">{{ iface.interface }}</span>
              </NeTableCell>
              <NeTableCell :data-label="'Cost'">{{ iface.cost || '10' }}</NeTableCell>
              <NeTableCell :data-label="'Type'">{{ iface.network_type || 'broadcast' }}</NeTableCell>
              <NeTableCell :data-label="'Hello/Dead'">{{ iface.hello_interval || '10' }}s / {{ iface.dead_interval || '40' }}s</NeTableCell>
              <NeTableCell :data-label="'Passive'">
                <NeBadge size="xs" :kind="iface.passive === '1' ? 'warning' : 'success'" :text="iface.passive === '1' ? 'Passive' : 'Active'" />
              </NeTableCell>
              <NeTableCell :data-label="'Actions'">
                <div class="flex items-center gap-1">
                  <NeButton kind="tertiary" size="sm" @click="openEditOspfInterface(iface)">
                    <FontAwesomeIcon :icon="['fas', 'pen']" class="h-3 w-3" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="openDelete('ospf_interface', iface.name, iface.interface)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-3 w-3 text-red-500" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
        <p v-else class="text-xs text-gray-400 italic">No OSPF interfaces configured.</p>
      </div>
    </template>

    <!-- Delete Modal (shared) -->
    <DeleteModal
      :visible="showDeleteModal"
      :title="'Delete ' + (deleteTarget?.type?.replace('_', ' ') || 'item')"
      :delete-button-label="'Delete'"
      :error-notification-title="'Cannot delete'"
      :delete-function="doDelete"
      @close="handleDeleteClose"
      @reload-data="handleDeleteReload"
    >
      <template v-if="deleteTarget">
        Are you sure you want to delete
        <strong>{{ deleteTarget.label }}</strong>?
        This action cannot be undone.
      </template>
    </DeleteModal>
  </div>
</template>
