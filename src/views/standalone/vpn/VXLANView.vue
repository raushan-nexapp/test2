<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Phase 4.2: VXLAN Tunnel Management — BGP design language
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTunnels } from '@/composables/useTunnels'
import { useNotificationsStore } from '@/stores/notifications'
import { Success, Saved, Add, Delete } from '@/lib/tost'
import DeleteModal from '@/components/DeleteModal.vue'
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
  NeToggle,
  NeTextInput,
  NeInlineNotification,
  NeSkeleton,
  NeSideDrawer,
  NeEmptyState
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Types ----

interface VxlanTunnel {
  interface_name: string
  base_interface: string
  vid: string
  peer: string
  port: string
  ipaddr: string
  service: string
  status?: string
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listVxlan, addVxlan, editVxlan, deleteVxlan } = useTunnels()

// ---- State ----

const loading = ref(true)
const saving = ref(false)
const tunnels = ref<VxlanTunnel[]>([])
const fetchError = ref({ title: '', description: '' })

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const editingInterfaceName = ref('')
const drawerError = ref({ title: '', description: '' })
const errorBag = ref<Record<string, string>>({})

// Drawer form fields
const formService = ref(true)
const formInterfaceName = ref('')
const formBaseInterface = ref('')
const formVid = ref('')
const formPeer = ref('')
const formPort = ref('4789')
const formIpaddr = ref('')

// Delete state
const showDeleteModal = ref(false)
const deletingInterfaceName = ref('')

// ---- Validation ----

const ipv4Regex =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

function isValidIPv4(ip: string): boolean {
  return ipv4Regex.test(ip.trim())
}

function validate(): boolean {
  errorBag.value = {}

  if (!formInterfaceName.value.trim()) {
    errorBag.value.interfaceName = 'Interface Name is required.'
  } else if (formInterfaceName.value.trim().length > 15) {
    errorBag.value.interfaceName = 'Interface Name must be at most 15 characters.'
  }

  if (!formBaseInterface.value.trim()) {
    errorBag.value.baseInterface = 'Base Interface is required.'
  }

  if (!formVid.value.trim()) {
    errorBag.value.vid = 'VID is required.'
  } else {
    const vidNum = parseInt(formVid.value.trim(), 10)
    if (isNaN(vidNum) || vidNum < 1 || vidNum > 16777215) {
      errorBag.value.vid = 'VID must be between 1 and 16777215.'
    }
  }

  if (!formPeer.value.trim()) {
    errorBag.value.peer = 'Peer IP is required.'
  } else if (!isValidIPv4(formPeer.value)) {
    errorBag.value.peer = 'Enter a valid IPv4 address.'
  }

  if (formPort.value.trim()) {
    const portNum = parseInt(formPort.value.trim(), 10)
    if (isNaN(portNum) || portNum < 1 || portNum > 65535) {
      errorBag.value.port = 'Port must be between 1 and 65535.'
    }
  }

  if (formIpaddr.value.trim() && !isValidIPv4(formIpaddr.value)) {
    errorBag.value.ipaddr = 'Enter a valid IPv4 address.'
  }

  return Object.keys(errorBag.value).length === 0
}

// ---- Data Fetching ----

async function fetchTunnels() {
  loading.value = true
  fetchError.value = { title: '', description: '' }
  try {
    const res = await listVxlan()
    if (res.data.code === 200) {
      tunnels.value = Array.isArray(res.data.data) ? res.data.data : []
    } else {
      fetchError.value = { title: 'Error', description: 'Failed to load VXLAN tunnels.' }
    }
  } catch (err: any) {
    fetchError.value = { title: 'Error', description: err?.message || 'Failed to load VXLAN tunnels.' }
  } finally {
    loading.value = false
  }
}

// ---- Drawer: Add / Edit ----

function openAddDrawer() {
  isEditing.value = false
  editingInterfaceName.value = ''
  formService.value = true
  formInterfaceName.value = ''
  formBaseInterface.value = ''
  formVid.value = ''
  formPeer.value = ''
  formPort.value = '4789'
  formIpaddr.value = ''
  drawerError.value = { title: '', description: '' }
  errorBag.value = {}
  showDrawer.value = true
}

