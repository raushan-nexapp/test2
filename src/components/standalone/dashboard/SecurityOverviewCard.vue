<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ubusCall } from '@/lib/standalone/ubus'
import { NeCard, NeLink, NeSkeleton, NeBadge } from '@nethesis/vue-components'
import { onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import router from '@/router'
import { getStandaloneRoutePrefix } from '@/lib/router'
import { useRoute } from 'vue-router'

const { t } = useI18n()
const route = useRoute()

const REFRESH_INTERVAL = 20000 + Math.random() * 10 * 1000
const loading = ref(true)
const intervalId = ref(0)

const stats = ref({
  ips_events: 0,
  banned_ips: 0,
  dns_blocked: 0,
  dpi_flows: 0,
  av_infected: 0,
  spam_count: 0
})

function goTo(path: string) {
  router.push(`${getStandaloneRoutePrefix(route)}${path}`)
}

async function fetchStats() {
  try {
    loading.value = true
    const results = await Promise.allSettled([
      ubusCall('ns.snort', 'get-event-stats', {}),
      ubusCall('ns.threatshield', 'ip-counters', {}),
      ubusCall('ns.threatshield', 'dns-get-stats', {}),
      ubusCall('ns.netifyd', 'get-flows', {}),
      ubusCall('ns.gateway', 'get-av-stats', {}),
      ubusCall('ns.antispam', 'get-stats', {})
    ])

    if (results[0].status === 'fulfilled') {
      stats.value.ips_events = results[0].value?.data?.total || 0
    }
    if (results[1].status === 'fulfilled') {
      stats.value.banned_ips = results[1].value?.data?.counter || 0
    }
    if (results[2].status === 'fulfilled') {
      stats.value.dns_blocked = results[2].value?.data?.blocked_domains || 0
    }
    if (results[3].status === 'fulfilled') {
      stats.value.dpi_flows = results[3].value?.data?.total || 0
    }
    if (results[4].status === 'fulfilled') {
      stats.value.av_infected = results[4].value?.data?.infected || 0
    }
    if (results[5].status === 'fulfilled') {
      stats.value.spam_count = results[5].value?.data?.spam || 0
    }
  } catch {
    // Silently fail — dashboard card should not block other cards
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  fetchStats()
  intervalId.value = window.setInterval(fetchStats, REFRESH_INTERVAL)
})

onUnmounted(() => {
  if (intervalId.value) {
    clearInterval(intervalId.value)
  }
})
</script>

<template>
  <NeCard class="sm:col-span-2">
    <template #title>
      <div class="flex items-center gap-2">
        <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="h-5 w-5 text-primary-600 dark:text-primary-400" />
        <NeLink @click="goTo('/security/security-policy')">
          {{ t('standalone.dashboard.security_overview') }}
        </NeLink>
      </div>
    </template>
    <NeSkeleton v-if="loading" :lines="3" size="sm" />
    <div v-else class="grid grid-cols-3 gap-3">
      <div class="cursor-pointer rounded-lg border border-gray-100 p-2 text-center dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800" @click="goTo('/security/ips')">
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.dashboard.sec_ips_events') }}</p>
        <p class="text-lg font-bold" :class="stats.ips_events > 0 ? 'text-amber-600' : ''">{{ stats.ips_events }}</p>
      </div>
      <div class="cursor-pointer rounded-lg border border-gray-100 p-2 text-center dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800" @click="goTo('/security/threat-shield-ip')">
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.dashboard.sec_banned_ips') }}</p>
        <p class="text-lg font-bold">{{ stats.banned_ips }}</p>
      </div>
      <div class="cursor-pointer rounded-lg border border-gray-100 p-2 text-center dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800" @click="goTo('/security/threat-shield-dns')">
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.dashboard.sec_dns_blocked') }}</p>
        <p class="text-lg font-bold">{{ stats.dns_blocked }}</p>
      </div>
      <div class="cursor-pointer rounded-lg border border-gray-100 p-2 text-center dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800" @click="goTo('/security/dpi')">
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.dashboard.sec_dpi_flows') }}</p>
        <p class="text-lg font-bold">{{ stats.dpi_flows }}</p>
      </div>
      <div class="cursor-pointer rounded-lg border border-gray-100 p-2 text-center dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800" @click="goTo('/security/antivirus')">
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.dashboard.sec_av_infected') }}</p>
        <p class="text-lg font-bold" :class="stats.av_infected > 0 ? 'text-red-600' : ''">{{ stats.av_infected }}</p>
      </div>
      <div class="cursor-pointer rounded-lg border border-gray-100 p-2 text-center dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800" @click="goTo('/security/anti-spam')">
        <p class="text-xs text-gray-500 dark:text-gray-400">{{ t('standalone.dashboard.sec_spam') }}</p>
        <p class="text-lg font-bold" :class="stats.spam_count > 0 ? 'text-amber-600' : ''">{{ stats.spam_count }}</p>
      </div>
    </div>
  </NeCard>
</template>
