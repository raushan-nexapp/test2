<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Phase 4.2: GRE Tunnel Management — BGP design language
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

interface GreTunnel {
  tunnel_name: string
  config: {
    service: string
    interface_name: string
    Local_virtual_ip: string
    peer_virtual_ip: string
    Local_extern_ip: string
    peer_extern_ip: string
    key: string
    mtu: string
    netmask: string
  }
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listGre, addGre, editGre, deleteGre } = useTunnels()

// ---- State ----

const loading = ref(true)
const saving = ref(false)
const tunnels = ref<GreTunnel[]>([])
const fetchError = ref({ title: '', description: '' })

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const editingTunnelName = ref('')
const drawerError = ref({ title: '', description: '' })
const errorBag = ref<Record<string, string>>({})

// Drawer form fields
const formService = ref(true)
const formTunnelName = ref('')
const formInterfaceName = ref('')
const formLocalVirtualIp = ref('')
const formPeerVirtualIp = ref('')
const formLocalExternIp = ref('')
const formPeerExternIp = ref('')
const formKey = ref('')
const formMtu = ref('')
const formNetmask = ref('')

// Delete state
const showDeleteModal = ref(false)
const deletingTunnelName = ref('')

// ---- Validation ----

const ipv4Regex =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

function isValidIPv4(ip: string): boolean {
  return ipv4Regex.test(ip.trim())
}

function validate(): boolean {
  errorBag.value = {}

  if (!formTunnelName.value.trim()) {
    errorBag.value.tunnelName = 'Tunnel Name is required.'
  } else if (formTunnelName.value.trim().length > 8) {
    errorBag.value.tunnelName = 'Tunnel Name must be at most 8 characters.'
  } else if (/^\d+$/.test(formTunnelName.value.trim())) {
    errorBag.value.tunnelName = 'Tunnel Name must contain letters, not just numbers.'
  }

  if (!formInterfaceName.value.trim()) {
    errorBag.value.interfaceName = 'Interface Name is required.'
  } else if (formInterfaceName.value.trim().length > 8) {
    errorBag.value.interfaceName = 'Interface Name must be at most 8 characters.'
  } else if (/^\d+$/.test(formInterfaceName.value.trim())) {
    errorBag.value.interfaceName = 'Interface Name must contain letters, not just numbers.'
  }

  if (!formLocalVirtualIp.value.trim()) {
    errorBag.value.localVirtualIp = 'Local Virtual IP is required.'
  } else if (!isValidIPv4(formLocalVirtualIp.value)) {
    errorBag.value.localVirtualIp = 'Enter a valid IPv4 address.'
  }

  if (!formPeerVirtualIp.value.trim()) {
    errorBag.value.peerVirtualIp = 'Peer Virtual IP is required.'
  } else if (!isValidIPv4(formPeerVirtualIp.value)) {
    errorBag.value.peerVirtualIp = 'Enter a valid IPv4 address.'
  }

  if (!formLocalExternIp.value.trim()) {
    errorBag.value.localExternIp = 'Local External IP is required.'
  } else if (!isValidIPv4(formLocalExternIp.value)) {
    errorBag.value.localExternIp = 'Enter a valid IPv4 address.'
  }

  if (!formPeerExternIp.value.trim()) {
    errorBag.value.peerExternIp = 'Peer External IP is required.'
  } else if (!isValidIPv4(formPeerExternIp.value)) {
    errorBag.value.peerExternIp = 'Enter a valid IPv4 address.'
  }

  return Object.keys(errorBag.value).length === 0
}

// ---- Data Fetching ----

async function fetchTunnels() {
  loading.value = true
  fetchError.value = { title: '', description: '' }
  try {
    const res = await listGre()
    if (res.data.code === 200) {
      tunnels.value = Array.isArray(res.data.data) ? res.data.data : []
    } else {
      fetchError.value = { title: 'Error', description: 'Failed to load GRE tunnels.' }
    }
  } catch (err: any) {
    fetchError.value = { title: 'Error', description: err?.message || 'Failed to load GRE tunnels.' }
  } finally {
    loading.value = false
  }
}

// ---- Drawer: Add / Edit ----