function openEditDrawer(tunnel: VxlanTunnel) {
  isEditing.value = true
  editingInterfaceName.value = tunnel.interface_name
  formService.value = tunnel.service === 'enable'
  formInterfaceName.value = tunnel.interface_name || ''
  formBaseInterface.value = tunnel.base_interface || ''
  formVid.value = tunnel.vid || ''
  formPeer.value = tunnel.peer || ''
  formPort.value = tunnel.port || '4789'
  formIpaddr.value = tunnel.ipaddr || ''
  drawerError.value = { title: '', description: '' }
  errorBag.value = {}
  showDrawer.value = true
}

async function saveTunnel() {
  drawerError.value = { title: '', description: '' }
  if (!validate()) return

  saving.value = true
  try {
    const payload: Record<string, any> = {
      service: formService.value ? 'enable' : 'disable',
      interface_name: formInterfaceName.value.trim(),
      base_interface: formBaseInterface.value.trim(),
      vid: formVid.value.trim(),
      peer: formPeer.value.trim(),
      port: formPort.value.trim(),
      ipaddr: formIpaddr.value.trim()
    }

    const res = isEditing.value
      ? await editVxlan(payload)
      : await addVxlan(payload)

    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: Success,
        description: isEditing.value ? Saved : Add,
        kind: 'success'
      })
      showDrawer.value = false
      await fetchTunnels()
    } else {
      drawerError.value = { title: 'Error', description: 'Failed to save VXLAN tunnel.' }
    }
  } catch (err: any) {
    drawerError.value = { title: 'Error', description: err?.message || 'Failed to save VXLAN tunnel.' }
  } finally {
    saving.value = false
  }
}

// ---- Delete ----

function confirmDelete(interfaceName: string) {
  deletingInterfaceName.value = interfaceName
  showDeleteModal.value = true
}

async function doDelete() {
  await deleteVxlan({ interface_name: deletingInterfaceName.value })
}

async function onDeleted() {
  notificationsStore.createNotification({
    title: Success,
    description: Delete,
    kind: 'success'
  })
  await fetchTunnels()
}

// ---- Lifecycle ----

onMounted(() => {
  fetchTunnels()
})
</script>

