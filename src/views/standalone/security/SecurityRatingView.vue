<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onMounted, ref, computed } from 'vue'
import {
  NeHeading, NeButton, NeSkeleton,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell,
  NeInlineNotification, NeBadge, NeCard, NeProgressBar
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()

const loading = ref(true)
const rating = ref<any>({})
const checks = ref<any[]>([])
const recommendations = ref<any[]>([])
const error = ref('')

const scoreColor = computed(() => {
  const s = rating.value.score || 0
  if (s >= 80) return 'text-green-600'
  if (s >= 60) return 'text-yellow-600'
  if (s >= 40) return 'text-orange-500'
  return 'text-red-600'
})

const gradeColor = computed(() => {
  const g = rating.value.grade || 'F'
  if (g === 'A') return 'success'
  if (g === 'B') return 'info'
  if (g === 'C') return 'warning'
  return 'error'
})

const fetchData = async () => {
  try {
    loading.value = true
    const [ratingRes, checksRes, recsRes] = await Promise.all([
      ubusCall('ns.secrating', 'get-rating', {}),
      ubusCall('ns.secrating', 'get-checks', {}),
      ubusCall('ns.secrating', 'get-recommendations', {}),
    ])
    rating.value = ratingRes.data || {}
    checks.value = checksRes.data?.checks || []
    recommendations.value = recsRes.data?.recommendations || []
  } catch (err: any) {
    error.value = err?.message || 'Failed to load security rating'
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)

const runCheck = async () => {
  try {
    loading.value = true
    const res = await ubusCall('ns.secrating', 'run-check', {})
    rating.value = { score: res.data?.score, grade: res.data?.grade, passed: res.data?.passed_checks, failed: res.data?.failed_checks, total: res.data?.total_checks }
    checks.value = res.data?.checks || []
    // Refresh recommendations too
    const recsRes = await ubusCall('ns.secrating', 'get-recommendations', {})
    recommendations.value = recsRes.data?.recommendations || []
  } catch (err: any) {
    error.value = err?.message || 'Check failed'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col">
    <div class="flex items-center justify-between mb-7">
      <NeHeading tag="h3">{{ t('Security Rating') }}</NeHeading>
      <NeButton kind="primary" @click="runCheck" :loading="loading">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="h-4 w-4" />
        </template>
        Run Security Check
      </NeButton>
    </div>

    <NeInlineNotification v-if="error" kind="error" title="Error" :description="error" class="mb-4" />
    <NeSkeleton v-if="loading" :lines="10" size="lg" />

    <template v-else>
      <!-- Score Card -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <NeCard class="p-6 text-center col-span-1">
          <div class="text-sm text-gray-500 mb-2">Security Score</div>
          <div :class="['text-5xl font-bold', scoreColor]">{{ rating.score || 0 }}</div>
          <div class="text-sm text-gray-500 mt-1">/100</div>
          <NeBadge :text="'Grade: ' + (rating.grade || 'F')" :kind="gradeColor" class="mt-3" size="sm" />
        </NeCard>
        <NeCard class="p-6 col-span-2">
          <div class="text-sm text-gray-500 mb-4">Check Results</div>
          <div class="flex gap-8 mb-4">
            <div>
              <div class="text-2xl font-bold text-green-600">{{ rating.passed || 0 }}</div>
              <div class="text-xs text-gray-500">Passed</div>
            </div>
            <div>
              <div class="text-2xl font-bold text-red-600">{{ rating.failed || 0 }}</div>
              <div class="text-xs text-gray-500">Failed</div>
            </div>
            <div>
              <div class="text-2xl font-bold">{{ rating.total || 0 }}</div>
              <div class="text-xs text-gray-500">Total</div>
            </div>
          </div>
          <NeProgressBar :progress="rating.score || 0" color="primary" />
        </NeCard>
      </div>

      <!-- Checks Table -->
      <NeHeading tag="h5" class="mb-3">Security Checks</NeHeading>
      <NeTable cardBreakpoint="md" class="mb-8">
        <NeTableHead>
          <NeTableHeadCell>Check</NeTableHeadCell>
          <NeTableHeadCell>Description</NeTableHeadCell>
          <NeTableHeadCell>Severity</NeTableHeadCell>
          <NeTableHeadCell>Weight</NeTableHeadCell>
          <NeTableHeadCell>Status</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="check in checks" :key="check.id">
            <NeTableCell>{{ check.name }}</NeTableCell>
            <NeTableCell>{{ check.description }}</NeTableCell>
            <NeTableCell>
              <NeBadge :text="check.severity"
                :kind="check.severity === 'critical' ? 'error' : check.severity === 'high' ? 'warning' : 'info'" />
            </NeTableCell>
            <NeTableCell>{{ check.weight }}</NeTableCell>
            <NeTableCell>
              <NeBadge :text="check.passed ? 'PASS' : 'FAIL'"
                :kind="check.passed ? 'success' : 'error'" />
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>

      <!-- Recommendations -->
      <template v-if="recommendations.length > 0">
        <NeHeading tag="h5" class="mb-3">Recommendations</NeHeading>
        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>Issue</NeTableHeadCell>
            <NeTableHeadCell>Severity</NeTableHeadCell>
            <NeTableHeadCell>Impact</NeTableHeadCell>
            <NeTableHeadCell>Action</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="rec in recommendations" :key="rec.id">
              <NeTableCell>{{ rec.name }}</NeTableCell>
              <NeTableCell>
                <NeBadge :text="rec.severity"
                  :kind="rec.severity === 'critical' ? 'error' : rec.severity === 'high' ? 'warning' : 'info'" />
              </NeTableCell>
              <NeTableCell>+{{ rec.impact }} pts</NeTableCell>
              <NeTableCell>{{ rec.action }}</NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </template>
    </template>
  </div>
</template>
