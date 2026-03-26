<!--
    Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  NeBadge, NeSkeleton, NeButton, NeCard,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell,
  NeTextInput, NeInlineNotification
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const loading = ref(true)
const stats = ref<Record<string, number>>({})

// Service status (#20)
const serviceStatus = ref({
  postfix_running: false,
  rspamd_running: false,
  enabled: '0'
})

// Mail test (#23)
const testRecipient = ref('')
const testSending = ref(false)
const testResult = ref<any>(null)

const fetchStats = async () => {
  try {
    loading.value = true
    const [statsRes, statusRes] = await Promise.all([
      ubusCall('ns.antispam', 'get-stats', {}),
      ubusCall('ns.antispam', 'get-service-status', {}).catch(() => null)
    ])
    stats.value = statsRes.data || {}
    if (statusRes?.data) {
      serviceStatus.value = statusRes.data
    }
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: err?.message || t('standalone.antispam.stats_load_error'),
      kind: 'error'
    })
  } finally {
    loading.value = false
  }
}

const sendTestEmail = async () => {
  if (!testRecipient.value.trim()) return
  testSending.value = true
  testResult.value = null
  try {
    const res = await ubusCall('ns.antispam', 'test-relay', { recipient: testRecipient.value.trim() })
    testResult.value = res.data
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: err?.message || t('standalone.antispam.test_error'),
      kind: 'error'
    })
  } finally {
    testSending.value = false
  }
}

onMounted(fetchStats)

const statLabels: Record<string, { label: string; color: string }> = {
  scanned: { label: 'standalone.antispam.messages_scanned', color: 'text-blue-600 dark:text-blue-400' },
  spam: { label: 'standalone.antispam.spam_detected', color: 'text-red-600 dark:text-red-400' },
  ham: { label: 'standalone.antispam.legitimate', color: 'text-green-600 dark:text-green-400' },
  greylist: { label: 'standalone.antispam.greylisted', color: 'text-yellow-600 dark:text-yellow-400' },
  reject: { label: 'standalone.antispam.rejected', color: 'text-red-700 dark:text-red-300' }
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
      <!-- Service status badges (#20) -->
      <div class="flex flex-wrap gap-3">
        <NeBadge
          :text="`Postfix: ${serviceStatus.postfix_running ? t('common.running') : t('common.stopped')}`"
          :kind="serviceStatus.postfix_running ? 'success' : 'error'"
        />
        <NeBadge
          :text="`Rspamd: ${serviceStatus.rspamd_running ? t('common.running') : t('common.stopped')}`"
          :kind="serviceStatus.rspamd_running ? 'success' : 'error'"
        />
      </div>
      <NeButton kind="secondary" :disabled="loading" @click="fetchStats">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="h-4 w-4" />
        </template>
        {{ t('common.refresh') }}
      </NeButton>
    </div>

    <NeSkeleton v-if="loading" :lines="4" size="lg" />

    <template v-else>
      <!-- Summary Cards -->
      <div class="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
        <NeCard v-for="(meta, key) in statLabels" :key="key" class="p-4">
          <div class="text-sm text-gray-500 dark:text-gray-400">{{ t(meta.label) }}</div>
          <div class="text-2xl font-bold" :class="meta.color">
            {{ stats[key] ?? 0 }}
          </div>
        </NeCard>
      </div>

      <!-- Detail Table -->
      <NeTable cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>{{ t('standalone.antispam.metric') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.antispam.count') }}</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(meta, key) in statLabels" :key="key">
            <NeTableCell>{{ t(meta.label) }}</NeTableCell>
            <NeTableCell>
              <span class="font-semibold" :class="meta.color">{{ stats[key] ?? 0 }}</span>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>

      <!-- Mail Delivery Test (#23) -->
      <div class="mt-6 rounded border border-gray-200 p-4 dark:border-gray-700">
        <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
          {{ t('standalone.antispam.mail_test') }}
        </h4>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
          <NeTextInput
            v-model="testRecipient"
            :label="t('standalone.antispam.recipient_email')"
            :placeholder="'admin@example.com'"
            class="w-full sm:w-[400px]"
          />
          <NeButton kind="secondary" size="sm" :loading="testSending" @click="sendTestEmail">
            {{ t('standalone.antispam.send_test') }}
          </NeButton>
        </div>
        <NeInlineNotification
          v-if="testResult"
          :kind="testResult.message === 'test_sent' ? 'success' : 'error'"
          :title="testResult.message === 'test_sent' ? t('standalone.antispam.test_sent') : t('standalone.antispam.test_failed')"
          :description="testResult.output || testResult.error_output || ''"
          class="mt-3"
        />
      </div>

      <div v-if="Object.keys(stats).length === 0" class="mt-4 text-sm text-gray-500 dark:text-gray-400">
        {{ t('standalone.antispam.no_stats') }}
      </div>
    </template>
  </div>
</template>
