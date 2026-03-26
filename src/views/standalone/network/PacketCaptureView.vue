<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeTabs, NeInlineNotification } from '@nethesis/vue-components'
import { usePacketCaptureStore } from '@/stores/standalone/packetCapture'
import CaptureConfigForm from '@/components/standalone/packet_capture/CaptureConfigForm.vue'
import CaptureStatusPanel from '@/components/standalone/packet_capture/CaptureStatusPanel.vue'
import CaptureFilesTable from '@/components/standalone/packet_capture/CaptureFilesTable.vue'

const { t } = useI18n()
const store = usePacketCaptureStore()

const tabs = ref([
  { name: 'capture', label: t('standalone.packet_capture.tabs.new_capture') },
  { name: 'files', label: t('standalone.packet_capture.tabs.capture_files') }
])
const selectedTab = ref('capture')

onMounted(async () => {
  await Promise.all([store.fetchInterfaces(), store.fetchStatus(), store.fetchCaptureFiles()])
})
</script>

<template>
  <div>
    <!-- Performance warning banner when capture is running -->
    <NeInlineNotification
      v-if="store.hasRunningCapture"
      kind="warning"
      :title="t('standalone.packet_capture.performance_warning_title')"
      :description="t('standalone.packet_capture.performance_warning_description')"
      class="mb-4"
    />

    <!-- Live status panel (visible on BOTH tabs when capture is running) -->
    <CaptureStatusPanel v-if="store.hasRunningCapture" class="mb-6" />

    <!-- Tabs -->
    <NeTabs
      :tabs="tabs"
      :selected="selectedTab"
      :sr-tabs-label="t('ne_tabs.tabs')"
      :sr-select-tab-label="t('ne_tabs.select_a_tab')"
      class="mb-8"
      @select-tab="selectedTab = $event"
    />

    <!-- Tab content -->
    <CaptureConfigForm v-if="selectedTab === 'capture'" />
    <CaptureFilesTable v-else-if="selectedTab === 'files'" />
  </div>
</template>

<style scoped>
@reference "@/assets/main.css";
</style>
