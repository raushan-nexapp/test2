<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onMounted, ref } from 'vue'
import {
  NeHeading, NeSkeleton, NeButton,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell,
  NeInlineNotification, NeBadge, NeCard
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import SecurityCorrelation from '@/components/standalone/security/SecurityCorrelation.vue'

const { t } = useI18n()

const loading = ref(true)
const overview = ref<any>({})
const topThreats = ref<any[]>([])
const topSources = ref<any[]>([])
const topDestinations = ref<any[]>([])
const error = ref('')

const fetchData = async () => {
  try {
    loading.value = true
    const [overviewRes, threatsRes, sourcesRes, destsRes] = await Promise.all([
      ubusCall('ns.secanalytics', 'get-overview', {}),
      ubusCall('ns.secanalytics', 'get-top-threats', { limit: 10 }),
      ubusCall('ns.secanalytics', 'get-top-sources', { limit: 10 }),
      ubusCall('ns.secanalytics', 'get-top-destinations', { limit: 10 }),
    ])
    overview.value = overviewRes.data || {}
    topThreats.value = threatsRes.data?.threats || []
    topSources.value = sourcesRes.data?.sources || []
    topDestinations.value = destsRes.data?.destinations || []
  } catch (err: any) {
    error.value = err?.message || 'Failed to load analytics'
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)
</script>

<template>
  <div class="flex flex-col">
    <div class="flex items-center justify-between mb-7">
      <NeHeading tag="h3">{{ t('Security Analytics') }}</NeHeading>
      <NeButton kind="secondary" @click="fetchData" :disabled="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="h-4 w-4" />
        </template>
        Refresh
      </NeButton>
    </div>

    <NeInlineNotification v-if="error" kind="error" title="Error" :description="error" class="mb-4" />
    <NeSkeleton v-if="loading" :lines="10" size="lg" />

    <template v-else>
      <!-- Overview Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">IPS Alerts</div>
          <div class="text-2xl font-bold">{{ overview.ips?.total_alerts || 0 }}</div>
          <div class="text-xs text-gray-400">Last hour: {{ overview.ips?.last_hour || 0 }}</div>
        </NeCard>
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">AV Detections</div>
          <div class="text-2xl font-bold">{{ overview.antivirus?.total_detections || 0 }}</div>
        </NeCard>
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">Web Filter Blocks</div>
          <div class="text-2xl font-bold">{{ overview.webfilter?.total_blocked || 0 }}</div>
          <div class="text-xs text-gray-400">Last hour: {{ overview.webfilter?.last_hour || 0 }}</div>
        </NeCard>
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">Spam Rejected</div>
          <div class="text-2xl font-bold">{{ overview.antispam?.rejected || 0 }}</div>
          <div class="text-xs text-gray-400">Scanned: {{ overview.antispam?.scanned || 0 }}</div>
        </NeCard>
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">Blocked IPs</div>
          <div class="text-2xl font-bold">{{ overview.banip?.total_blocked_ips || 0 }}</div>
        </NeCard>
      </div>

      <!-- Top Threats -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <NeHeading tag="h5" class="mb-3">Top IPS Threats</NeHeading>
          <NeTable cardBreakpoint="sm">
            <NeTableHead>
              <NeTableHeadCell>#</NeTableHeadCell>
              <NeTableHeadCell>Signature</NeTableHeadCell>
              <NeTableHeadCell>Count</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow v-for="(threat, idx) in topThreats" :key="idx">
                <NeTableCell>{{ idx + 1 }}</NeTableCell>
                <NeTableCell>{{ threat.signature }}</NeTableCell>
                <NeTableCell>
                  <NeBadge :text="String(threat.count)" kind="error" />
                </NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>
          <div v-if="topThreats.length === 0" class="text-sm text-gray-400 mt-2">No threats detected</div>
        </div>

        <div>
          <NeHeading tag="h5" class="mb-3">Top Source IPs</NeHeading>
          <NeTable cardBreakpoint="sm">
            <NeTableHead>
              <NeTableHeadCell>#</NeTableHeadCell>
              <NeTableHeadCell>IP Address</NeTableHeadCell>
              <NeTableHeadCell>Alerts</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow v-for="(src, idx) in topSources" :key="idx">
                <NeTableCell>{{ idx + 1 }}</NeTableCell>
                <NeTableCell>{{ src.ip }}</NeTableCell>
                <NeTableCell>
                  <NeBadge :text="String(src.count)" kind="warning" />
                </NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>
          <div v-if="topSources.length === 0" class="text-sm text-gray-400 mt-2">No source data</div>
        </div>
      </div>

      <!-- Top Blocked Destinations -->
      <div class="mt-6">
        <NeHeading tag="h5" class="mb-3">Top Blocked Destinations</NeHeading>
        <NeTable cardBreakpoint="sm">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>Domain</NeTableHeadCell>
            <NeTableHeadCell>Blocks</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(dest, idx) in topDestinations" :key="idx">
              <NeTableCell>{{ idx + 1 }}</NeTableCell>
              <NeTableCell>{{ dest.domain }}</NeTableCell>
              <NeTableCell>
                <NeBadge :text="String(dest.count)" kind="error" />
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
        <div v-if="topDestinations.length === 0" class="text-sm text-gray-400 mt-2">No blocked destinations</div>
      </div>

      <!-- Logs Correlation (#31) -->
      <div class="mt-8 border-t border-gray-200 dark:border-gray-700 pt-6">
        <NeHeading tag="h5" class="mb-3">{{ t('standalone.security_correlation.title') }}</NeHeading>
        <SecurityCorrelation />
      </div>
    </template>
  </div>
</template>
