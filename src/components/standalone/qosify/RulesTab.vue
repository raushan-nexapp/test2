<!--
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeEmptyState,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { useNotificationsStore } from '@/stores/notifications'
import { useQosify } from '@/composables/useQosify'
import { Success, Delete as DeleteMsg } from '@/lib/tost'
import type { QosifyRule } from '@/types/qosify'
import RuleDrawer from './RuleDrawer.vue'
import DeleteModal from '@/components/DeleteModal.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listRules, removeRule } = useQosify()

const loading = ref(false)
const rules = ref<QosifyRule[]>([])
const error = ref({ title: '', description: '', details: '' })
const qosifyError = ref('')

const showDrawer = ref(false)
const showDeleteModal = ref(false)
const ruleToDelete = ref<QosifyRule>()

const typeBadgeKind: Record<string, string> = {
  tcp_port: 'primary',
  udp_port: 'primary',
  ipv4: 'secondary',
  ipv6: 'secondary',
  dns: 'success'
}

const dscpBadgeKind: Record<string, string> = {
  voice: 'success',
  video: 'warning',
  besteffort: 'primary',
  bulk: 'secondary'
}

function getDscpBadgeKind(dscp: string): string {
  return dscpBadgeKind[dscp.toLowerCase()] ?? 'secondary'
}

function getDscpLabel(dscp: string): string {
  const key = `standalone.qosify.class_${dscp.toLowerCase()}`
  const translated = t(key)
  return translated !== key ? translated : dscp
}

async function fetchRules() {
  error.value = { title: '', description: '', details: '' }
  qosifyError.value = ''
  try {
    loading.value = true
    const data = await listRules()
    rules.value = data.rules
    if (data.error) {
      qosifyError.value = data.error
    }
  } catch (err: any) {
    error.value.title = 'Cannot retrieve classification rules'
    error.value.description = t(getAxiosErrorMessage(err))
    error.value.details = err.toString()
  } finally {
    loading.value = false
  }
}

function openDeleteModal(rule: QosifyRule) {
  ruleToDelete.value = rule
  showDeleteModal.value = true
}

async function doDeleteRule() {
  if (ruleToDelete.value) {
    await removeRule({ type: ruleToDelete.value.type, match: ruleToDelete.value.match })
  }
}

function onRuleDeleted() {
  notificationsStore.createNotification({
    title: Success,
    description: DeleteMsg,
    kind: 'success'
  })
  fetchRules()
}

onMounted(() => fetchRules())
</script>

<template>
  <div class="flex flex-col gap-y-6">
    <div class="flex flex-row items-center justify-between">
      <p class="max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
        {{ t('standalone.qosify.rules_description') }}
      </p>
      <NeButton kind="secondary" @click="showDrawer = true">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('standalone.qosify.add_rule') }}
      </NeButton>
    </div>

    <NeInlineNotification
      v-if="qosifyError"
      :title="t('standalone.qosify.qosify_not_running')"
      kind="warning"
      class="mb-4"
    />

    <NeInlineNotification
      v-if="error.description"
      :title="error.title"
      :description="error.description"
      class="mb-4"
      kind="error"
    >
      <template v-if="error.details" #details>{{ error.details }}</template>
    </NeInlineNotification>

    <NeSkeleton v-if="loading" :lines="10" />

    <template v-else>
      <NeEmptyState
        v-if="rules.length === 0 && !qosifyError"
        :title="t('standalone.qosify.no_rules')"
        :description="t('standalone.qosify.no_rules_description')"
        :icon="['fas', 'filter']"
      >
        <NeButton kind="secondary" @click="showDrawer = true">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('standalone.qosify.add_rule') }}
        </NeButton>
      </NeEmptyState>

      <NeTable v-else-if="rules.length > 0" cardBreakpoint="md" ariaLabel="QoS Classification Rules Table">
        <NeTableHead>
          <NeTableHeadCell>{{ t('standalone.qosify.rule_type') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.qosify.rule_match') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.qosify.rule_dscp') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.qosify.rule_source') }}</NeTableHeadCell>
          <NeTableHeadCell></NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(rule, idx) in rules" :key="`${rule.type}-${rule.match}-${idx}`">
            <NeTableCell :data-label="t('standalone.qosify.rule_type')">
              <NeBadge
                :text="t(`standalone.qosify.rule_type_${rule.type}`)"
                :kind="(typeBadgeKind[rule.type] as any) ?? 'secondary'"
              />
            </NeTableCell>
            <NeTableCell :data-label="t('standalone.qosify.rule_match')">
              <span class="font-mono text-sm text-gray-900 dark:text-gray-50">{{ rule.match }}</span>
            </NeTableCell>
            <NeTableCell :data-label="t('standalone.qosify.rule_dscp')">
              <NeBadge
                :text="getDscpLabel(rule.dscp)"
                :kind="(getDscpBadgeKind(rule.dscp) as any)"
              />
            </NeTableCell>
            <NeTableCell :data-label="t('standalone.qosify.rule_source')">
              <span class="text-sm text-gray-500 dark:text-gray-400">
                {{ t(rule.source === 'file' ? 'standalone.qosify.rule_source_file' : 'standalone.qosify.rule_source_user') }}
              </span>
            </NeTableCell>
            <NeTableCell :data-label="''">
              <div class="flex items-center justify-end">
                <NeButton
                  v-if="rule.source === 'user'"
                  size="sm"
                  kind="tertiary"
                  @click="openDeleteModal(rule)"
                >
                  <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </template>
  </div>

  <RuleDrawer :is-shown="showDrawer" @close="showDrawer = false" @saved="fetchRules" />
  <DeleteModal
    :visible="showDeleteModal"
    title="Delete Classification Rule"
    :delete-button-label="t('common.delete')"
    error-notification-title="Cannot delete rule"
    :delete-function="doDeleteRule"
    @close="showDeleteModal = false"
    @reload-data="onRuleDeleted"
  />
</template>
