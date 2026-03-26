<!--
    Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { NeHeading, NeTabs } from '@nethesis/vue-components'
import { useI18n } from 'vue-i18n'
import RoutesContent from '@/components/standalone/routes/RoutesContent.vue'
import { useTabs } from '@/composables/useTabs'

const { t } = useI18n()

// tabs management
const { tabs, selectedTab } = useTabs([
  {
    name: 'routes-ipv4',
    label: t('standalone.routes.tabs.routes_ipv4')
  },
  {
    name: 'routes-ipv6',
    label: t('standalone.routes.tabs.routes_ipv6')
  }
])
</script>

<template>
  <NeHeading tag="h3" class="mb-7">{{ t('Routing Table') }}</NeHeading>
  <div>
    <NeTabs
      :selected="selectedTab"
      :sr-select-tab-label="t('ne_tabs.select_a_tab')"
      :sr-tabs-label="t('ne_tabs.tabs')"
      :tabs="tabs"
      class="mb-8"
      @select-tab="selectedTab = $event"
    />
    <RoutesContent v-if="selectedTab == 'routes-ipv4'" :protocol="'ipv4'" />
    <RoutesContent v-if="selectedTab == 'routes-ipv6'" :protocol="'ipv6'" />
  </div>
</template>
