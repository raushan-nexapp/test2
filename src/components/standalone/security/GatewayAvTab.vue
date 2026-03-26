<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import {
  NeToggle,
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
import { onMounted, ref, computed } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const loading = ref(true)
const saving = ref(false)
const error = ref('')

// AV config
const httpScanning = ref(false)
const smtpScanning = ref(false)
const maxScanSize = ref('25')
const blockEncrypted = ref(false)
const scanArchives = ref(true)

// AV stats
const avStats = ref<any>({})
const loadingStats = ref(false)

// AV log
const avLog = ref<string[]>([])
const loadingLog = ref(false)

const clamdStatus = computed(() => {
  if (avStats.value.clamd_running) return { text: 'Running', kind: 'success' as const }
  return { text: 'Stopped', kind: 'error' as const }
})

const icapStatus = computed(() => {
  if (avStats.value.icap_running) return { text: 'Running', kind: 'success' as const }
  return { text: 'Stopped', kind: 'secondary' as const }
})

const milterStatus = computed(() => {
  if (avStats.value.milter_running) return { text: 'Running', kind: 'success' as const }
  return { text: 'Stopped', kind: 'secondary' as const }
})

async function fetchAvConfig() {
  error.value = ''
  try {
    loading.value = true
    const [configRes, statsRes] = await Promise.all([
      ubusCall('ns.antivirus', 'get-settings', {}),
      ubusCall('ns.gateway', 'get-av-stats')
    ])
    const config = configRes.data
    httpScanning.value = config.scan_http === '1'
    smtpScanning.value = config.scan_smtp === '1'
    maxScanSize.value = config.max_filesize || '25'
    avStats.value = statsRes.data
  } catch (err: any) {
    error.value = getAxiosErrorMessage(err)
  } finally {
    loading.value = false
  }
}

async function saveAvConfig() {
  error.value = ''
  try {
    saving.value = true
    const res = await ubusCall('ns.antivirus', 'set-settings', {
      data: {
        scan_http: httpScanning.value ? '1' : '0',
        scan_smtp: smtpScanning.value ? '1' : '0',
        max_filesize: maxScanSize.value,
      }
    })
    if (res.data?.error) {
      notificationsStore.createNotification({
        title: 'Error',
        description: res.data.message || res.data.error,
        kind: 'error'
      })
    } else {
      notificationsStore.createNotification({
        title: 'Success',
        description: 'Gateway antivirus settings saved.',
        kind: 'success'
      })
    }
    setTimeout(async () => {
      try {
        const statsRes = await ubusCall('ns.gateway', 'get-av-stats')
        avStats.value = statsRes.data
      } catch {}
    }, 3000)
  } catch (err: any) {
    error.value = getAxiosErrorMessage(err)
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to save antivirus settings.',
      kind: 'error'
    })
  } finally {
    saving.value = false
  }
}

async function fetchAvLog() {
  try {
    loadingLog.value = true
    const res = await ubusCall('ns.gateway', 'get-av-log')
    avLog.value = res.data.data || []
  } catch {
    avLog.value = []
  } finally {
    loadingLog.value = false
  }
}

async function refreshStats() {
  try {
    loadingStats.value = true
    const res = await ubusCall('ns.gateway', 'get-av-stats')
    avStats.value = res.data
  } catch {
  } finally {
    loadingStats.value = false
  }
}

onMounted(() => {
  fetchAvConfig()
})
</script>

