<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  IPSec Tunnel Management — L2TP design language
-->

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
  NeHeading,
  NeButton,
  NeBadge,
  NeInlineNotification,
  NeSkeleton,
  NeEmptyState,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import { onMounted, onUnmounted, ref } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'
import DeleteTunnelModal from '@/components/standalone/IPSEC/IPSEC_delete.vue'
import CreateOrEditTunnelDrawer from '@/components/standalone/IPSEC/IPSEC_add_edit_drawer.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

import type { Tunnel } from '@/types/tunnel.ts'

const { t } = useI18n()
const uciChangesStore = useUciPendingChangesStore()

const RELOAD_INTERVAL = 10000
const loading = ref(true)
const tunnels = ref<Tunnel[]>([])
const selectedTunnel = ref<Tunnel | null>(null)
const showCreateEditDrawer = ref(false)
const showDeleteModal = ref(false)
const fetchTunnelsIntervalId = ref(0)

const error = ref({
  notificationTitle: '',
  notificationDescription: '',
  notificationDetails: ''
})

async function fetchTunnels(setLoading: boolean = true) {
  try {
    if (setLoading) {
      loading.value = true
    }
    const allTunnels = (await ubusCall('ns.ipsectunnel', 'list-tunnels')).data.tunnels
    // Filter out SD-WAN bonding IPsec tunnels — managed via SD-WAN Fabric page
    tunnels.value = allTunnels.filter((t: any) => !t.id?.startsWith('ns_bonding'))
    loading.value = false
  } catch (err: any) {
    error.value.notificationTitle = t('error.cannot_retrieve_ipsec_tunnels')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
    error.value.notificationDetails = err.toString()
  } finally {
    if (setLoading) {
      loading.value = false
    }
  }
}

function openCreateEditDrawer(itemToEdit: Tunnel | null) {
  selectedTunnel.value = itemToEdit
  showCreateEditDrawer.value = true
}

function openDeleteModal(itemToDelete: Tunnel) {
  selectedTunnel.value = itemToDelete
  showDeleteModal.value = true
}

function closeModalsAndDrawers() {
  selectedTunnel.value = null
  showDeleteModal.value = false
  showCreateEditDrawer.value = false
}

function cleanError() {
  error.value = {
    notificationTitle: '',
    notificationDescription: '',
    notificationDetails: ''
  }
}

async function toggleTunnelEnable(tunnel: Tunnel) {
  try {
    cleanError()
    await ubusCall('ns.ipsectunnel', tunnel.enabled === '1' ? 'disable-tunnel' : 'enable-tunnel', {
      id: tunnel.id
    })
    await reloadTunnels()
  } catch (err: any) {
    console.error(err)
    await uciChangesStore.getChanges()
    if (uciChangesStore.numChanges > 0) {
      await reloadTunnels()
    } else {
      error.value.notificationTitle = t(
        tunnel.enabled ? 'error.cannot_disable_tunnel' : 'error.cannot_enable_tunnel'
      )
      error.value.notificationDescription = t(getAxiosErrorMessage(err))
      error.value.notificationDetails = err.toString()
    }
  }
}

async function reloadTunnels() {
  cleanError()
  await fetchTunnels()
  await uciChangesStore.getChanges()
}

onMounted(() => {
  fetchTunnels()
  fetchTunnelsIntervalId.value = setInterval(() => fetchTunnels(false), RELOAD_INTERVAL)
})

onUnmounted(() => {
  if (fetchTunnelsIntervalId.value) {
    clearInterval(fetchTunnelsIntervalId.value)
  }
})
</script>

