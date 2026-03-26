<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'
import { NeHeading, NeTabs } from '@nethesis/vue-components'
import WebFilterSettingsTab from '@/components/standalone/webfilter/WebFilterSettingsTab.vue'
import WebFilterCategoriesTab from '@/components/standalone/webfilter/WebFilterCategoriesTab.vue'
import WebFilterCustomRulesTab from '@/components/standalone/webfilter/WebFilterCustomRulesTab.vue'
import WebFilterStatsTab from '@/components/standalone/webfilter/WebFilterStatsTab.vue'

const { t } = useI18n()

const tabs = ref([
  { name: 'settings', label: 'Settings' },
  { name: 'categories', label: 'Categories' },
  { name: 'custom_rules', label: 'Custom Rules' },
  { name: 'statistics', label: 'Statistics' },
])

const selectedTab = ref('settings')
</script>

<template>
  <div class="flex flex-col">
    <NeHeading tag="h3" class="mb-7">{{ t('Web Content Filter') }}</NeHeading>
    <NeTabs :tabs="tabs" :selected="selectedTab" @selectTab="(tab: string) => selectedTab = tab" class="mb-8">
      <template #settings>
        <WebFilterSettingsTab />
      </template>
      <template #categories>
        <WebFilterCategoriesTab />
      </template>
      <template #custom_rules>
        <WebFilterCustomRulesTab />
      </template>
      <template #statistics>
        <WebFilterStatsTab />
      </template>
    </NeTabs>
  </div>
</template>
