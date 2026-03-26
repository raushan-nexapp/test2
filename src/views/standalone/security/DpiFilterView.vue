<!--
    Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { NeHeading, NeTabs, NeToggle, NeInlineNotification } from '@nethesis/vue-components'
import { useI18n } from 'vue-i18n'
import { ref, onMounted } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'
import DpiRules from '@/components/standalone/dpi/DpiRules.vue'
import DpiExceptions from '@/components/standalone/dpi/DpiExceptions.vue'
import { useTabs } from '@/composables/useTabs'
import DpiPolicy from '@/components/standalone/dpi/DpiPolicy.vue'
import DpiAppDatabase from '@/components/standalone/dpi/DpiAppDatabase.vue'
const { t } = useI18n()
const { tabs, selectedTab } = useTabs([
  { name: 'rules', label: t('standalone.dpi.rules') },
  { name: 'exceptions', label: t('standalone.dpi.exceptions') },
  { name: 'policy', label: t('Policy') },
  { name: 'app-database', label: t('App Database') }
])

const dpiEnabled = ref(false)
const loading = ref(false)
const error = ref('')

async function fetchStatus() {
  try {
    const res = await ubusCall('ns.netifyd', 'status')
    dpiEnabled.value = res.data?.enabled ?? false
  } catch (e: any) {
    error.value = e.message || 'Failed to fetch DPI status'
  }
}

async function toggleDpi(value: boolean) {
  loading.value = true
  error.value = ''
  try {
    await ubusCall('ns.netifyd', value ? 'enable' : 'disable')
    dpiEnabled.value = value
  } catch (e: any) {
    error.value = e.message || 'Failed to toggle DPI engine'
    dpiEnabled.value = !value
  } finally {
    loading.value = false
  }
}

onMounted(fetchStatus)
</script>

<template>
  <div class="text-sm">
    <NeHeading tag="h3" class="mb-7">{{ t('DPI Engine') }}</NeHeading>
     <p class="mb-4 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
      {{ t('Configure Deep Packet Inspection (DPI) rules to filter and restrict traffic based on applications, with interface-specific exceptions.') }}
    </p>

    <NeInlineNotification
      v-if="error"
      kind="error"
      :title="error"
      class="mb-4"
    />

    <NeToggle
      :modelValue="dpiEnabled"
      :label="dpiEnabled ? 'Enabled' : 'Disabled'"
      :topLabel="'DPI Engine'"
      :disabled="loading"
      @update:model-value="toggleDpi"
      class="mb-6"
    />

    <template v-if="dpiEnabled">
      <NeTabs :tabs="tabs" :selected="selectedTab" :sr-tabs-label="t('ne_tabs.tabs')"
        :sr-select-tab-label="t('ne_tabs.select_a_tab')" class="mb-8" @select-tab="selectedTab = $event" />
      <DpiRules v-if="selectedTab === 'rules'" />
      <DpiExceptions v-else-if="selectedTab === 'exceptions'" />
      <DpiPolicy v-else-if="selectedTab === 'policy'" />
      <DpiAppDatabase v-else-if="selectedTab === 'app-database'" />
    </template>
  </div>
</template>