<template>
  <div class="flex flex-col gap-y-6">
    <NeSkeleton v-if="loading" :lines="8" size="lg" />
    <template v-else>
      <NeInlineNotification v-if="error" kind="error" title="Error" :description="error" />

      <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
        Configure gateway-level antivirus scanning. HTTP scanning inspects web downloads through
        the SSL Inspection Gateway proxy. SMTP scanning checks email attachments via ClamAV milter.
      </p>

      <!-- Service Status -->
      <div class="flex flex-wrap gap-3 items-center">
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">Services:</span>
        <div class="flex items-center gap-1.5">
          <span class="text-xs text-gray-500">ClamAV:</span>
          <NeBadge :text="clamdStatus.text" :kind="clamdStatus.kind" size="sm" />
        </div>
        <div class="flex items-center gap-1.5">
          <span class="text-xs text-gray-500">ICAP Scanner:</span>
          <NeBadge :text="icapStatus.text" :kind="icapStatus.kind" size="sm" />
        </div>
        <div class="flex items-center gap-1.5">
          <span class="text-xs text-gray-500">SMTP Milter:</span>
          <NeBadge :text="milterStatus.text" :kind="milterStatus.kind" size="sm" />
        </div>
      </div>

      <!-- Config -->
      <div class="flex flex-col gap-y-4 w-[400px]">
        <NeToggle
          v-model="httpScanning"
          :label="httpScanning ? 'Enabled' : 'Disabled'"
          :topLabel="'HTTP/HTTPS Scanning'"
        />
        <NeInlineNotification
          v-if="httpScanning"
          kind="info"
          title="Requirement"
          description="HTTP scanning requires the SSL Inspection Gateway to be enabled. Web downloads will be scanned by ClamAV in real-time via ICAP."
        />

        <NeToggle
          v-model="smtpScanning"
          :label="smtpScanning ? 'Enabled' : 'Disabled'"
          :topLabel="'SMTP Email Scanning'"
        />
        <NeInlineNotification
          v-if="smtpScanning"
          kind="info"
          title="Requirement"
          description="SMTP scanning requires Postfix to be running. Email attachments will be scanned by ClamAV milter."
        />

        <NeTextInput
          v-model="maxScanSize"
          label="Max File Size (MB)"
          placeholder="25"
        />

        <!-- Note: scan_archives and block_encrypted are managed via AV settings page -->
      </div>

      <div class="flex justify-end">
        <NeButton kind="primary" size="lg" :disabled="saving" @click="saveAvConfig">
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="mr-2" />
          {{ t('common.save') }}
        </NeButton>
      </div>

      <!-- Scan Statistics -->
      <div class="border-t border-gray-200 dark:border-gray-700 pt-6">
        <h4 class="text-sm font-semibold mb-4">Scan Statistics</h4>
        <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">Files Scanned</p>
            <p class="text-2xl font-bold">{{ avStats.scanned || 0 }}</p>
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">Clean</p>
            <p class="text-2xl font-bold text-green-600">{{ avStats.clean || 0 }}</p>
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">Infected</p>
            <p class="text-2xl font-bold text-red-600">{{ avStats.infected || 0 }}</p>
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">Virus DB Signatures</p>
            <p class="text-2xl font-bold">{{ avStats.virus_db_signatures?.toLocaleString() || 0 }}</p>
          </div>
        </div>

        <div v-if="avStats.virus_db_date" class="mt-2 text-xs text-gray-500 dark:text-gray-400">
          Virus DB updated: {{ avStats.virus_db_date }}
        </div>

        <div class="flex gap-3 mt-4">
          <NeButton kind="secondary" :disabled="loadingStats" @click="refreshStats">
            <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="mr-2" />
            Refresh
          </NeButton>
          <NeButton kind="tertiary" @click="fetchAvLog">
            <FontAwesomeIcon :icon="['fas', 'list']" class="mr-2" />
            View Detection Log
          </NeButton>
        </div>
      </div>

      <!-- Detection Log -->
      <template v-if="avLog.length > 0 || loadingLog">
        <div class="border-t border-gray-200 dark:border-gray-700 pt-6">
          <h4 class="text-sm font-semibold mb-4">Recent Detections</h4>
          <NeSkeleton v-if="loadingLog" :lines="4" size="lg" />
          <div v-else-if="avLog.length > 0" class="max-h-64 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
            <div
              v-for="(entry, index) in avLog"
              :key="index"
              class="px-3 py-2 text-xs font-mono text-gray-700 dark:text-gray-300 border-b border-gray-100 dark:border-gray-800 last:border-b-0"
            >
              {{ entry }}
            </div>
          </div>
          <p v-else class="text-sm text-gray-500 dark:text-gray-400">
            No virus detections recorded.
          </p>
        </div>
      </template>
    </template>
  </div>
</template>
