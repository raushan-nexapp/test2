<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
  NeHeading,
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeToggle,
  getAxiosErrorMessage,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
} from '@nethesis/vue-components'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import { onMounted, ref } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'
import DeleteTunnelModal from '@/components/standalone/zerotier/zerotier_delete.vue'
import ZeroTierDrawer from '@/components/standalone/zerotier/zerotier_drawer.vue'
import axios from 'axios'
import { getSDControllerApiEndpoint } from '@/lib/config'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { Saved, Success } from '@/lib/tost'

export type ZeroTierNetwork = {
  id: string
  name: string
  local: string[]
  remote: string[]
  enabled: '0' | '1'
  connected: boolean
  join: string
}

const { t } = useI18n()
const uciChangesStore = useUciPendingChangesStore()
const notificationsStore = useNotificationsStore()

const loading = ref(true)
const serviceEnabled = ref(false)
const serviceInstalled = ref(true)
const togglingService = ref(false)
const selectedTunnel = ref<ZeroTierNetwork | null>(null)
const showCreateEditDrawer = ref(false)
const showDeleteModal = ref(false)

const error = ref({
  notificationTitle: '',
  notificationDescription: '',
  notificationDetails: ''
})

function openCreateEditDrawer(itemToEdit: ZeroTierNetwork | null) {
  selectedTunnel.value = itemToEdit
  showCreateEditDrawer.value = true
}

function openDeleteModal(itemToDelete: ZeroTierNetwork) {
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

async function toggleService() {
  try {
    togglingService.value = true
    cleanError()
    const newState = serviceEnabled.value ? 'enable' : 'disable'
    await axios.post(`${getSDControllerApiEndpoint()}/zerotier`, {
      method: 'set-config',
      payload: { service: newState }
    })
    notificationsStore.createNotification({
      title: Success,
      description: `ZeroTier service ${newState}d`,
      kind: 'success'
    })
    // Refresh data after toggle
    await getLists()
  } catch (err: any) {
    // Revert toggle on failure
    serviceEnabled.value = !serviceEnabled.value
    error.value.notificationTitle = 'Cannot toggle ZeroTier service'
    error.value.notificationDescription = getAxiosErrorMessage(err)
    error.value.notificationDetails = err.toString()
  } finally {
    togglingService.value = false
  }
}

onMounted(() => {
  getLists()
})

const apiResponse = ref()
const getLists = async () => {
  try {
    loading.value = true
    cleanError()
    const response = await axios.post(`${getSDControllerApiEndpoint()}/zerotier`, {
      method: 'get-config',
      payload: {}
    })

    if (response.data.code === 200) {
      const data = response.data.data
      serviceEnabled.value = data.service === 'enable' || data.service === '1'
      apiResponse.value = [data]
      serviceInstalled.value = true
    } else {
      error.value.notificationTitle = 'Failed to load ZeroTier configuration'
      error.value.notificationDescription = response.data.message || 'Unexpected response from server'
    }
  } catch (err: any) {
    console.error('Failed to fetch ZeroTier config', err)
    serviceInstalled.value = false
    error.value.notificationTitle = 'Cannot connect to ZeroTier service'
    error.value.notificationDescription = getAxiosErrorMessage(err)
    error.value.notificationDetails = err.toString()
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-col justify-between md:flex-row md:items-center">
      <NeHeading tag="h3" class="mb-7">{{ t('standalone.zero-tier.title') }}</NeHeading>
    </div>
    <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
      {{ t('Configure ZeroTier tunnel settings, manage network connections, and track client status and MAC addresses.') }}
    </p>
    <div class="space-y-6">
      <NeInlineNotification kind="error" :title="error.notificationTitle" :description="error.notificationDescription"
        v-if="error.notificationTitle">
        <template #details v-if="error.notificationDetails">
          {{ error.notificationDetails }}
        </template>
      </NeInlineNotification>

      <NeSkeleton v-if="loading" :lines="8" size="lg" />

      <template v-else>
        <!-- Service toggle -->
        <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <NeToggle
            v-model="serviceEnabled"
            :disabled="togglingService || !serviceInstalled"
            :topLabel="t('Service')"
            :label="serviceEnabled ? 'Enabled' : 'Disabled'"
            @update:modelValue="toggleService"
          />
        </div>

        <template v-if="serviceEnabled">
          <NeButton kind="primary" @click="openCreateEditDrawer(null)">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ t('Add') }}
          </NeButton>
          <!-- Show table if apiresponse has values -->
          <NeTable cardBreakpoint="md" class="mt-2">
            <NeTableHead>
              <NeTableHeadCell>Join</NeTableHeadCell>
              <NeTableHeadCell>ID</NeTableHeadCell>
              <NeTableHeadCell>Version</NeTableHeadCell>
              <NeTableHeadCell>Network</NeTableHeadCell>
              <NeTableHeadCell>MAC</NeTableHeadCell>
              <NeTableHeadCell>Status</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow v-for="(item, index) in apiResponse" :key="index">
                <NeTableCell :data-label="'Join'">
                  {{ item.join }}
                </NeTableCell>
                <NeTableCell :data-label="'ID'">
                  {{ item.id }}
                </NeTableCell>
                <NeTableCell :data-label="'Version'">
                  {{ item.version }}
                </NeTableCell>
                <NeTableCell :data-label="'Network'">
                  {{ item.network }}
                </NeTableCell>
                <NeTableCell :data-label="'MAC'">
                  {{ item.mac }}
                </NeTableCell>
                <NeTableCell :data-label="'Status'">
                  {{ item.status }}
                </NeTableCell>
                <NeTableCell>
                  <NeButton kind="tertiary" size="lg" :disabled="item.readonly" @click="openDeleteModal(item)">
                    <template #prefix>
                      <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4" aria-hidden="true" />
                    </template>
                    {{ t('common.delete') }}
                  </NeButton>
                </NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>
        </template>
      </template>
    </div>
  </div>

  <DeleteTunnelModal :visible="showDeleteModal" :item-to-delete="selectedTunnel" @close="closeModalsAndDrawers"
    @tunnel-deleted="getLists" />
  <ZeroTierDrawer :item-to-edit="selectedTunnel" :rule-type="'forward'" :known-tags="[]" @close="closeModalsAndDrawers"
    @tunnel-added="getLists" @add-edit-tunnel="getLists" :is-shown="showCreateEditDrawer" />
</template>
