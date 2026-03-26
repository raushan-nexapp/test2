<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import FormLayout from '@/components/standalone/FormLayout.vue'
import { useNotificationsStore } from '@/stores/notifications'
import {
  NeToggle,
  NeTextInput,
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeProgressBar
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { Saved, Success } from '@/lib/tost.ts'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

// State
const loading = ref(true)
const saving = ref(false)
const errorMsg = ref('')

// Storage info
const storageInfo = ref({
  event_count: 0,
  max_events: 1000000,
  db_size_bytes: 0,
  max_db_size_mb: 1024,
  storage_used_pct: 0,
  storage_total_bytes: 0,
  storage_free_bytes: 0,
})

// Settings
const maxEvents = ref('1000000')
const maxDbSizeMb = ref('1024')

// Validation errors
const maxEventsError = ref('')
const severityThreshold = ref('debug')
const disabledCategories = ref<string[]>([])

// Forwarding
const fwdEnabled = ref(false)
const fwdServer = ref('')
const fwdPort = ref('514')
const fwdProtocol = ref('tcp')
const fwdSeverity = ref('warning')
const fwdTls = ref(false)
const caCertPath = ref('/etc/nexeventd/ca.crt')

// Computed
const eventCapacityPct = computed(() =>
  Math.min(100, Math.round((storageInfo.value.event_count / storageInfo.value.max_events) * 100))
)

const isOverLimit = computed(() => storageInfo.value.event_count > storageInfo.value.max_events)

const progressBarColor = computed(() => {
  if (eventCapacityPct.value >= 90) return 'rose'
  if (eventCapacityPct.value >= 70) return 'amber'
  return 'primary'
})

const storageProgressColor = computed(() => {
  if (storageInfo.value.storage_used_pct >= 90) return 'rose'
  if (storageInfo.value.storage_used_pct >= 70) return 'amber'
  return 'primary'
})

// Constants
const SEVERITY_OPTIONS = [
  { id: 'emergency', label: t('standalone.event_logs.settings.severity_emergency') },
  { id: 'alert', label: t('standalone.event_logs.settings.severity_alert') },
  { id: 'critical', label: t('standalone.event_logs.settings.severity_critical') },
  { id: 'error', label: t('standalone.event_logs.settings.severity_error') },
  { id: 'warning', label: t('standalone.event_logs.settings.severity_warning') },
  { id: 'notification', label: t('standalone.event_logs.settings.severity_notification') },
  { id: 'information', label: t('standalone.event_logs.settings.severity_information') },
  { id: 'debug', label: t('standalone.event_logs.settings.severity_debug') }
]

const CATEGORY_GROUPS = [
  {
    label: 'standalone.event_logs.sidebar.traffic',
    categories: [
      { id: 'traffic.forward', label: t('standalone.event_logs.categories.traffic_forward') },
      { id: 'traffic.local', label: t('standalone.event_logs.categories.traffic_local') }
    ]
  },
  {
    label: 'standalone.event_logs.sidebar.events',
    categories: [
      { id: 'events.system', label: t('standalone.event_logs.categories.events_system') },
      { id: 'events.admin', label: t('standalone.event_logs.categories.events_admin') }
    ]
  },
  {
    label: 'standalone.event_logs.sidebar.security',
    categories: [
      { id: 'security.ips', label: t('standalone.event_logs.categories.security_ips') },
      { id: 'security.malware', label: t('standalone.event_logs.categories.security_malware') },
      { id: 'security.webfilter', label: t('standalone.event_logs.categories.security_webfilter') },
      { id: 'security.appcontrol', label: t('standalone.event_logs.categories.security_appcontrol') }
    ]
  },
  {
    label: 'standalone.event_logs.settings.other_group',
    categories: [
      { id: 'dns.query', label: t('standalone.event_logs.categories.dns_query') }
    ]
  }
]

// Severity color dot for compact selector
function getSeverityDot(severity: string): string {
  switch (severity) {
    case 'emergency':
    case 'alert':
    case 'critical':
      return 'bg-red-500'
    case 'error':
      return 'bg-rose-500'
    case 'warning':
      return 'bg-amber-400'
    case 'notification':
      return 'bg-blue-500'
    case 'information':
      return 'bg-sky-400'
    case 'debug':
    default:
      return 'bg-gray-400 dark:bg-gray-500'
  }
}

// Functions
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const k = 1024
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + units[i]
}

