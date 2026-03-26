<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import {
  NeHeading,
  NeTabs,
  NeButton,
  NeToggle,
  NeCombobox,
  NeTextInput,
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
import { useTabs } from '@/composables/useTabs'
import { ubusCall } from '@/lib/standalone/ubus'
import { onMounted, ref, computed } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const { tabs, selectedTab } = useTabs([
  { name: 'settings', label: t('standalone.gateway.settings') },
  { name: 'antivirus', label: t('standalone.gateway.antivirus') },
  { name: 'bypass', label: t('standalone.gateway.bypass_list') },
  { name: 'statistics', label: t('standalone.gateway.statistics') },
  { name: 'access_log', label: t('standalone.gateway.access_log') }
])

// Settings state
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const enabled = ref(false)
const sslInspection = ref('none')
const httpPort = ref('3128')
const httpsPort = ref('3129')
const cacheEnabled = ref(true)
const cacheSize = ref('256')
const transparent = ref(true)
const overlayScanning = ref(true)

// Status state
const status = ref<any>({})

// Bypass state
const bypassList = ref<string[]>([])
const newBypassAddress = ref('')
const loadingBypass = ref(false)
const addingBypass = ref(false)

// Stats state
const stats = ref<any>({})
const loadingStats = ref(false)

// CA cert state
const downloadingCert = ref(false)

// Antivirus state
const avStats = ref<any>({})
const avLog = ref<string[]>([])
const loadingAv = ref(false)
const savingAv = ref(false)
const avHttpScanning = ref(false)
const avSmtpScanning = ref(false)
const avMaxScanSize = ref('25')
const avBlockEncrypted = ref(false)
const avScanArchives = ref(true)

// Access log state
const accessLog = ref<any>({})
const loadingAccessLog = ref(false)

const sslModes = [
  { id: 'none', label: t('standalone.gateway.ssl_mode_none') },
  { id: 'certificate', label: t('standalone.gateway.ssl_mode_certificate') },
  { id: 'deep', label: t('standalone.gateway.ssl_mode_deep') }
]

const isRunning = computed(() => status.value?.running === true)

// #27: Cert expiry warning
const certExpiryDays = computed(() => {
  const notAfter = status.value?.ca_cert?.not_after
  if (!notAfter) return null
  try {
    const expiry = new Date(notAfter)
    const now = new Date()
    const diffMs = expiry.getTime() - now.getTime()
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  } catch {
    return null
  }
})

const certExpiryWarning = computed(() => {
  if (certExpiryDays.value === null) return null
  if (certExpiryDays.value <= 0) return 'expired'
  if (certExpiryDays.value <= 30) return 'warning'
  return null
})

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

async function fetchConfig() {
  error.value = ''
  try {
    loading.value = true
    const [configRes, statusRes] = await Promise.all([
      ubusCall('ns.gateway', 'get-config'),
      ubusCall('ns.gateway', 'get-status')
    ])
    const config = configRes.data
    enabled.value = config.enabled
    sslInspection.value = config.ssl_inspection
    httpPort.value = config.http_port
    httpsPort.value = config.https_port
    cacheEnabled.value = config.cache_enabled
    cacheSize.value = config.cache_size
    transparent.value = config.transparent
    overlayScanning.value = config.overlay_scanning ?? true
    status.value = statusRes.data
  } catch (err: any) {
    error.value = getAxiosErrorMessage(err)
  } finally {
    loading.value = false
  }
}

async function saveConfig() {
  error.value = ''
  try {
    saving.value = true
    await ubusCall('ns.gateway', 'set-config', {
      enabled: enabled.value,
      ssl_inspection: sslInspection.value,
      http_port: httpPort.value,
      https_port: httpsPort.value,
      cache_enabled: cacheEnabled.value,
      cache_size: cacheSize.value,
      transparent: transparent.value,
      overlay_scanning: overlayScanning.value
    })
    notificationsStore.createNotification({
      title: t('common.success'),
      description: t('standalone.gateway.config_saved'),
      kind: 'success'
    })
    setTimeout(async () => {
      try {
        const statusRes = await ubusCall('ns.gateway', 'get-status')
        status.value = statusRes.data
      } catch {}
    }, 2000)
  } catch (err: any) {
    error.value = getAxiosErrorMessage(err)
    notificationsStore.createNotification({
      title: t('common.error'),
      description: t('standalone.gateway.config_save_error'),
      kind: 'error'
    })
  } finally {
    saving.value = false
  }
}

async function downloadCaCert() {
  try {
    downloadingCert.value = true
    const res = await ubusCall('ns.gateway', 'get-ca-cert')
    if (res.data.exists && res.data.data) {
      const certContent = atob(res.data.data)
      const blob = new Blob([certContent], { type: 'application/x-pem-file' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'NexappOS-Gateway-CA.pem'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } else {
      notificationsStore.createNotification({
        title: t('common.info'),
        description: t('standalone.gateway.ca_cert_not_generated'),
        kind: 'info'
      })
    }
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: getAxiosErrorMessage(err),
      kind: 'error'
    })
  } finally {
    downloadingCert.value = false
  }
}

async function fetchBypass() {
  try {
    loadingBypass.value = true
    const res = await ubusCall('ns.gateway', 'list-bypass')
    bypassList.value = res.data.data || []
  } catch {
    bypassList.value = []
  } finally {
    loadingBypass.value = false
  }
}

async function addBypass() {
  if (!newBypassAddress.value.trim()) return
  try {
    addingBypass.value = true
    await ubusCall('ns.gateway', 'add-bypass', { address: newBypassAddress.value.trim() })
    newBypassAddress.value = ''
    await fetchBypass()
    notificationsStore.createNotification({
      title: t('common.success'),
      description: t('standalone.gateway.bypass_added'),
      kind: 'success'
    })
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: getAxiosErrorMessage(err),
      kind: 'error'
    })
  } finally {
    addingBypass.value = false
  }
}

