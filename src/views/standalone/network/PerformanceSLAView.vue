<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { NeHeading, NeTabs } from '@nethesis/vue-components'
import { useTabs } from '@/composables/useTabs'
import PathMonitorList from '@/components/standalone/performancesla/PathMonitorList.vue'
import QualityTierList from '@/components/standalone/performancesla/QualityTierList.vue'
import SteeringPolicyList from '@/components/standalone/performancesla/SteeringPolicyList.vue'
import TierMatrix from '@/components/standalone/performancesla/TierMatrix.vue'
import HealthDashboard from '@/components/standalone/performancesla/HealthDashboard.vue'
import TenantList from '@/components/standalone/performancesla/TenantList.vue'

const { t } = useI18n()

const { tabs, selectedTab } = useTabs([
  {
    name: 'health-dashboard',
    label: t('Health Dashboard')
  },
  {
    name: 'path-monitors',
    label: t('Path Monitors')
  },
  {
    name: 'quality-tiers',
    label: t('SLA Thresholds')
  },
  {
    name: 'steering-policies',
    label: t('Traffic Steering')
  },
  {
    name: 'tenants',
    label: t('Tenants')
  },
  {
    name: 'sdwan-matrix',
    label: t('Quality Matrix')
  }
])
</script>

<template>
  <div class="mb-3 flex flex-col justify-between gap-6 md:flex-row md:items-center">
    <NeHeading tag="h3">
      {{ t('Performance SLA') }}
    </NeHeading>
  </div>
  <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
    {{
      t(
        'Define SLA thresholds, configure path monitors, set up traffic steering policies, and view the real-time quality matrix.'
      )
    }}
  </p>
  <NeTabs
    :tabs="tabs"
    :selected="selectedTab"
    :srTabsLabel="t('ne_tabs.tabs')"
    :srSelectTabLabel="t('ne_tabs.select_a_tab')"
    @selectTab="selectedTab = $event"
    class="mb-8"
  />
  <div v-if="selectedTab === 'health-dashboard'">
    <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">
      {{ t('Real-time health metrics for each WAN link member. Shows RTT, jitter, loss, MOS, and SLA status from active health checks.') }}
    </p>
    <HealthDashboard />
  </div>
  <div v-else-if="selectedTab === 'path-monitors'">
    <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">
      {{ t('Configure path monitors to track WAN link quality. Monitors define health check targets, intervals, and failover thresholds.') }}
    </p>
    <PathMonitorList />
  </div>
  <div v-else-if="selectedTab === 'quality-tiers'">
    <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">
      {{ t('Define quality tiers with latency, jitter, and packet loss thresholds. These tiers determine how links are classified for SD-WAN steering.') }}
    </p>
    <QualityTierList />
  </div>
  <div v-else-if="selectedTab === 'steering-policies'">
    <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">
      {{ t('Configure steering policies to control how traffic is routed across SD-WAN paths based on quality, cost, or manual selection.') }}
    </p>
    <SteeringPolicyList />
  </div>
  <div v-else-if="selectedTab === 'tenants'">
    <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">
      {{ t('Manage per-subnet tenant QoS. Each tenant gets fair-share bandwidth allocation based on priority weights.') }}
    </p>
    <TenantList />
  </div>
  <div v-else-if="selectedTab === 'sdwan-matrix'">
    <p class="mb-4 text-sm text-gray-500 dark:text-gray-400">
      {{ t('View the real-time quality matrix showing which tier each WAN link meets for each path monitor.') }}
    </p>
    <TierMatrix />
  </div>
</template>