<template>
  <!-- Page Header -->
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="mr-2 h-5 w-5" aria-hidden="true" />
    IPSec
  </NeHeading>
  <p class="mb-6 max-w-3xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Configure IPSec VPN tunnels for secure site-to-site connectivity with IKEv1/IKEv2
    encryption, pre-shared key authentication, and custom Phase 1 &amp; Phase 2 proposals.
  </p>

  <!-- Error Notification -->
  <NeInlineNotification
    v-if="error.notificationTitle"
    kind="error"
    :title="error.notificationTitle"
    :description="error.notificationDescription"
    class="mb-4"
  >
    <template v-if="error.notificationDetails">
      {{ error.notificationDetails }}
    </template>
  </NeInlineNotification>

  <!-- Loading -->
  <template v-if="loading">
    <NeSkeleton :lines="6" />
  </template>

  <!-- Content -->
  <template v-else>
    <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <!-- Card Header -->
      <div class="mb-4 flex items-center justify-between">
        <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">IPSec Tunnels</h4>
        <NeButton kind="primary" @click="openCreateEditDrawer(null)">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Add IPSec Tunnel
        </NeButton>
      </div>

      <!-- Empty State -->
      <NeEmptyState
        v-if="tunnels.length === 0"
        :title="t('standalone.ipsec_tunnel.no_tunnel_found')"
        :description="'Add a tunnel to create a secure site-to-site VPN connection.'"
        :icon="['fas', 'shield-halved']"
        class="py-6"
      />

      <!-- Tunnels Table -->
      <NeTable v-else cardBreakpoint="md" ariaLabel="IPSec Tunnels Table">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>Name</NeTableHeadCell>
          <NeTableHeadCell>Local Networks</NeTableHeadCell>
          <NeTableHeadCell>Remote Networks</NeTableHeadCell>
          <NeTableHeadCell>Status</NeTableHeadCell>
          <NeTableHeadCell>Connection</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(tunnel, index) in tunnels" :key="tunnel.id">
            <NeTableCell data-label="#">{{ index + 1 }}</NeTableCell>
            <NeTableCell data-label="Name">
              <span class="font-medium text-gray-900 dark:text-gray-100">{{ tunnel.name }}</span>
            </NeTableCell>
            <NeTableCell data-label="Local Networks">
              <div class="flex flex-col gap-0.5">
                <span
                  v-for="(net, idx) in tunnel.local.slice(0, 2)"
                  :key="net"
                  class="font-mono text-sm"
                >{{ net }}{{ tunnel.local.length > 2 && idx === 1 ? '...' : '' }}</span>
                <span v-if="tunnel.local.length === 0" class="text-gray-400">-</span>
              </div>
            </NeTableCell>
            <NeTableCell data-label="Remote Networks">
              <div class="flex flex-col gap-0.5">
                <span
                  v-for="(net, idx) in tunnel.remote.slice(0, 2)"
                  :key="net"
                  class="font-mono text-sm"
                >{{ net }}{{ tunnel.remote.length > 2 && idx === 1 ? '...' : '' }}</span>
                <span v-if="tunnel.remote.length === 0" class="text-gray-400">-</span>
              </div>
            </NeTableCell>
            <NeTableCell data-label="Status">
              <NeBadge
                :kind="tunnel.enabled === '1' ? 'success' : 'secondary'"
                :text="tunnel.enabled === '1' ? 'Enabled' : 'Disabled'"
              />
            </NeTableCell>
            <NeTableCell data-label="Connection">
              <NeBadge
                :kind="tunnel.connected ? 'success' : tunnel.enabled === '1' ? 'error' : 'secondary'"
                :text="tunnel.connected ? 'Connected' : 'Disconnected'"
              />
            </NeTableCell>
            <NeTableCell data-label="Actions">
              <div class="flex items-center gap-2">
                <NeButton size="sm" kind="tertiary" @click="toggleTunnelEnable(tunnel)">
                  <FontAwesomeIcon
                    :icon="['fas', tunnel.enabled === '1' ? 'toggle-on' : 'toggle-off']"
                    :class="[
                      'h-4 w-4',
                      tunnel.enabled === '1'
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-gray-400 dark:text-gray-500'
                    ]"
                    aria-hidden="true"
                  />
                </NeButton>
                <NeButton size="sm" kind="tertiary" @click="openCreateEditDrawer(tunnel)">
                  <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                </NeButton>
                <NeButton size="sm" kind="tertiary" @click="openDeleteModal(tunnel)">
                  <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </div>
  </template>

  <!-- Delete Modal -->
  <DeleteTunnelModal
    :visible="showDeleteModal"
    :item-to-delete="selectedTunnel"
    @close="closeModalsAndDrawers"
    @tunnel-deleted="reloadTunnels"
  />

  <!-- Create/Edit Drawer -->
  <CreateOrEditTunnelDrawer
    :item-to-edit="selectedTunnel"
    @close="closeModalsAndDrawers"
    @add-edit-tunnel="reloadTunnels"
    :is-shown="showCreateEditDrawer"
  />
</template>
