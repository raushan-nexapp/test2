<!--
    Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import {
  getAxiosErrorMessage,
  NeButton,
  NeHeading,
  NeTabs,
  NeTooltip
} from '@nethesis/vue-components'
import { useTabs } from '@/composables/useTabs'
import TrafficMonitor from '@/components/standalone/monitoring/TrafficMonitor.vue'
import ConnectivityMonitor from '@/components/standalone/monitoring/ConnectivityMonitor.vue'
import VpnMonitor from '@/components/standalone/monitoring/VpnMonitor.vue'
import SecurityMonitor from '@/components/standalone/monitoring/SecurityMonitor.vue'
import { isStandaloneMode } from '@/lib/config'
import { onMounted, ref } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'
import InstantTrafficMonitor from '@/components/standalone/monitoring/InstantTrafficMonitor.vue'
import SdwanFabricOverview from '@/components/standalone/monitoring/SdwanFabricOverview.vue'
import AppTrafficDashboard from '@/components/standalone/monitoring/AppTrafficDashboard.vue'

const { t } = useI18n()

const { tabs, selectedTab } = useTabs([
  {
    name: 'traffic',
    label: t('standalone.real_time_monitor.traffic')
  },
  {
    name: 'connectivity',
    label: t('standalone.real_time_monitor.connectivity')
  },
  {
    name: 'vpn',
    label: t('standalone.real_time_monitor.vpn')
  },
  {
    name: 'security',
    label: t('standalone.real_time_monitor.security')
  },
  {
    name: 'instant-traffic',
    label: t('standalone.real_time_monitor.instant_traffic')
  },
  {
    name: 'sdwan-fabric',
    label: t('SD-WAN Fabric')
  },
  {
    name: 'app-traffic',
    label: t('App Traffic')
  }
])

const isLinkedToController = ref(false)
const controllerUrl = ref('')

const loading = ref({
  getControllerSettings: false
})

const error = ref({
  getControllerSettings: '',
  getControllerSettingsDescription: ''
})

onMounted(() => {
  getControllerSettings()
})

async function getControllerSettings() {
  loading.value.getControllerSettings = true
  error.value.getControllerSettings = ''
  error.value.getControllerSettingsDescription = ''

  try {
    const res = await ubusCall('ns.plug', 'status')

    if (res.data.server) {
      isLinkedToController.value = true
      controllerUrl.value = res.data.server
    } else {
      isLinkedToController.value = false
    }
  } catch (err: any) {
    console.error(err)
    error.value.getControllerSettings = t('error.cannot_fetch_controller_registration_status')
    error.value.getControllerSettingsDescription = t(getAxiosErrorMessage(err))
  } finally {
    loading.value.getControllerSettings = false
  }
}

function openNetdata() {
  window.open('http://' + window.location.hostname + ':19999')
}

function openGrafana() {
  window.open(controllerUrl.value + '/grafana')
}
</script>
<template>
  <div>
    <div class="mb-8 flex flex-col justify-between gap-6 md:flex-row md:items-center">
      <NeHeading tag="h3">
        {{ t('standalone.real_time_monitor.title') }}
      </NeHeading>
    </div>
    <p class="mb-4 max-w-2xl text-gray-500 dark:text-gray-400">
      {{ t('standalone.real_time_monitor.description') }}
    </p>
    <NeTabs
      :tabs="tabs"
      :selected="selectedTab"
      :sr-tabs-label="t('ne_tabs.tabs')"
      :sr-select-tab-label="t('ne_tabs.select_a_tab')"
      class="mb-8"
      @select-tab="selectedTab = $event"
    />
    <TrafficMonitor v-if="selectedTab === 'traffic'" />
    <ConnectivityMonitor v-else-if="selectedTab === 'connectivity'" />
    <VpnMonitor v-else-if="selectedTab === 'vpn'" />
    <SecurityMonitor v-else-if="selectedTab === 'security'" />
    <InstantTrafficMonitor v-else-if="selectedTab == 'instant-traffic'" />
    <SdwanFabricOverview v-else-if="selectedTab === 'sdwan-fabric'" />
    <AppTrafficDashboard v-else-if="selectedTab === 'app-traffic'" />
  </div>
</template>