async function fetchStorageInfo() {
  try {
    const result = await ubusCall('ns.events', 'get-storage-info', {})
    if (result.data) {
      storageInfo.value = {
        event_count: result.data.event_count || 0,
        max_events: result.data.max_events || 1000000,
        db_size_bytes: result.data.db_size_bytes || 0,
        max_db_size_mb: result.data.max_db_size_mb || 1024,
        storage_used_pct: result.data.storage_used_pct || 0,
        storage_total_bytes: result.data.storage_total_bytes || 0,
        storage_free_bytes: result.data.storage_free_bytes || 0
      }
    }
  } catch (err) {
    console.error('Failed to fetch storage info:', err)
  }
}

async function fetchSettings() {
  try {
    const result = await ubusCall('ns.events', 'get-settings', {})
    const settings = result.data?.settings || {}

    maxEvents.value = settings.max_events || '1000000'
    maxDbSizeMb.value = settings.max_db_size_mb || '1024'
    severityThreshold.value = settings.severity_threshold || 'debug'

    if (settings.disabled_categories) {
      disabledCategories.value = settings.disabled_categories
        .split(',')
        .filter((c: string) => c.trim() !== '')
    } else {
      disabledCategories.value = []
    }

    fwdEnabled.value = settings.fwd_enabled === '1'
    fwdServer.value = settings.fwd_server || ''
    fwdPort.value = settings.fwd_port || '514'
    fwdProtocol.value = settings.fwd_protocol || 'tcp'
    fwdSeverity.value = settings.fwd_severity || 'warning'
    fwdTls.value = settings.fwd_tls === '1'
    caCertPath.value = settings.ca_cert_path || '/etc/nexeventd/ca.crt'

    await fetchStorageInfo()
  } catch (err: any) {
    errorMsg.value = err?.message || String(err)
    console.error('Failed to fetch settings:', err)
  }
}

function validateForm(): boolean {
  let valid = true
  maxEventsError.value = ''

  const events = parseInt(maxEvents.value, 10)
  if (isNaN(events) || events < 1000 || events > 1000000) {
    maxEventsError.value = t('standalone.event_logs.settings.max_events_error')
    valid = false
  }

  return valid
}

async function saveSettings() {
  saving.value = true
  errorMsg.value = ''

  if (!validateForm()) {
    saving.value = false
    return
  }

  try {
    const fwdFlag = fwdEnabled.value ? '1' : '0'
    const payload = {
      max_events: parseInt(maxEvents.value, 10) || 1000000,
      max_db_size_mb: parseInt(maxDbSizeMb.value, 10) || 1024,
      severity_threshold: severityThreshold.value,
      disabled_categories: disabledCategories.value.join(','),
      fwd_enabled: fwdFlag,
      json_fwd_enabled: fwdFlag,
      fwd_server: fwdServer.value,
      json_fwd_server: fwdServer.value,
      fwd_port: parseInt(fwdPort.value, 10) || 514,
      json_fwd_port: parseInt(fwdPort.value, 10) || 514,
      fwd_protocol: fwdProtocol.value,
      fwd_severity: fwdSeverity.value,
      fwd_tls: fwdTls.value ? '1' : '0',
      json_fwd_tls: fwdTls.value ? '1' : '0',
      ca_cert_path: caCertPath.value
    }

    await ubusCall('ns.events', 'set-settings', payload)

    notificationsStore.createNotification({
      title: Success,
      description: Saved,
      kind: 'success'
    })

    await fetchStorageInfo()
  } catch (err: any) {
    errorMsg.value = err?.message || String(err)
    console.error('Failed to save settings:', err)
  } finally {
    saving.value = false
  }
}

function isCategoryDisabled(category: string): boolean {
  return disabledCategories.value.includes(category)
}

function toggleCategory(category: string) {
  if (isCategoryDisabled(category)) {
    disabledCategories.value = disabledCategories.value.filter((c) => c !== category)
  } else {
    disabledCategories.value = [...disabledCategories.value, category]
  }
}

