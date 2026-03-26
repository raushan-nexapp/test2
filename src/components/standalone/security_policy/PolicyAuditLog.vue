<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  #51: Security policy audit log — track when policies changed
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import {
  NeSkeleton, NeBadge, NeCard,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const loading = ref(true)
const entries = ref<any[]>([])

const fetchAuditLog = async () => {
  try {
    loading.value = true
    const res = await ubusCall('ns.secpolicy', 'get-audit-log', {})
    entries.value = res.data?.entries || []
  } catch {
    entries.value = []
  } finally {
    loading.value = false
  }
}

onMounted(fetchAuditLog)

const actionBadgeKind = (action: string) => {
  if (action === 'add') return 'success'
  if (action === 'delete') return 'error'
  if (action === 'disable') return 'warning'
  if (action === 'enable') return 'success'
  return 'info'
}

const formatTimestamp = (ts: string) => {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return ts
  }
}
</script>

<template>
  <NeCard :title="t('standalone.security_policy.audit_log_title')">
    <NeSkeleton v-if="loading" :lines="4" size="sm" />
    <div v-else-if="entries.length === 0" class="text-sm text-gray-500">
      {{ t('standalone.security_policy.audit_no_entries') }}
    </div>
    <NeTable v-else cardBreakpoint="md">
      <NeTableHead>
        <NeTableHeadCell>{{ t('standalone.security_policy.audit_timestamp') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('standalone.security_policy.audit_action') }}</NeTableHeadCell>
        <NeTableHeadCell>Policy</NeTableHeadCell>
        <NeTableHeadCell>{{ t('standalone.security_policy.audit_details') }}</NeTableHeadCell>
      </NeTableHead>
      <NeTableBody>
        <NeTableRow v-for="(entry, index) in entries.slice(0, 50)" :key="index">
          <NeTableCell>{{ formatTimestamp(entry.timestamp) }}</NeTableCell>
          <NeTableCell>
            <NeBadge :text="entry.action" :kind="actionBadgeKind(entry.action)" size="sm" />
          </NeTableCell>
          <NeTableCell>{{ entry.policy_id || '-' }}</NeTableCell>
          <NeTableCell>
            <span class="text-xs text-gray-500">{{ entry.details || '-' }}</span>
          </NeTableCell>
        </NeTableRow>
      </NeTableBody>
    </NeTable>
  </NeCard>
</template>
