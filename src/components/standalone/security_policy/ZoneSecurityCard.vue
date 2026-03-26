<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  #49: Per-zone security dashboard — shows which services protect each zone
  #50: Interface-level traffic stats per zone
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { NeSkeleton, NeBadge, NeCard } from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()

const loading = ref(true)
const zoneData = ref<Record<string, any>>({})
const trafficStats = ref<Record<string, any>>({})

const fetchZoneSecurity = async () => {
  try {
    loading.value = true
    const [secRes, statsRes] = await Promise.allSettled([
      ubusCall('ns.secpolicy', 'get-zone-security', {}),
      ubusCall('ns.dashboard', 'zone-traffic-stats', {})
    ])
    if (secRes.status === 'fulfilled') {
      zoneData.value = secRes.value?.data?.zones || {}
    }
    if (statsRes.status === 'fulfilled') {
      trafficStats.value = statsRes.value?.data?.result || {}
    }
  } catch {
    zoneData.value = {}
  } finally {
    loading.value = false
  }
}

onMounted(fetchZoneSecurity)

const zoneIcon = (name: string) => {
  if (name === 'lan') return 'network-wired'
  if (name === 'wan') return 'globe'
  if (name === 'guest') return 'user-group'
  if (name.includes('ipsec') || name.includes('overlay') || name.includes('nsbond')) return 'lock'
  if (name === 'bonding') return 'link'
  return 'shield-halved'
}

const zoneColor = (name: string) => {
  if (name === 'lan') return 'text-blue-600 dark:text-blue-400'
  if (name === 'wan') return 'text-red-600 dark:text-red-400'
  if (name === 'guest') return 'text-amber-600 dark:text-amber-400'
  if (name.includes('ipsec') || name.includes('nsbond')) return 'text-purple-600 dark:text-purple-400'
  return 'text-gray-600 dark:text-gray-400'
}
</script>

<template>
  <NeCard :title="t('standalone.security_policy.zone_security_title')">
    <NeSkeleton v-if="loading" :lines="4" size="sm" />
    <div v-else-if="Object.keys(zoneData).length === 0" class="text-sm text-gray-500">
      {{ t('standalone.security_policy.no_zones') }}
    </div>
    <div v-else class="space-y-4">
      <div
        v-for="(zone, zname) in zoneData"
        :key="zname"
        class="rounded-lg border border-gray-200 p-3 dark:border-gray-700"
      >
        <div class="flex items-center gap-2 mb-2">
          <FontAwesomeIcon :icon="['fas', zoneIcon(String(zname))]" class="h-4 w-4" :class="zoneColor(String(zname))" />
          <span class="font-semibold text-sm">{{ zone.label || zname }}</span>
          <NeBadge :text="zone.input_policy || 'REJECT'" :kind="zone.input_policy === 'ACCEPT' ? 'warning' : 'success'" size="sm" />
        </div>

        <!-- #50: Traffic stats for this zone -->
        <div v-if="trafficStats[String(zname)]" class="flex gap-3 mb-2">
          <div class="text-center px-2">
            <p class="text-[10px] text-gray-400">IPS Events</p>
            <p class="text-sm font-bold" :class="trafficStats[String(zname)].ips_events > 0 ? 'text-amber-600' : ''">
              {{ trafficStats[String(zname)].ips_events || 0 }}
            </p>
          </div>
          <div class="text-center px-2">
            <p class="text-[10px] text-gray-400">DPI Flows</p>
            <p class="text-sm font-bold">{{ trafficStats[String(zname)].dpi_flows || 0 }}</p>
          </div>
        </div>

        <!-- Services protecting this zone -->
        <div v-if="zone.services && zone.services.length > 0" class="mb-2">
          <p class="text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t('standalone.security_policy.zone_services') }}</p>
          <div class="flex flex-wrap gap-1">
            <NeBadge v-for="svc in zone.services" :key="svc" :text="svc" kind="info" size="sm" />
          </div>
        </div>
        <div v-else class="mb-2">
          <p class="text-xs text-gray-400">{{ t('standalone.security_policy.no_services') }}</p>
        </div>

        <!-- Active policies for this zone -->
        <div v-if="zone.policies && zone.policies.length > 0">
          <p class="text-xs text-gray-500 dark:text-gray-400 mb-1">{{ t('standalone.security_policy.zone_policies') }}</p>
          <div class="flex flex-wrap gap-1">
            <NeBadge
              v-for="pol in zone.policies"
              :key="pol.id"
              :text="`${pol.name} (${pol.direction === 'inbound' ? '←' : '→'} ${pol.peer_zone})`"
              :kind="pol.action === 'deny' ? 'error' : pol.action === 'monitor' ? 'warning' : 'success'"
              size="sm"
            />
          </div>
        </div>
        <div v-else>
          <p class="text-xs text-gray-400">{{ t('standalone.security_policy.no_policies') }}</p>
        </div>
      </div>
    </div>
  </NeCard>
</template>