async function removeBypass(address: string) {
  try {
    await ubusCall('ns.gateway', 'delete-bypass', { address })
    await fetchBypass()
    notificationsStore.createNotification({
      title: t('common.success'),
      description: t('standalone.gateway.bypass_removed', { address }),
      kind: 'success'
    })
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: t('standalone.gateway.bypass_remove_error'),
      kind: 'error'
    })
  }
}

async function fetchStats() {
  try {
    loadingStats.value = true
    const res = await ubusCall('ns.gateway', 'list-cache-stats')
    stats.value = res.data
  } catch {
    stats.value = {}
  } finally {
    loadingStats.value = false
  }
}

async function clearCache() {
  try {
    await ubusCall('ns.gateway', 'clear-cache')
    notificationsStore.createNotification({
      title: t('common.success'),
      description: t('standalone.gateway.cache_cleared'),
      kind: 'success'
    })
    await fetchStats()
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: t('standalone.gateway.cache_clear_error'),
      kind: 'error'
    })
  }
}

// Antivirus functions
async function fetchAvData() {
  try {
    loadingAv.value = true
    const [configRes, avConfigRes, statsRes, logRes] = await Promise.all([
      ubusCall('ns.antivirus', 'get-settings', {}),
      ubusCall('ns.gateway', 'get-av-config'),
      ubusCall('ns.gateway', 'get-av-stats'),
      ubusCall('ns.gateway', 'get-av-log')
    ])
    const cfg = configRes.data
    avHttpScanning.value = cfg.scan_http === '1'
    avSmtpScanning.value = cfg.scan_smtp === '1'
    avMaxScanSize.value = cfg.max_filesize || '25'

    // Gateway-specific AV settings (#25, #26)
    avBlockEncrypted.value = avConfigRes.data.block_encrypted
    avScanArchives.value = avConfigRes.data.scan_archives

    avStats.value = statsRes.data
    avLog.value = logRes.data?.data || []
  } catch {
    avStats.value = {}
    avLog.value = []
  } finally {
    loadingAv.value = false
  }
}

async function saveAvConfig() {
  try {
    savingAv.value = true
    // Save ClamAV settings via ns.antivirus
    await ubusCall('ns.antivirus', 'set-settings', {
      data: {
        scan_http: avHttpScanning.value ? '1' : '0',
        scan_smtp: avSmtpScanning.value ? '1' : '0',
        max_filesize: avMaxScanSize.value,
      }
    })
    // Save gateway-specific AV settings (#25, #26)
    await ubusCall('ns.gateway', 'set-av-config', {
      block_encrypted: avBlockEncrypted.value,
      scan_archives: avScanArchives.value
    })
    notificationsStore.createNotification({
      title: t('common.success'),
      description: t('standalone.gateway.av_config_saved'),
      kind: 'success'
    })
    setTimeout(() => fetchAvData(), 3000)
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('common.error'),
      description: getAxiosErrorMessage(err),
      kind: 'error'
    })
  } finally {
    savingAv.value = false
  }
}

