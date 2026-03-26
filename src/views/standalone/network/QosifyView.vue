<!--
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeHeading,
  NeTabs,
  NeToggle,
  NeInlineNotification,
  NeSkeleton,
  NeBadge,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { useFirewallStore } from '@/stores/standalone/firewall'
import { useNotificationsStore } from '@/stores/notifications'
import { useQosify } from '@/composables/useQosify'
import { Success, Saved } from '@/lib/tost'
import InterfaceTab from '@/components/standalone/qosify/InterfaceTab.vue'
import RulesTab from '@/components/standalone/qosify/RulesTab.vue'
import OverviewTab from '@/components/standalone/qosify/OverviewTab.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const firewallConfig = useFirewallStore()
const notificationsStore = useNotificationsStore()
const { getServiceStatus, setServiceEnabled } = useQosify()

const loading = ref(true)
const qosEnabled = ref(false)
const qosRunning = ref(false)
const savingToggle = ref(false)
const error = ref({ title: '', description: '' })

const tabs = [
  { name: 'interfaces', label: t('standalone.qosify.tab_interfaces') },
  { name: 'rules', label: t('standalone.qosify.tab_rules') },
  { name: 'overview', label: t('standalone.qosify.tab_overview') }
]

const selectedTab = ref('interfaces')

async function fetchServiceStatus() {
  try {
    const status = await getServiceStatus() as any
    if (status && !status.error) {
      qosEnabled.value = status.enabled
      qosRunning.value = status.running
    }
  } catch (err: any) {
    error.value.title = t('error.cannot_retrieve_qos_interfaces')
    error.value.description = t(getAxiosErrorMessage(err))
  }
}

async function toggleService() {
  error.value = { title: '', description: '' }
  savingToggle.value = true
  try {
    await setServiceEnabled(qosEnabled.value)
    notificationsStore.createNotification({
      title: Success,
      description: Saved,
      kind: 'success'
    })
    await fetchServiceStatus()
  } catch (err: any) {
    qosEnabled.value = !qosEnabled.value
    error.value.title = 'Error'
    error.value.description = t(getAxiosErrorMessage(err))
  } finally {
    savingToggle.value = false
  }
}

onMounted(async () => {
  await fetchServiceStatus()
  if (firewallConfig.loading || firewallConfig.error) {
    firewallConfig.fetch()
  }
  loading.value = false
})
</script>

<template>
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'chart-simple']" class="mr-2 h-5 w-5" aria-hidden="true" />
    {{ t('standalone.qosify.title') }}
  </NeHeading>
  <p class="mb-6 max-w-4xl text-sm font-normal text-gray-500 dark:text-gray-400">
    {{ t('standalone.qosify.description') }}
  </p>

  <NeSkeleton v-if="loading" :lines="4" />

  <template v-else>
    <!-- Service toggle -->
    <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <div class="flex items-center justify-between">
        <div>
          <NeToggle
            v-model="qosEnabled"
            :label="qosEnabled ? t('common.enabled') : t('common.disabled')"
            :top-label="t('standalone.qosify.service_label')"
            :disabled="savingToggle"
            @update:modelValue="toggleService"
          />
        </div>
        <NeBadge
          v-if="qosEnabled"
          :kind="qosRunning ? 'success' : 'warning'"
          :text="qosRunning ? t('standalone.qosify.service_running') : t('standalone.qosify.service_stopped')"
        />
      </div>
    </div>

    <NeInlineNotification
      v-if="error.description"
      :title="error.title"
      :description="error.description"
      class="mb-6"
      kind="error"
    />

    <!-- Tabs -->
    <NeTabs
      :tabs="tabs"
      :selected="selectedTab"
      :sr-select-tab-label="t('ne_tabs.select_a_tab')"
      :sr-tabs-label="t('ne_tabs.tabs')"
      class="mb-8"
      @select-tab="selectedTab = $event"
    />

    <InterfaceTab v-if="selectedTab === 'interfaces'" :firewall-zones="firewallConfig.zones" />
    <RulesTab v-if="selectedTab === 'rules'" />
    <OverviewTab v-if="selectedTab === 'overview'" />
  </template>
</template>