function openAddDrawer() {
  isEditing.value = false
  editingTunnelName.value = ''
  formService.value = true
  formTunnelName.value = ''
  formInterfaceName.value = ''
  formLocalVirtualIp.value = ''
  formPeerVirtualIp.value = ''
  formLocalExternIp.value = ''
  formPeerExternIp.value = ''
  formKey.value = ''
  formMtu.value = ''
  formNetmask.value = ''
  drawerError.value = { title: '', description: '' }
  errorBag.value = {}
  showDrawer.value = true
}

function openEditDrawer(tunnel: GreTunnel) {
  isEditing.value = true
  editingTunnelName.value = tunnel.tunnel_name
  formService.value = tunnel.config.service === 'enable'
  formTunnelName.value = tunnel.tunnel_name
  formInterfaceName.value = tunnel.config.interface_name || ''
  formLocalVirtualIp.value = tunnel.config.Local_virtual_ip || ''
  formPeerVirtualIp.value = tunnel.config.peer_virtual_ip || ''
  formLocalExternIp.value = tunnel.config.Local_extern_ip || ''
  formPeerExternIp.value = tunnel.config.peer_extern_ip || ''
  formKey.value = tunnel.config.key || ''
  formMtu.value = tunnel.config.mtu || ''
  formNetmask.value = tunnel.config.netmask || ''
  drawerError.value = { title: '', description: '' }
  errorBag.value = {}
  showDrawer.value = true
}

async function saveTunnel() {
  drawerError.value = { title: '', description: '' }
  if (!validate()) return

  saving.value = true
  try {
    const payload = {
      service: formService.value ? 'enable' : 'disable',
      tunnel_name: formTunnelName.value.trim(),
      interface_name: formInterfaceName.value.trim(),
      Local_virtual_ip: formLocalVirtualIp.value.trim(),
      peer_virtual_ip: formPeerVirtualIp.value.trim(),
      Local_extern_ip: formLocalExternIp.value.trim(),
      peer_extern_ip: formPeerExternIp.value.trim(),
      key: formKey.value.trim(),
      mtu: formMtu.value.trim(),
      netmask: formNetmask.value.trim()
    }

    const res = isEditing.value
      ? await editGre(payload)
      : await addGre(payload)

    if (res.data.code === 200) {
      notificationsStore.createNotification({
        title: Success,
        description: isEditing.value ? Saved : Add,
        kind: 'success'
      })
      showDrawer.value = false
      await fetchTunnels()
    } else {
      drawerError.value = { title: 'Error', description: 'Failed to save GRE tunnel.' }
    }
  } catch (err: any) {
    drawerError.value = { title: 'Error', description: err?.message || 'Failed to save GRE tunnel.' }
  } finally {
    saving.value = false
  }
}

// ---- Delete ----

function confirmDelete(tunnelName: string) {
  deletingTunnelName.value = tunnelName
  showDeleteModal.value = true
}