<template>
  <!-- Page Header -->
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'layer-group']" class="mr-2 h-5 w-5" aria-hidden="true" />
    VXLAN Tunnels
  </NeHeading>
  <p class="mb-6 max-w-3xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Configure VXLAN interfaces, including peer IPs, ports, and VLAN IDs,
    to enable efficient Layer 2 network extension over IP networks.
  </p>

  <!-- Loading skeleton -->
  <template v-if="loading">
    <NeSkeleton :lines="6" />
  </template>

  <template v-else>
    <!-- Fetch error -->
    <NeInlineNotification
      v-if="fetchError.title"
      kind="error"
      :title="fetchError.title"
      :description="fetchError.description"
      class="mb-4"
    />

    <!-- Tunnel list section -->
    <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <div class="mb-4 flex items-center justify-between">
        <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Interfaces</h4>
        <NeButton kind="primary" @click="openAddDrawer">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Add Interface
        </NeButton>
      </div>

      <!-- Empty state -->
      <NeEmptyState
        v-if="tunnels.length === 0"
        :title="t('No VXLAN interfaces configured')"
        :description="t('Add a VXLAN interface to extend Layer 2 networks over IP.')"
        :icon="['fas', 'layer-group']"
        class="py-6"
      />

      <!-- VXLAN table -->
      <NeTable v-else cardBreakpoint="md" ariaLabel="VXLAN Interfaces Table">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>Interface Name</NeTableHeadCell>
          <NeTableHeadCell>Base Interface</NeTableHeadCell>
          <NeTableHeadCell>VID</NeTableHeadCell>
          <NeTableHeadCell>Peer IP</NeTableHeadCell>
          <NeTableHeadCell>Port</NeTableHeadCell>
          <NeTableHeadCell>IP Address</NeTableHeadCell>
          <NeTableHeadCell>Service</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(tunnel, index) in tunnels" :key="tunnel.interface_name">
            <NeTableCell data-label="#">{{ Number(index) + 1 }}</NeTableCell>
            <NeTableCell data-label="Interface Name">
              <span class="font-medium text-gray-900 dark:text-gray-100">{{ tunnel.interface_name }}</span>
            </NeTableCell>
            <NeTableCell data-label="Base Interface">{{ tunnel.base_interface || '-' }}</NeTableCell>
            <NeTableCell data-label="VID">{{ tunnel.vid }}</NeTableCell>
            <NeTableCell data-label="Peer IP">
              <span class="font-mono text-sm">{{ tunnel.peer }}</span>
            </NeTableCell>
            <NeTableCell data-label="Port">{{ tunnel.port || '4789' }}</NeTableCell>
            <NeTableCell data-label="IP Address">
              <span class="font-mono text-sm">{{ tunnel.ipaddr || '-' }}</span>
            </NeTableCell>
            <NeTableCell data-label="Service">
              <NeBadge
                :kind="tunnel.service === 'enable' ? 'success' : 'secondary'"
                :text="tunnel.service === 'enable' ? 'Enabled' : 'Disabled'"
              />
            </NeTableCell>
            <NeTableCell data-label="Actions">
              <div class="flex items-center gap-2">
                <NeButton size="sm" kind="tertiary" @click="openEditDrawer(tunnel)">
                  <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                </NeButton>
                <NeButton size="sm" kind="tertiary" @click="confirmDelete(tunnel.interface_name)">
                  <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </div>
  </template>

  <!-- Side Drawer: Add / Edit -->
  <NeSideDrawer
    :isShown="showDrawer"
    :title="isEditing ? 'Edit VXLAN Interface' : 'Add VXLAN Interface'"
    :closeAriaLabel="t('common.close')"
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
        :topLabel="'Service'"
        :disabled="saving"
      />

      <!-- Interface Name -->
      <NeTextInput
        v-model.trim="formInterfaceName"
        label="Interface Name"
        placeholder="e.g. vxlan0"
        :invalidMessage="errorBag.interfaceName"
        :disabled="saving || isEditing"
      />

      <!-- Base Interface -->
      <NeTextInput
        v-model.trim="formBaseInterface"
        label="Base Interface"
        placeholder="e.g. eth0"
        :invalidMessage="errorBag.baseInterface"
        :disabled="saving"
      />

      <!-- VID / Port in grid -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model.trim="formVid"
          label="VID (VXLAN Network Identifier)"
          placeholder="e.g. 100"
          :invalidMessage="errorBag.vid"
          :disabled="saving"
        />
        <NeTextInput
          v-model.trim="formPort"
          label="Port"
          placeholder="4789"
          :invalidMessage="errorBag.port"
          :disabled="saving"
        />
      </div>

      <!-- Peer / IP Address in grid -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model.trim="formPeer"
          label="Peer IP"
          placeholder="e.g. 192.168.1.2"
          :invalidMessage="errorBag.peer"
          :disabled="saving"
        />
        <NeTextInput
          v-model.trim="formIpaddr"
          label="IP Address"
          placeholder="e.g. 10.0.0.1"
          :invalidMessage="errorBag.ipaddr"
          :disabled="saving"
        />
      </div>
    </div>

    <!-- Footer -->
    <hr class="my-8 border-gray-200 dark:border-gray-700" />
    <div class="flex justify-end gap-3">
      <NeButton kind="tertiary" size="lg" @click.prevent="showDrawer = false" :disabled="saving">
        {{ t('common.cancel') }}
      </NeButton>
      <NeButton kind="primary" size="lg" @click.prevent="saveTunnel" :disabled="saving" :loading="saving">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('common.save') }}
      </NeButton>
    </div>
  </NeSideDrawer>

  <!-- Delete Modal -->
  <DeleteModal
    :visible="showDeleteModal"
    title="Delete VXLAN Interface"
    deleteButtonLabel="Delete"
    errorNotificationTitle="Cannot delete VXLAN interface"
    :deleteFunction="doDelete"
    @close="showDeleteModal = false"
    @reloadData="onDeleted"
  >
    Are you sure you want to delete the VXLAN interface
    <strong>{{ deletingInterfaceName }}</strong>?
  </DeleteModal>
</template>
