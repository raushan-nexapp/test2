<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeTextInput,
  NeButton,
  NeSkeleton,
  NeInlineNotification,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()

const searchIp = ref('')
const loading = ref(false)
const result = ref<any>(null)
const error = ref('')

async function correlate() {
  if (!searchIp.value.trim()) return
  error.value = ''
  result.value = null
  loading.value = true
  try {
    const res = await ubusCall('ns.dashboard', 'correlate-events', { ip: searchIp.value.trim() })
    result.value = res.data?.result || res.data
  } catch (err: any) {
    error.value = getAxiosErrorMessage(err)
  } finally {
    loading.value = false
  }
}

const totalEvents = () => {
  if (!result.value) return 0
  return (result.value.ips_events?.length || 0) +
    (result.value.banip_hits?.length || 0) +
    (result.value.gateway_requests?.length || 0)
}
</script>

<template>
  <div class="flex flex-col gap-y-4">
    <p class="text-sm text-gray-500 dark:text-gray-400">
      {{ t('standalone.security_correlation.description') }}
    </p>

    <div class="flex flex-row gap-3 items-end">
      <NeTextInput
        v-model="searchIp"
        :label="t('standalone.security_correlation.ip_address')"
        placeholder="192.168.1.100"
        class="w-[250px]"
        @keyup.enter="correlate"
      />
      <NeButton kind="primary" :disabled="loading || !searchIp.trim()" @click="correlate">
        <FontAwesomeIcon :icon="['fas', 'magnifying-glass']" class="mr-2" />
        {{ t('standalone.security_correlation.lookup') }}
      </NeButton>
    </div>

    <NeInlineNotification v-if="error" kind="error" :title="t('common.error')" :description="error" />

    <NeSkeleton v-if="loading" :lines="4" size="lg" />

    <template v-if="result && !loading">
      <div class="flex gap-3 mb-2">
        <NeBadge :text="`${t('standalone.security_correlation.total')}: ${totalEvents()}`" kind="secondary" />
        <NeBadge :text="`IPS: ${result.ips_events?.length || 0}`" :kind="result.ips_events?.length > 0 ? 'warning' : 'secondary'" />
        <NeBadge :text="`BanIP: ${result.banip_hits?.length || 0}`" :kind="result.banip_hits?.length > 0 ? 'error' : 'secondary'" />
        <NeBadge :text="`Proxy: ${result.gateway_requests?.length || 0}`" kind="secondary" />
      </div>

      <!-- IPS Events -->
      <div v-if="result.ips_events?.length > 0">
        <h4 class="text-sm font-semibold mb-2">{{ t('standalone.security_correlation.ips_events') }}</h4>
        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('standalone.security_correlation.timestamp') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.security_correlation.action') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.security_correlation.message') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.security_correlation.priority') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(evt, i) in result.ips_events.slice(-20)" :key="i">
              <NeTableCell>{{ evt.timestamp }}</NeTableCell>
              <NeTableCell>
                <NeBadge :text="evt.action" :kind="evt.action === 'drop' ? 'error' : 'warning'" size="sm" />
              </NeTableCell>
              <NeTableCell>
                <span class="text-xs">{{ evt.msg }}</span>
              </NeTableCell>
              <NeTableCell>{{ evt.priority }}</NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- BanIP Hits -->
      <div v-if="result.banip_hits?.length > 0" class="mt-4">
        <h4 class="text-sm font-semibold mb-2">{{ t('standalone.security_correlation.banip_hits') }}</h4>
        <div class="rounded border border-gray-200 dark:border-gray-700 p-3 max-h-48 overflow-y-auto">
          <p v-for="(hit, i) in result.banip_hits.slice(-20)" :key="i" class="text-xs font-mono text-gray-600 dark:text-gray-300 leading-relaxed">
            {{ hit }}
          </p>
        </div>
      </div>

      <!-- Gateway Requests -->
      <div v-if="result.gateway_requests?.length > 0" class="mt-4">
        <h4 class="text-sm font-semibold mb-2">{{ t('standalone.security_correlation.proxy_requests') }}</h4>
        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('standalone.gateway.method') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.gateway.url') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.gateway.result') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.gateway.size') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(req, i) in result.gateway_requests.slice(-20)" :key="i">
              <NeTableCell>{{ req.method }}</NeTableCell>
              <NeTableCell>
                <span class="text-xs break-all">{{ req.url }}</span>
              </NeTableCell>
              <NeTableCell>
                <NeBadge :text="req.result" :kind="req.result?.includes('DENIED') ? 'error' : 'secondary'" size="sm" />
              </NeTableCell>
              <NeTableCell>{{ req.size }}</NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <p v-if="totalEvents() === 0" class="text-sm text-gray-500 dark:text-gray-400 mt-2">
        {{ t('standalone.security_correlation.no_events') }}
      </p>
    </template>
  </div>
</template>