// Access log (#28)
async function fetchAccessLog() {
  try {
    loadingAccessLog.value = true
    const res = await ubusCall('ns.gateway', 'get-access-log')
    accessLog.value = res.data
  } catch {
    accessLog.value = {}
  } finally {
    loadingAccessLog.value = false
  }
}

onMounted(() => {
  fetchConfig()
})
</script>

<template>
  <div class="space-y-8">
    <div class="flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <NeHeading tag="h3">{{ t('standalone.gateway.title') }}</NeHeading>
      <div class="flex items-center gap-3">
        <NeBadge
          v-if="!loading && enabled && isRunning"
          :icon="['fas', 'check']"
          :text="t('standalone.gateway.running')"
          kind="success"
        />
        <NeBadge
          v-else-if="!loading && enabled && !isRunning"
          :icon="['fas', 'exclamation-triangle']"
          :text="t('standalone.gateway.enabled_not_running')"
          kind="warning"
        />
        <NeBadge
          v-else-if="!loading"
          :icon="['fas', 'xmark']"
          :text="t('standalone.gateway.disabled')"
          kind="secondary"
        />
      </div>
    </div>

    <NeTabs
      :selected="selectedTab"
      :sr-select-tab-label="t('ne_tabs.select_a_tab')"
      :sr-tabs-label="t('ne_tabs.tabs')"
      :tabs="tabs"
      @select-tab="
        (tab: string) => {
          selectedTab = tab
          if (tab === 'bypass') fetchBypass()
          if (tab === 'statistics') fetchStats()
          if (tab === 'antivirus') fetchAvData()
          if (tab === 'access_log') fetchAccessLog()
        }
      "
    />

    <!-- Settings Tab -->
    <template v-if="selectedTab === 'settings'">
      <NeSkeleton v-if="loading" :lines="8" size="lg" />
      <div v-else class="flex flex-col gap-y-6">
        <NeInlineNotification v-if="error" kind="error" :title="t('common.error')" :description="error" />

        <!-- #27: Cert expiry warnings -->
        <NeInlineNotification
          v-if="certExpiryWarning === 'expired'"
          kind="error"
          :title="t('standalone.gateway.ca_certificate')"
          :description="t('standalone.gateway.cert_expired')"
        />
        <NeInlineNotification
          v-else-if="certExpiryWarning === 'warning'"
          kind="warning"
          :title="t('standalone.gateway.ca_certificate')"
          :description="t('standalone.gateway.cert_expiry_warning', { days: certExpiryDays })"
        />

        <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
          {{ t('standalone.gateway.description') }}
        </p>

        <NeToggle
          v-model="enabled"
          :label="enabled ? t('common.enabled') : t('common.disabled')"
          :topLabel="t('standalone.gateway.gateway_service')"
        />

        <template v-if="enabled">
          <div class="flex flex-col gap-y-4 w-[400px]">
            <NeCombobox
              v-model="sslInspection"
              :options="sslModes"
              :label="t('standalone.gateway.ssl_inspection_mode')"
              class="grow"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selected-label="t('ne_combobox.selected')"
              :user-input-label="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
            />

            <NeInlineNotification
              v-if="sslInspection === 'deep'"
              kind="warning"
              :title="t('standalone.gateway.ssl_inspection_mode')"
              :description="t('standalone.gateway.deep_inspection_warning')"
              class="mt-2"
            />

            <NeTextInput v-model="httpPort" :label="t('standalone.gateway.http_port')" placeholder="3128" />
            <NeTextInput v-model="httpsPort" :label="t('standalone.gateway.https_port')" placeholder="3129" />
            <NeToggle v-model="cacheEnabled" :label="cacheEnabled ? t('common.enabled') : t('common.disabled')" :topLabel="t('standalone.gateway.proxy_cache')" />
            <NeTextInput v-if="cacheEnabled" v-model="cacheSize" :label="t('standalone.gateway.cache_size_mb')" placeholder="256" />
            <NeToggle v-model="transparent" :label="transparent ? t('standalone.gateway.transparent') : t('standalone.gateway.explicit')" :topLabel="t('standalone.gateway.proxy_mode')" />
            <NeToggle v-model="overlayScanning" :label="overlayScanning ? t('common.enabled') : t('common.disabled')" :topLabel="t('standalone.gateway.scan_overlay')" />
          </div>

          <!-- CA Certificate section -->
          <div
            v-if="sslInspection !== 'none'"
            class="rounded-lg border border-gray-200 dark:border-gray-700 p-4 mt-2"
          >
            <h4 class="text-sm font-semibold mb-2">{{ t('standalone.gateway.ca_certificate') }}</h4>
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-3">
              {{ t('standalone.gateway.ca_cert_description') }}
            </p>
            <div v-if="status.ca_cert?.exists" class="text-xs text-gray-500 dark:text-gray-400 mb-2 space-y-1">
              <p>{{ t('standalone.gateway.ca_cert_subject') }}: {{ status.ca_cert?.subject }}</p>
              <p>{{ t('standalone.gateway.ca_cert_valid_until') }}: {{ status.ca_cert?.not_after }}</p>
              <p>{{ t('standalone.gateway.ca_cert_fingerprint') }}: {{ status.ca_cert?.fingerprint }}</p>
            </div>
            <NeButton kind="secondary" :disabled="downloadingCert" @click="downloadCaCert">
              <FontAwesomeIcon :icon="['fas', 'download']" class="mr-2" />
              {{ t('standalone.gateway.download_ca_cert') }}
            </NeButton>
          </div>
        </template>

        <div class="flex justify-end mt-4">
          <NeButton kind="primary" size="lg" :disabled="saving" @click="saveConfig">
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="mr-2" />
            {{ t('common.save') }}
          </NeButton>
        </div>
      </div>
    </template>

    <!-- Antivirus Tab -->
    <template v-else-if="selectedTab === 'antivirus'">
      <NeSkeleton v-if="loadingAv" :lines="8" size="lg" />
      <div v-else class="flex flex-col gap-y-6">
        <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
          {{ t('standalone.gateway.av_description') }}
        </p>

        <!-- Service status -->
        <div class="grid grid-cols-2 gap-4 md:grid-cols-3">
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.icap_scanner') }}</p>
            <NeBadge
              :icon="['fas', avStats.icap_running ? 'check' : 'xmark']"
              :text="avStats.icap_running ? t('common.running') : t('common.stopped')"
              :kind="avStats.icap_running ? 'success' : 'secondary'"
              class="mt-1"
            />
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.clamav_daemon') }}</p>
            <NeBadge
              :icon="['fas', avStats.clamd_running ? 'check' : 'xmark']"
              :text="avStats.clamd_running ? t('common.running') : t('common.stopped')"
              :kind="avStats.clamd_running ? 'success' : 'secondary'"
              class="mt-1"
            />
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.virus_db_signatures') }}</p>
            <p class="text-2xl font-bold mt-1">{{ avStats.virus_db_signatures?.toLocaleString() || '0' }}</p>
            <p v-if="avStats.virus_db_date" class="text-xs text-gray-400 mt-1">
              {{ t('standalone.gateway.updated') }}: {{ avStats.virus_db_date }}
            </p>
          </div>
        </div>

        <!-- Scan stats -->
        <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.total_scanned') }}</p>
            <p class="text-2xl font-bold">{{ avStats.scanned || 0 }}</p>
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.clean') }}</p>
            <p class="text-2xl font-bold text-green-600">{{ avStats.clean || 0 }}</p>
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.infected') }}</p>
            <p class="text-2xl font-bold text-red-600">{{ avStats.infected || 0 }}</p>
          </div>
          <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.errors') }}</p>
            <p class="text-2xl font-bold">{{ avStats.errors || 0 }}</p>
          </div>
        </div>

        <!-- Config -->
        <div class="flex flex-col gap-y-4 w-[400px]">
          <NeToggle
            v-model="avHttpScanning"
            :label="avHttpScanning ? t('common.enabled') : t('common.disabled')"
            :topLabel="t('standalone.gateway.http_scanning')"
          />
          <NeToggle
            v-model="avSmtpScanning"
            :label="avSmtpScanning ? t('common.enabled') : t('common.disabled')"
            :topLabel="t('standalone.gateway.smtp_scanning')"
          />
          <NeTextInput
            v-model="avMaxScanSize"
            :label="t('standalone.gateway.max_scan_size')"
            placeholder="25"
          />
          <!-- #25: Block encrypted archives -->
          <div>
            <NeToggle
              v-model="avBlockEncrypted"
              :label="avBlockEncrypted ? t('common.enabled') : t('common.disabled')"
              :topLabel="t('standalone.gateway.block_encrypted')"
            />
            <p class="text-xs text-gray-400 mt-1">{{ t('standalone.gateway.block_encrypted_description') }}</p>
          </div>
          <!-- #26: Scan archives -->
          <div>
            <NeToggle
              v-model="avScanArchives"
              :label="avScanArchives ? t('common.enabled') : t('common.disabled')"
              :topLabel="t('standalone.gateway.scan_archives')"
            />
            <p class="text-xs text-gray-400 mt-1">{{ t('standalone.gateway.scan_archives_description') }}</p>
          </div>
        </div>

        <div class="flex justify-end">
          <NeButton kind="primary" size="lg" :disabled="savingAv" @click="saveAvConfig">
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="mr-2" />
            {{ t('common.save') }}
          </NeButton>
        </div>

        <!-- Detection log -->
        <div v-if="avLog.length > 0" class="mt-4">
          <h4 class="text-sm font-semibold mb-3">{{ t('standalone.gateway.recent_detections') }}</h4>
          <NeTable cardBreakpoint="md">
            <NeTableHead>
              <NeTableHeadCell>{{ t('standalone.gateway.time') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('standalone.gateway.details') }}</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow v-for="(entry, index) in avLog.slice().reverse().slice(0, 20)" :key="index">
                <NeTableCell>{{ entry.substring(0, 19) }}</NeTableCell>
                <NeTableCell>{{ entry.substring(20) }}</NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>
        </div>

        <div class="flex gap-3 mt-2">
          <NeButton kind="secondary" @click="fetchAvData">
            <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="mr-2" />
            {{ t('common.refresh') }}
          </NeButton>
        </div>
      </div>
    </template>

    <!-- Bypass List Tab -->
    <template v-else-if="selectedTab === 'bypass'">
      <div class="flex flex-col gap-y-6">
        <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
          {{ t('standalone.gateway.bypass_description') }}
        </p>

        <div class="flex flex-row gap-3 items-end">
          <NeTextInput
            v-model="newBypassAddress"
            :label="t('standalone.gateway.domain_or_ip')"
            :placeholder="t('standalone.gateway.bypass_placeholder')"
            class="w-[300px]"
            @keyup.enter="addBypass"
          />
          <NeButton kind="primary" :disabled="addingBypass || !newBypassAddress.trim()" @click="addBypass">
            {{ t('common.add') }}
          </NeButton>
        </div>

        <NeSkeleton v-if="loadingBypass" :lines="4" size="lg" />
        <template v-else>
          <NeTable v-if="bypassList.length > 0" cardBreakpoint="md">
            <NeTableHead>
              <NeTableHeadCell>#</NeTableHeadCell>
              <NeTableHeadCell>{{ t('standalone.gateway.domain_or_ip') }}</NeTableHeadCell>
              <NeTableHeadCell>{{ t('common.actions') }}</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow v-for="(addr, index) in bypassList" :key="index">
                <NeTableCell>{{ index + 1 }}</NeTableCell>
                <NeTableCell>{{ addr }}</NeTableCell>
                <NeTableCell>
                  <NeButton kind="tertiary" size="sm" @click="removeBypass(addr)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="mr-1" />
                    {{ t('common.delete') }}
                  </NeButton>
                </NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>
          <p v-else class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('standalone.gateway.no_bypass_entries') }}
          </p>
        </template>
      </div>
    </template>

    <!-- Statistics Tab -->
    <template v-else-if="selectedTab === 'statistics'">
      <div class="flex flex-col gap-y-6">
        <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
          {{ t('standalone.gateway.stats_description') }}
        </p>

        <NeSkeleton v-if="loadingStats" :lines="4" size="lg" />
        <template v-else>
          <div class="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.total_requests') }}</p>
              <p class="text-2xl font-bold">{{ stats.total_requests || 0 }}</p>
            </div>
            <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.cache_hit_ratio') }}</p>
              <p class="text-2xl font-bold">{{ stats.cache_hit_ratio || '0%' }}</p>
            </div>
            <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.cache_hits_misses') }}</p>
              <p class="text-2xl font-bold">{{ stats.cache_hits || 0 }} / {{ stats.cache_misses || 0 }}</p>
            </div>
            <div class="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('standalone.gateway.cache_size_used') }}</p>
              <p class="text-2xl font-bold">{{ stats.cache_size_used || '0 KB' }}</p>
            </div>
          </div>

          <div class="flex gap-3">
            <NeButton kind="secondary" @click="fetchStats">
              <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="mr-2" />
              {{ t('common.refresh') }}
            </NeButton>
            <NeButton kind="tertiary" @click="clearCache">
              <FontAwesomeIcon :icon="['fas', 'trash']" class="mr-2" />
              {{ t('standalone.gateway.clear_cache') }}
            </NeButton>
          </div>
        </template>
      </div>
    </template>

    <!-- Access Log Tab (#28) -->
    <template v-else-if="selectedTab === 'access_log'">
      <div class="flex flex-col gap-y-6">
        <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
          {{ t('standalone.gateway.access_log_description') }}
        </p>

        <NeSkeleton v-if="loadingAccessLog" :lines="6" size="lg" />
        <template v-else>
          <template v-if="accessLog.top_urls?.length > 0 || accessLog.top_clients?.length > 0">
            <!-- Top URLs -->
            <div v-if="accessLog.top_urls?.length > 0">
              <h4 class="text-sm font-semibold mb-3">{{ t('standalone.gateway.top_urls') }}</h4>
              <NeTable cardBreakpoint="md">
                <NeTableHead>
                  <NeTableHeadCell>{{ t('standalone.gateway.url') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.requests') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.bytes') }}</NeTableHeadCell>
                </NeTableHead>
                <NeTableBody>
                  <NeTableRow v-for="(entry, index) in accessLog.top_urls.slice(0, 15)" :key="index">
                    <NeTableCell>
                      <span class="text-xs break-all">{{ entry.url }}</span>
                    </NeTableCell>
                    <NeTableCell>{{ entry.count }}</NeTableCell>
                    <NeTableCell>{{ formatBytes(entry.bytes) }}</NeTableCell>
                  </NeTableRow>
                </NeTableBody>
              </NeTable>
            </div>

            <!-- Top Clients -->
            <div v-if="accessLog.top_clients?.length > 0" class="mt-4">
              <h4 class="text-sm font-semibold mb-3">{{ t('standalone.gateway.top_clients') }}</h4>
              <NeTable cardBreakpoint="md">
                <NeTableHead>
                  <NeTableHeadCell>{{ t('standalone.gateway.client_ip') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.requests') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.bytes') }}</NeTableHeadCell>
                </NeTableHead>
                <NeTableBody>
                  <NeTableRow v-for="(entry, index) in accessLog.top_clients.slice(0, 15)" :key="index">
                    <NeTableCell>{{ entry.client }}</NeTableCell>
                    <NeTableCell>{{ entry.count }}</NeTableCell>
                    <NeTableCell>{{ formatBytes(entry.bytes) }}</NeTableCell>
                  </NeTableRow>
                </NeTableBody>
              </NeTable>
            </div>

            <!-- Recent log entries -->
            <div v-if="accessLog.recent?.length > 0" class="mt-4">
              <h4 class="text-sm font-semibold mb-3">{{ t('standalone.gateway.recent_log') }}</h4>
              <NeTable cardBreakpoint="md">
                <NeTableHead>
                  <NeTableHeadCell>{{ t('standalone.gateway.client_ip') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.method') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.url') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.result') }}</NeTableHeadCell>
                  <NeTableHeadCell>{{ t('standalone.gateway.size') }}</NeTableHeadCell>
                </NeTableHead>
                <NeTableBody>
                  <NeTableRow v-for="(entry, index) in accessLog.recent.slice().reverse().slice(0, 20)" :key="index">
                    <NeTableCell>{{ entry.client }}</NeTableCell>
                    <NeTableCell>{{ entry.method }}</NeTableCell>
                    <NeTableCell>
                      <span class="text-xs break-all">{{ entry.url }}</span>
                    </NeTableCell>
                    <NeTableCell>
                      <NeBadge
                        :text="entry.result"
                        :kind="entry.result?.includes('HIT') ? 'success' : entry.result?.includes('DENIED') ? 'error' : 'secondary'"
                        size="sm"
                      />
                    </NeTableCell>
                    <NeTableCell>{{ formatBytes(entry.size) }}</NeTableCell>
                  </NeTableRow>
                </NeTableBody>
              </NeTable>
            </div>
          </template>

          <p v-else class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('standalone.gateway.no_access_log') }}
          </p>

          <div class="flex gap-3">
            <NeButton kind="secondary" @click="fetchAccessLog">
              <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="mr-2" />
              {{ t('common.refresh') }}
            </NeButton>
          </div>
        </template>
      </div>
    </template>
  </div>
</template>
