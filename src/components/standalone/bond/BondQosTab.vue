<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { QOS_MODE_OPTIONS } from '@/constants/nsBonding'
import {
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeButton,
  NeBadge,
  NeTextInput,
  NeToggle,
  NeInlineNotification,
  NeSkeleton,
  NeCombobox,
  type NeComboboxOption
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Types ----

interface MemberItem {
  name: string
  interface: string
  enabled: string
  qos_bandwidth?: string
}

interface TinStat {
  name: string
  packets: number
  bytes: number
  drops: number
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { getQosStatus, setQosConfig, getQosStats, listMembers } = useNsBonding()

// ---- State: loading / errors ----

const pageLoading = ref(true)
const savingGlobal = ref(false)
const savingPerWan = ref(false)
const globalError = ref({ title: '', description: '' })
const perWanError = ref({ title: '', description: '' })
const statsError = ref({ title: '', description: '' })

// ---- State: QoS global config ----

const qosEnabled = ref(false)
const qosMode = ref('cake')
const qosBandwidth = ref('')
const dscpMarking = ref(false)

// ---- State: Per-WAN bandwidth ----

const members = ref<MemberItem[]>([])
const memberBandwidths = ref<Record<string, string>>({})
const memberBandwidthErrors = ref<Record<string, string>>({})

// ---- State: Live statistics ----

const statsData = ref<Record<string, TinStat[]>>({})
const autoRefresh = ref(false)
const refreshInterval = ref('5000')
let refreshTimer: ReturnType<typeof setInterval> | null = null

const refreshIntervalOptions: NeComboboxOption[] = [
  { id: '2000', label: '2 seconds' },
  { id: '5000', label: '5 seconds' },
  { id: '10000', label: '10 seconds' }
]

// ---- Validation ----

const bandwidthRegex = /^\d+(kbit|mbit|gbit)$/i
const globalBandwidthError = ref('')

function validateBandwidth(value: string): string {
  if (!value) return t('Bandwidth is required.')
  if (!bandwidthRegex.test(value)) return t('Invalid format. Use e.g. 100mbit, 1gbit, 500kbit.')
  return ''
}

function validateGlobalForm(): boolean {
  globalBandwidthError.value = ''
  if (qosEnabled.value && qosMode.value === 'cake') {
    globalBandwidthError.value = validateBandwidth(qosBandwidth.value)
    if (globalBandwidthError.value) return false
  }
  return true
}

function validatePerWanForm(): boolean {
  let valid = true
  memberBandwidthErrors.value = {}
  for (const m of members.value) {
    const bw = memberBandwidths.value[m.name] || ''
    if (bw) {
      const err = validateBandwidth(bw)
      if (err) {
        memberBandwidthErrors.value[m.name] = err
        valid = false
      }
    }
  }
  return valid
}

// ---- Helpers ----

function extractErrorMessage(res: any): string {
  if (res.validation?.errors?.length) {
    return res.validation.errors.map((e: any) => `${e.parameter}: ${e.message}`).join(', ')
  }
  if (res.error) {
    return typeof res.error === 'string' ? res.error : res.error.message || 'Unknown error'
  }
  return ''
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const val = bytes / Math.pow(1024, i)
  return `${val.toFixed(1)} ${units[i]}`
}

function dropRate(stat: TinStat): string {
  if (stat.packets === 0) return '0.00%'
  return ((stat.drops / stat.packets) * 100).toFixed(2) + '%'
}

const tinDisplayNames: Record<string, string> = {
  Bulk: 'Bulk',
  'Best Effort': 'Best Effort',
  Video: 'Video',
  Voice: 'Voice'
}

const statsDevices = computed(() => Object.keys(statsData.value))

// ---- API Calls ----

async function fetchAll() {
  pageLoading.value = true
  globalError.value = { title: '', description: '' }
  try {
    const [qosRes, membersRes] = await Promise.all([getQosStatus(), listMembers()])

    const errMsg = extractErrorMessage(qosRes)
    if (errMsg) {
      globalError.value = { title: t('Failed to load QoS configuration'), description: errMsg }
    } else if (qosRes.result) {
      const cfg = qosRes.result
      qosEnabled.value = cfg.enabled === '1'
      qosMode.value = cfg.mode || 'cake'
      qosBandwidth.value = cfg.bandwidth || ''
      dscpMarking.value = cfg.dscp_marking === '1'

      if (cfg.member_bandwidth) {
        memberBandwidths.value = { ...cfg.member_bandwidth }
      }
    }

    const membersErr = extractErrorMessage(membersRes)
    if (membersErr) {
      globalError.value = { title: t('Failed to load WAN members'), description: membersErr }
    } else if (membersRes.result) {
      members.value = membersRes.result.map((m: any) => ({
        name: m.name,
        interface: m.interface,
        enabled: m.enabled,
        qos_bandwidth: m.qos_bandwidth || ''
      }))
      for (const m of members.value) {
        if (!(m.name in memberBandwidths.value)) {
          memberBandwidths.value[m.name] = m.qos_bandwidth || ''
        }
      }
    }

    if (qosEnabled.value) {
      await fetchStats()
    }
  } catch (err: any) {
    globalError.value = {
      title: t('Failed to load QoS configuration'),
      description: err?.message || t('An unexpected error occurred.')
    }
  } finally {
    pageLoading.value = false
  }
}

async function fetchStats() {
  statsError.value = { title: '', description: '' }
  try {
    const res = await getQosStats()
    const errMsg = extractErrorMessage(res)
    if (errMsg) {
      statsError.value = { title: t('Failed to load statistics'), description: errMsg }
      return
    }
    if (res.result) {
      statsData.value = res.result as unknown as Record<string, TinStat[]>
    }
  } catch (err: any) {
    statsError.value = {
      title: t('Failed to load statistics'),
      description: err?.message || t('An unexpected error occurred.')
    }
  }
}

async function saveGlobalConfig() {
  globalError.value = { title: '', description: '' }
  if (!validateGlobalForm()) return

  savingGlobal.value = true
  try {
    const res = await setQosConfig({
      enabled: qosEnabled.value ? '1' : '0',
      mode: qosEnabled.value ? qosMode.value : 'none',
      bandwidth: qosEnabled.value ? qosBandwidth.value : '',
      dscp_marking: dscpMarking.value ? '1' : '0'
    })

    const errMsg = extractErrorMessage(res)
    if (errMsg) {
      globalError.value = { title: t('Failed to save QoS configuration'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: t('Success'),
      description: t('QoS settings saved successfully.'),
      kind: 'success'
    })

    await fetchAll()
  } catch (err: any) {
    globalError.value = {
      title: t('Failed to save QoS configuration'),
      description: err?.message || t('An unexpected error occurred.')
    }
  } finally {
    savingGlobal.value = false
  }
}

async function savePerWanBandwidths() {
  perWanError.value = { title: '', description: '' }
  if (!validatePerWanForm()) return

  savingPerWan.value = true
  try {
    const res = await setQosConfig({
      enabled: qosEnabled.value ? '1' : '0',
      mode: qosMode.value,
      bandwidth: qosBandwidth.value,
      dscp_marking: dscpMarking.value ? '1' : '0',
      member_bandwidth: { ...memberBandwidths.value }
    })

    const errMsg = extractErrorMessage(res)
    if (errMsg) {
      perWanError.value = { title: t('Failed to save per-WAN bandwidth'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: t('Success'),
      description: t('Per-WAN bandwidth settings saved successfully.'),
      kind: 'success'
    })
  } catch (err: any) {
    perWanError.value = {
      title: t('Failed to save per-WAN bandwidth'),
      description: err?.message || t('An unexpected error occurred.')
    }
  } finally {
    savingPerWan.value = false
  }
}

// ---- Auto-refresh ----

function startAutoRefresh() {
  stopAutoRefresh()
  if (autoRefresh.value && qosEnabled.value) {
    refreshTimer = setInterval(() => {
      fetchStats()
    }, parseInt(refreshInterval.value, 10))
  }
}

function stopAutoRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
}

watch(autoRefresh, (val) => {
  if (val) startAutoRefresh()
  else stopAutoRefresh()
})

watch(refreshInterval, () => {
  if (autoRefresh.value) startAutoRefresh()
})

// ---- Lifecycle ----

onMounted(() => {
  fetchAll()
})

onUnmounted(() => {
  stopAutoRefresh()
})
</script>

<template>
  <div class="space-y-6">
    <!-- Description -->
    <p class="text-sm text-gray-500 dark:text-gray-400">
      {{
        t(
          'Adaptive QoS automatically classifies traffic into four priority tiers — Voice, Video, Best Effort, and Bulk — providing fair queuing, bandwidth shaping, and bufferbloat prevention across all WAN links.'
        )
      }}
    </p>

    <!-- Loading Skeleton -->
    <template v-if="pageLoading">
      <div class="space-y-4">
        <NeSkeleton :lines="4" />
        <NeSkeleton :lines="3" />
      </div>
    </template>

    <template v-else>
      <!-- Global Error -->
      <NeInlineNotification
        v-if="globalError.title"
        kind="error"
        :title="globalError.title"
        :description="globalError.description"
        class="mb-4"
      />

      <!-- 1. Global QoS Configuration -->
      <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h4 class="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('Global QoS Settings') }}
        </h4>

        <div class="space-y-5">
          <NeToggle
            v-model="qosEnabled"
            :label="qosEnabled ? t('Enabled') : t('Disabled')"
            :topLabel="t('QoS Engine')"
          />

          <template v-if="qosEnabled">
            <NeCombobox
              v-model="qosMode"
              :options="QOS_MODE_OPTIONS"
              :label="t('QoS Mode')"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selectedLabel="t('ne_combobox.selected')"
              :userInputLabel="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
              class="max-w-md"
            />

            <div>
              <NeTextInput
                v-model="qosBandwidth"
                :label="t('Aggregate Bandwidth')"
                :placeholder="t('e.g. 100mbit, 50mbit, 1gbit')"
                :invalidMessage="globalBandwidthError"
                :isInvalid="!!globalBandwidthError"
                class="max-w-md"
              />
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {{ t('Bandwidth limit for the bonding tunnel device (nsbond0). Use suffixes: kbit, mbit, gbit.') }}
              </p>
            </div>

            <div>
              <NeToggle
                v-model="dscpMarking"
                :label="dscpMarking ? t('Enabled') : t('Disabled')"
                :topLabel="t('DSCP Marking')"
              />
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {{ t('When enabled, the daemon marks packets with appropriate DSCP values based on traffic classification.') }}
              </p>
            </div>
          </template>

          <div class="flex items-center gap-3 pt-2">
            <NeButton
              kind="primary"
              :disabled="savingGlobal"
              :loading="savingGlobal"
              @click="saveGlobalConfig"
            >
              <template #prefix>
                <font-awesome-icon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
              </template>
              {{ t('Save QoS Settings') }}
            </NeButton>
          </div>
        </div>
      </div>

      <!-- 2. Per-WAN Bandwidth Shaping -->
      <div
        v-if="qosEnabled"
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900"
      >
        <div class="mb-4">
          <h4 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ t('Per-WAN Bandwidth Shaping') }}
          </h4>
          <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {{ t('Configure upload bandwidth limits for individual WAN links using Adaptive QoS.') }}
          </p>
        </div>

        <NeInlineNotification
          v-if="perWanError.title"
          kind="error"
          :title="perWanError.title"
          :description="perWanError.description"
          class="mb-4"
        />

        <NeTable v-if="members.length > 0" :ariaLabel="t('Per-WAN Bandwidth Table')" cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('WAN Link') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Interface') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Bandwidth') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="member in members" :key="member.name">
              <NeTableCell :data-label="t('WAN Link')">
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ member.name }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Interface')">
                <span class="font-mono text-sm text-gray-600 dark:text-gray-300">{{ member.interface }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Status')">
                <NeBadge
                  :kind="member.enabled === '1' ? 'success' : 'secondary'"
                  :text="member.enabled === '1' ? t('Active') : t('Disabled')"
                />
              </NeTableCell>
              <NeTableCell :data-label="t('Bandwidth')">
                <NeTextInput
                  v-model="memberBandwidths[member.name]"
                  :placeholder="t('e.g. 50mbit')"
                  :invalidMessage="memberBandwidthErrors[member.name] || ''"
                  :isInvalid="!!memberBandwidthErrors[member.name]"
                  class="w-40"
                />
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>

        <div v-else class="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
          {{ t('No WAN members configured. Add members in the Bonding configuration first.') }}
        </div>

        <div v-if="members.length > 0" class="mt-4 flex items-center gap-3">
          <NeButton
            kind="primary"
            :disabled="savingPerWan"
            :loading="savingPerWan"
            @click="savePerWanBandwidths"
          >
            <template #prefix>
              <font-awesome-icon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ t('Save All Bandwidths') }}
          </NeButton>
        </div>
      </div>

      <!-- 3. Live Statistics -->
      <div
        v-if="qosEnabled"
        class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900"
      >
        <div class="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 class="text-base font-semibold text-gray-900 dark:text-gray-100">
              {{ t('Traffic Statistics') }}
            </h4>
            <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {{ t('Real-time Adaptive QoS tin statistics for the bonding tunnel and individual WAN links.') }}
            </p>
          </div>
          <div class="flex items-center gap-4">
            <NeToggle
              v-model="autoRefresh"
              :label="autoRefresh ? t('Auto-refresh on') : t('Auto-refresh off')"
            />
            <NeCombobox
              v-model="refreshInterval"
              :options="refreshIntervalOptions"
              :disabled="!autoRefresh"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selectedLabel="t('ne_combobox.selected')"
              :userInputLabel="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
              class="w-36"
            />
            <NeButton kind="tertiary" size="sm" @click="fetchStats">
              <template #prefix>
                <font-awesome-icon :icon="['fas', 'arrows-rotate']" class="h-4 w-4" aria-hidden="true" />
              </template>
              {{ t('Refresh') }}
            </NeButton>
          </div>
        </div>

        <NeInlineNotification
          v-if="statsError.title"
          kind="error"
          :title="statsError.title"
          :description="statsError.description"
          class="mb-4"
        />

        <template v-if="statsDevices.length > 0">
          <div v-for="device in statsDevices" :key="device" class="mb-6 last:mb-0">
            <h5 class="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
              <font-awesome-icon :icon="['fas', 'network-wired']" class="h-4 w-4 text-gray-400 dark:text-gray-500" aria-hidden="true" />
              <span class="font-mono">{{ device }}</span>
              <NeBadge kind="info" :text="device === 'nsbond0' ? t('Tunnel') : t('WAN')" size="sm" />
            </h5>

            <NeTable :ariaLabel="t('Adaptive QoS Statistics')" cardBreakpoint="md">
              <NeTableHead>
                <NeTableHeadCell>{{ t('Tin') }}</NeTableHeadCell>
                <NeTableHeadCell>{{ t('Packets') }}</NeTableHeadCell>
                <NeTableHeadCell>{{ t('Bytes') }}</NeTableHeadCell>
                <NeTableHeadCell>{{ t('Drops') }}</NeTableHeadCell>
                <NeTableHeadCell>{{ t('Drop Rate') }}</NeTableHeadCell>
              </NeTableHead>
              <NeTableBody>
                <NeTableRow v-for="(tin, idx) in statsData[device]" :key="idx">
                  <NeTableCell :data-label="t('Tin')">
                    <span class="font-medium text-gray-900 dark:text-gray-100">
                      {{ tinDisplayNames[tin.name] || tin.name }}
                    </span>
                  </NeTableCell>
                  <NeTableCell :data-label="t('Packets')">
                    <span class="font-mono text-sm text-gray-900 dark:text-gray-100">
                      {{ tin.packets.toLocaleString() }}
                    </span>
                  </NeTableCell>
                  <NeTableCell :data-label="t('Bytes')">
                    <span class="font-mono text-sm text-gray-900 dark:text-gray-100">
                      {{ formatBytes(tin.bytes) }}
                    </span>
                  </NeTableCell>
                  <NeTableCell :data-label="t('Drops')">
                    <span
                      class="font-mono text-sm"
                      :class="
                        tin.drops > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-gray-900 dark:text-gray-100'
                      "
                    >
                      {{ tin.drops.toLocaleString() }}
                    </span>
                  </NeTableCell>
                  <NeTableCell :data-label="t('Drop Rate')">
                    <span
                      class="font-mono text-sm"
                      :class="
                        tin.drops > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-gray-900 dark:text-gray-100'
                      "
                    >
                      {{ dropRate(tin) }}
                    </span>
                  </NeTableCell>
                </NeTableRow>
              </NeTableBody>
            </NeTable>
          </div>
        </template>

        <div v-else class="flex flex-col items-center justify-center py-10 text-center">
          <font-awesome-icon
            :icon="['fas', 'gauge-high']"
            class="mb-3 text-3xl text-gray-300 dark:text-gray-600"
            aria-hidden="true"
          />
          <p class="text-sm text-gray-500 dark:text-gray-400">
            {{ t('No statistics available. QoS may still be initializing or no traffic has been processed yet.') }}
          </p>
          <NeButton kind="tertiary" size="sm" class="mt-3" @click="fetchStats">
            <template #prefix>
              <font-awesome-icon :icon="['fas', 'arrows-rotate']" class="h-4 w-4" aria-hidden="true" />
            </template>
            {{ t('Retry') }}
          </NeButton>
        </div>
      </div>
    </template>
  </div>
</template>
