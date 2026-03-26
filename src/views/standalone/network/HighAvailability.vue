<!-- Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved. -->
<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTabs } from '@/composables/useTabs'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { Success } from '@/lib/tost'
import HaSetupWizard from '@/components/standalone/ha/HaSetupWizard.vue'
import HaOverviewTab from '@/components/standalone/ha/HaOverviewTab.vue'
import HaManagedInterfacesTab from '@/components/standalone/ha/HaManagedInterfacesTab.vue'
import HaActionModals from '@/components/standalone/ha/HaActionModals.vue'
import {
  NeHeading,
  NeTabs,
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeEmptyState,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faServer } from '@fortawesome/free-solid-svg-icons'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const loading = ref(true)
const error = ref({ title: '', description: '' })
const haStatus = ref<Record<string, any>>({})
const showWizard = ref(false)
const actionLoading = ref(false)
const configuredBanner = ref(false)

// Action modals state
const showForceSync = ref(false)
const showStopService = ref(false)
const showReset = ref(false)
const isConfigured = computed(() => {
  const s = haStatus.value
  // HA is "configured" only if it has actual VRRP state (master/backup) OR virtual IPs assigned.
  // status=disabled with state=unknown means keepalived exists but HA was never set up.
  if (s.state === 'master' || s.state === 'backup') return true
  if (s.virtual_ips && Object.keys(s.virtual_ips).length > 0) return true
  if (s.status === 'enabled') return true
  return false
})

const isServiceStopped = computed(() => {
  return haStatus.value.status === 'disabled' && isConfigured.value
})

const { tabs, selectedTab } = useTabs([
  { name: 'overview', label: t('Overview') },
  { name: 'managed-interfaces', label: t('Managed Interfaces') }
])

let refreshInterval: ReturnType<typeof setInterval> | null = null

async function fetchStatus() {
  try {
    error.value = { title: '', description: '' }
    const response = await ubusCall('ns.ha', 'status', {})
    haStatus.value = response.data ?? {}
  } catch (err: any) {
    error.value = {
      title: t('error.cannot_retrieve_ha_status'),
      description: getAxiosErrorMessage(err)
    }
  } finally {
    loading.value = false
  }
}

function startAutoRefresh() {
  stopAutoRefresh()
  refreshInterval = setInterval(fetchStatus, 30000)
}

function stopAutoRefresh() {
  if (refreshInterval) {
    clearInterval(refreshInterval)
    refreshInterval = null
  }
}

async function handleForceSync() {
  try {
    actionLoading.value = true
    // Force sync triggers import-network-config on the HA service
    await ubusCall('ns.ha', 'import-network-config', {})
    notificationsStore.createNotification({
      title: Success,
      description: 'Force synchronization completed successfully.',
      kind: 'success'
    })
    await fetchStatus()
  } catch (err: any) {
    error.value = {
      title: 'Force sync failed',
      description: getAxiosErrorMessage(err)
    }
  } finally {
    actionLoading.value = false
    showForceSync.value = false
  }
}

async function handleStopService() {
  try {
    actionLoading.value = true
    // Disable HA service via ns.ha RPCD
    await ubusCall('ns.ha', 'disable', {})
    notificationsStore.createNotification({
      title: Success,
      description: 'HA service stopped. Use Enable to restart.',
      kind: 'success'
    })
    await fetchStatus()
  } catch (err: any) {
    error.value = {
      title: 'Failed to stop HA service',
      description: getAxiosErrorMessage(err)
    }
  } finally {
    actionLoading.value = false
    showStopService.value = false
  }
}

async function handleEnableService() {
  try {
    actionLoading.value = true
    // Enable HA service via ns.ha RPCD
    await ubusCall('ns.ha', 'enable', {})
    notificationsStore.createNotification({
      title: Success,
      description: 'HA service enabled successfully.',
      kind: 'success'
    })
    await fetchStatus()
  } catch (err: any) {
    const errData = err?.response?.data?.data
    const errMsg = typeof errData === 'object' ? errData?.error : errData
    if (errMsg === 'HA is not configured' || errMsg?.includes?.('not configured')) {
      error.value = {
        title: t('HA Not Configured'),
        description: t('Configure primary and backup nodes before enabling HA.')
      }
    } else {
      error.value = {
        title: 'Failed to enable HA service',
        description: getAxiosErrorMessage(err)
      }
    }
  } finally {
    actionLoading.value = false
  }
}