onMounted(async () => {
  try {
    await fetchSettings()
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="space-y-6">
    <!-- Error notification -->
    <NeInlineNotification
      v-if="errorMsg"
      kind="error"
      :title="t('error.generic_error')"
      :description="errorMsg"
    />

    <!-- Over-limit warning -->
    <NeInlineNotification
      v-if="!loading && isOverLimit"
      kind="warning"
      :title="t('standalone.event_logs.settings.events_over_limit_title')"
      :description="t('standalone.event_logs.settings.events_over_limit_description')"
    />

    <!-- Section 1: Database Status -->
    <FormLayout
      :title="t('standalone.event_logs.settings.database_status')"
      :description="t('standalone.event_logs.settings.database_status_description')"
    >
      <NeSkeleton v-if="loading" :lines="4" />
      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <!-- Events stat -->
        <div class="rounded-lg border border-gray-200 p-4 dark:border-gray-700">
          <p
            class="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
          >
            {{ t('standalone.event_logs.settings.event_count') }}
          </p>
          <p
            :class="[
              'mt-1 text-xl font-bold',
              isOverLimit
                ? 'text-red-600 dark:text-red-400'
                : 'text-gray-900 dark:text-gray-100'
            ]"
          >
            {{ storageInfo.event_count.toLocaleString() }}
          </p>
          <p class="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.settings.of_max', { max: storageInfo.max_events.toLocaleString() }) }}
          </p>
          <NeProgressBar
            :progress="eventCapacityPct"
            size="sm"
            :color="progressBarColor"
            class="mt-2"
          />
        </div>

        <!-- DB Size stat -->
        <div class="rounded-lg border border-gray-200 p-4 dark:border-gray-700">
          <p
            class="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
          >
            {{ t('standalone.event_logs.settings.db_size') }}
          </p>
          <p class="mt-1 text-xl font-bold text-gray-900 dark:text-gray-100">
            {{ formatBytes(storageInfo.db_size_bytes) }}
          </p>
          <p class="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.settings.of_max', { max: storageInfo.max_db_size_mb + ' MB' }) }}
          </p>
          <NeProgressBar
            :progress="Math.min(100, Math.round((storageInfo.db_size_bytes / (storageInfo.max_db_size_mb * 1024 * 1024)) * 100))"
            size="sm"
            :color="storageInfo.db_size_bytes / (storageInfo.max_db_size_mb * 1024 * 1024) >= 0.9 ? 'rose' : storageInfo.db_size_bytes / (storageInfo.max_db_size_mb * 1024 * 1024) >= 0.7 ? 'amber' : 'primary'"
            class="mt-2"
          />
        </div>

        <!-- Storage Usage stat -->
        <div class="rounded-lg border border-gray-200 p-4 dark:border-gray-700">
          <p
            class="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
          >
            {{ t('standalone.event_logs.settings.storage_usage') }}
          </p>
          <p class="mt-1 text-xl font-bold text-gray-900 dark:text-gray-100">
            {{ storageInfo.storage_used_pct }}%
          </p>
          <NeProgressBar
            :progress="storageInfo.storage_used_pct"
            size="sm"
            :color="storageProgressColor"
            class="mt-2"
          />
        </div>
      </div>
    </FormLayout>

    <hr class="border-gray-200 dark:border-gray-700" />

    <!-- Section 2: Retention & Limits -->
    <FormLayout
      :title="t('standalone.event_logs.settings.retention')"
      :description="t('standalone.event_logs.settings.retention_description')"
    >
      <NeSkeleton v-if="loading" :lines="2" />
      <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model="maxEvents"
          :label="t('standalone.event_logs.settings.max_events')"
          :helperText="t('standalone.event_logs.settings.max_events_helper')"
          :invalidMessage="maxEventsError"
          type="number"
          min="1000"
          max="1000000"
        />
      </div>
    </FormLayout>

    <hr class="border-gray-200 dark:border-gray-700" />

    <!-- Section 3: Severity Threshold (compact grid selector) -->
    <FormLayout
      :title="t('standalone.event_logs.settings.severity_threshold')"
      :description="t('standalone.event_logs.settings.severity_threshold_description')"
    >
      <NeSkeleton v-if="loading" :lines="2" />
      <div v-else>
        <p class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-200">
          {{ t('standalone.event_logs.settings.min_severity') }}
        </p>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label
            v-for="opt in SEVERITY_OPTIONS"
            :key="opt.id"
            :class="[
              'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-[13px] transition-colors',
              severityThreshold === opt.id
                ? 'border-primary-500 bg-primary-50 font-medium text-primary-700 dark:border-primary-400 dark:bg-primary-900/20 dark:text-primary-300'
                : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:bg-gray-800'
            ]"
          >
            <input
              v-model="severityThreshold"
              type="radio"
              :value="opt.id"
              class="sr-only"
            />
            <span :class="['inline-block h-2 w-2 shrink-0 rounded-full', getSeverityDot(opt.id)]" />
            {{ opt.label }}
          </label>
        </div>
      </div>
    </FormLayout>

    <hr class="border-gray-200 dark:border-gray-700" />

    <!-- Section 4: Category Control (grouped) -->
    <FormLayout
      :title="t('standalone.event_logs.settings.category_control')"
      :description="t('standalone.event_logs.settings.category_control_description')"
    >
      <NeSkeleton v-if="loading" :lines="6" />
      <div v-else class="space-y-5">
        <div v-for="group in CATEGORY_GROUPS" :key="group.label">
          <p
            class="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
          >
            {{ t(group.label) }}
          </p>
          <div class="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            <div
              v-for="cat in group.categories"
              :key="cat.id"
              class="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-800/50"
            >
              <span class="text-sm text-gray-700 dark:text-gray-200">{{ cat.label }}</span>
              <NeToggle
                :model-value="!isCategoryDisabled(cat.id)"
                @update:model-value="toggleCategory(cat.id)"
              />
            </div>
          </div>
        </div>
      </div>
    </FormLayout>

    <hr class="border-gray-200 dark:border-gray-700" />

    <!-- Section 5: Remote Syslog Forwarding -->
    <FormLayout
      :title="t('standalone.event_logs.settings.remote_syslog')"
      :description="t('standalone.event_logs.settings.remote_syslog_description')"
    >
      <NeSkeleton v-if="loading" :lines="4" />
      <div v-else class="space-y-4">
        <NeToggle
          v-model="fwdEnabled"
          :top-label="t('standalone.event_logs.settings.forwarding_status')"
          :label="fwdEnabled ? t('common.enabled') : t('common.disabled')"
        />
        <div v-if="fwdEnabled" class="space-y-4 pt-2">
          <!-- Server + Port side by side -->
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div class="sm:col-span-2">
              <NeTextInput
                v-model="fwdServer"
                :label="t('standalone.event_logs.settings.fwd_server')"
                placeholder="192.168.1.100"
              />
            </div>
            <NeTextInput
              v-model="fwdPort"
              :label="t('standalone.event_logs.settings.fwd_port')"
              type="number"
              min="1"
              max="65535"
            />
          </div>
          <!-- Severity -->
          <div class="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <p class="mb-3 text-sm font-medium text-gray-700 dark:text-gray-200">
                {{ t('standalone.event_logs.settings.fwd_min_severity') }}
              </p>
              <div class="grid grid-cols-2 gap-1.5">
                <label
                  v-for="opt in SEVERITY_OPTIONS"
                  :key="opt.id"
                  :class="[
                    'flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] transition-colors',
                    fwdSeverity === opt.id
                      ? 'border-primary-500 bg-primary-50 font-medium text-primary-700 dark:border-primary-400 dark:bg-primary-900/20 dark:text-primary-300'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:bg-gray-800'
                  ]"
                >
                  <input
                    v-model="fwdSeverity"
                    type="radio"
                    :value="opt.id"
                    class="sr-only"
                  />
                  <span
                    :class="['inline-block h-1.5 w-1.5 shrink-0 rounded-full', getSeverityDot(opt.id)]"
                  />
                  {{ opt.label }}
                </label>
              </div>
            </div>
          </div>
          <!-- TLS Encryption -->
          <NeToggle
            v-model="fwdTls"
            :top-label="t('standalone.event_logs.settings.tls_encryption')"
            :label="fwdTls ? t('common.enabled') : t('common.disabled')"
          />
          <!-- CA Certificate Path (only when TLS enabled) -->
          <NeTextInput
            v-if="fwdTls"
            v-model="caCertPath"
            :label="t('standalone.event_logs.settings.ca_cert_path')"
            placeholder="/etc/nexeventd/ca.crt"
          />
        </div>
      </div>
    </FormLayout>

    <!-- Save Button -->
    <div class="flex justify-end pb-4">
      <NeButton
        :disabled="saving"
        :loading="saving"
        kind="primary"
        size="lg"
        @click.prevent="saveSettings()"
      >
        <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" class="mr-2" />
        {{ t('common.save') }}
      </NeButton>
    </div>
  </div>
</template>