async function doDelete() {
  await deleteGre({ tunnel_name: deletingTunnelName.value })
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
    <FontAwesomeIcon :icon="['fas', 'network-wired']" class="mr-2 h-5 w-5" aria-hidden="true" />
    GRE Tunnels
  </NeHeading>
  <p class="mb-6 max-w-3xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Configure GRE tunnel settings, including local and peer IP addresses, key management,
    and network configurations for point-to-point IP encapsulation.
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
        <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Tunnels</h4>
        <NeButton kind="primary" @click="openAddDrawer">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Add Tunnel
        </NeButton>
      </div>

      <!-- Empty state -->
      <NeEmptyState
        v-if="tunnels.length === 0"
        :title="t('No GRE tunnels configured')"
        :description="t('Add a GRE tunnel to create point-to-point connections.')"
        :icon="['fas', 'network-wired']"
        class="py-6"
      />

      <!-- Tunnels table -->
      <NeTable v-else cardBreakpoint="md" ariaLabel="GRE Tunnels Table">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>Tunnel Name</NeTableHeadCell>
          <NeTableHeadCell>Service</NeTableHeadCell>
          <NeTableHeadCell>Local Virtual IP</NeTableHeadCell>
          <NeTableHeadCell>Peer Virtual IP</NeTableHeadCell>
          <NeTableHeadCell>Local Extern IP</NeTableHeadCell>
          <NeTableHeadCell>Peer Extern IP</NeTableHeadCell>
          <NeTableHeadCell>Key</NeTableHeadCell>
          <NeTableHeadCell>MTU</NeTableHeadCell>
          <NeTableHeadCell>Netmask</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(tunnel, index) in tunnels" :key="tunnel.tunnel_name">
            <NeTableCell data-label="#">{{ Number(index) + 1 }}</NeTableCell>
            <NeTableCell data-label="Tunnel Name">
              <span class="font-medium text-gray-900 dark:text-gray-100">{{ tunnel.tunnel_name }}</span>
            </NeTableCell>
            <NeTableCell data-label="Service">
              <NeBadge
                :kind="tunnel.config.service === 'enable' ? 'success' : 'secondary'"
                :text="tunnel.config.service === 'enable' ? 'Enabled' : 'Disabled'"
              />
            </NeTableCell>
            <NeTableCell data-label="Local Virtual IP">
              <span class="font-mono text-sm">{{ tunnel.config.Local_virtual_ip }}</span>
            </NeTableCell>
            <NeTableCell data-label="Peer Virtual IP">
              <span class="font-mono text-sm">{{ tunnel.config.peer_virtual_ip }}</span>
            </NeTableCell>
            <NeTableCell data-label="Local Extern IP">
              <span class="font-mono text-sm">{{ tunnel.config.Local_extern_ip }}</span>
            </NeTableCell>
            <NeTableCell data-label="Peer Extern IP">
              <span class="font-mono text-sm">{{ tunnel.config.peer_extern_ip }}</span>
            </NeTableCell>
            <NeTableCell data-label="Key">{{ tunnel.config.key || '-' }}</NeTableCell>
            <NeTableCell data-label="MTU">{{ tunnel.config.mtu || '-' }}</NeTableCell>
            <NeTableCell data-label="Netmask">{{ tunnel.config.netmask || '-' }}</NeTableCell>
            <NeTableCell data-label="Actions">
              <div class="flex items-center gap-2">
                <NeButton size="sm" kind="tertiary" @click="openEditDrawer(tunnel)">
                  <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                </NeButton>
                <NeButton size="sm" kind="tertiary" @click="confirmDelete(tunnel.tunnel_name)">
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
    :title="isEditing ? 'Edit GRE Tunnel' : 'Add GRE Tunnel'"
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

      <!-- Tunnel Name -->
      <NeTextInput
        v-model.trim="formTunnelName"
        label="Tunnel Name"
        placeholder="e.g. gre1"
        :invalidMessage="errorBag.tunnelName"
        :disabled="saving || isEditing"
      />

      <!-- Interface Name -->
      <NeTextInput
        v-model.trim="formInterfaceName"
        label="Interface Name"
        placeholder="e.g. gre-wan1"
        :invalidMessage="errorBag.interfaceName"
        :disabled="saving"
      />

      <!-- IP fields in grid -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model.trim="formLocalVirtualIp"
          label="Local Virtual IP"
          placeholder="e.g. 10.0.0.1"
          :invalidMessage="errorBag.localVirtualIp"
          :disabled="saving"
        />
        <NeTextInput
          v-model.trim="formPeerVirtualIp"
          label="Peer Virtual IP"
          placeholder="e.g. 10.0.0.2"
          :invalidMessage="errorBag.peerVirtualIp"
          :disabled="saving"
        />
        <NeTextInput
          v-model.trim="formLocalExternIp"
          label="Local External IP"
          placeholder="e.g. 192.168.1.1"
          :invalidMessage="errorBag.localExternIp"
          :disabled="saving"
        />
        <NeTextInput
          v-model.trim="formPeerExternIp"
          label="Peer External IP"
          placeholder="e.g. 192.168.1.2"
          :invalidMessage="errorBag.peerExternIp"
          :disabled="saving"
        />
      </div>

      <!-- Key / MTU / Netmask -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NeTextInput
          v-model.trim="formKey"
          label="Key"
          placeholder="e.g. 100"
          :disabled="saving"
        />
        <NeTextInput
          v-model.trim="formMtu"
          label="MTU"
          placeholder="e.g. 1476"
          :disabled="saving"
        />
        <NeTextInput
          v-model.trim="formNetmask"
          label="Netmask"
          placeholder="e.g. 255.255.255.0"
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
    title="Delete GRE Tunnel"
    deleteButtonLabel="Delete"
    errorNotificationTitle="Cannot delete GRE tunnel"
    :deleteFunction="doDelete"
    @close="showDeleteModal = false"
    @reloadData="onDeleted"
  >
    Are you sure you want to delete the GRE tunnel
    <strong>{{ deletingTunnelName }}</strong>?
  </DeleteModal>
</template>