async function handleReset(role: string) {
  try {
    actionLoading.value = true
    await ubusCall('ns.ha', 'reset', { role })
    notificationsStore.createNotification({
      title: Success,
      description: t('ha.reset_success'),
      kind: 'success'
    })
    await fetchStatus()
  } catch (err: any) {
    error.value = {
      title: t('error.ha_reset_failed'),
      description: getAxiosErrorMessage(err)
    }
  } finally {
    actionLoading.value = false
    showReset.value = false
  }
}

function onConfigured() {
  showWizard.value = false
  configuredBanner.value = true
  fetchStatus()
}

onMounted(() => {
  fetchStatus()
  startAutoRefresh()
})

onUnmounted(() => {
  stopAutoRefresh()
})
</script>

<template>
  <NeHeading tag="h3" class="mb-2">{{ t('High availability') }}</NeHeading>
  <p class="mb-6 max-w-2xl text-sm text-gray-500 dark:text-gray-400">
    Configure and enable high availability (HA) for your NethSecurity cluster by designating a
    backup/secondary node, monitoring failover between nodes, and ensuring configuration synchronization
    across both nodes.
  </p>

  <!-- Success banner after wizard -->
  <NeInlineNotification
    v-if="configuredBanner"
    class="mb-6"
    kind="success"
    title="High availability configured"
    description="The firewall cluster has been successfully set up."
    :showCloseButton="true"
    @close="configuredBanner = false"
  />

  <!-- Error notification -->
  <NeInlineNotification
    v-if="error.title"
    class="mb-6"
    kind="error"
    :title="error.title"
    :description="error.description"
  />

  <!-- Loading skeleton -->
  <NeSkeleton v-if="loading" :lines="6" />

  <!-- Not configured state -->
  <template v-else-if="!isConfigured">
    <NeEmptyState
      :icon="['fas', 'server']"
      :title="t('High availability not configured')"
      :description="
        t(
          'Set up a high availability cluster to enable automatic failover and ensure uninterrupted network service.'
        )
      "
    >
      <NeButton kind="primary" @click="showWizard = true">
        <template #prefix>
          <FontAwesomeIcon :icon="faServer" />
        </template>
        {{ t('Configure') }}
      </NeButton>
    </NeEmptyState>
  </template>

  <!-- Configured state with tabs -->
  <template v-else>
    <NeTabs
      :tabs="tabs"
      :selected="selectedTab"
      :sr-select-tab-label="t('ne_tabs.select_a_tab')"
      :sr-tabs-label="t('ne_tabs.tabs')"
      class="mb-8"
      @select-tab="selectedTab = $event"
    />
    <HaOverviewTab
      v-if="selectedTab === 'overview'"
      :status="haStatus"
      :action-loading="actionLoading"
      :is-service-stopped="isServiceStopped"
      @force-sync="showForceSync = true"

      @stop-service="showStopService = true"
      @enable-service="handleEnableService"
      @reset="showReset = true"
      @refresh="fetchStatus"
    />
    <HaManagedInterfacesTab v-if="selectedTab === 'managed-interfaces'" :role="haStatus.role ?? 'primary'" />
  </template>

  <!-- Wizard drawer -->
  <HaSetupWizard :is-shown="showWizard" @close="showWizard = false" @configured="onConfigured" />

  <!-- Action modals -->
  <HaActionModals
    :show-force-sync-modal="showForceSync"

    :show-stop-modal="showStopService"
    :show-reset-modal="showReset"
    :loading="actionLoading"
    @close-force-sync="showForceSync = false"

    @close-stop="showStopService = false"
    @close-reset="showReset = false"
    @confirm-force-sync="handleForceSync"

    @confirm-stop="handleStopService"
    @confirm-reset="handleReset(haStatus.role ?? 'primary')"
  />
</template>
