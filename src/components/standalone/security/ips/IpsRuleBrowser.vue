<!--
  Copyright (C) 2025 Nexapp Technologies Pvt. Ltd.
  SPDX-License-Identifier: GPL-3.0-or-later
-->

<script lang="ts" setup>
import IpsEnabledBadge from '@/components/standalone/security/ips/IpsEnabledBadge.vue'
import { useI18n } from 'vue-i18n'
import { useIpsStatusStore } from '@/stores/standalone/ipsStatus'
import IpsDisabledEmptyState from '@/components/standalone/security/ips/IpsDisabledEmptyState.vue'
import type { AxiosResponse } from 'axios'
import { computed, onMounted, ref } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'
import {
  type FilterOption,
  getAxiosErrorMessage,
  NeBadge,
  NeButton,
  NeDropdownFilter,
  NeEmptyState,
  NeInlineNotification,
  NePaginator,
  NeSkeleton,
  NeTable,
  NeTableBody,
  NeTableCell,
  NeTableHead,
  NeTableHeadCell,
  NeTableRow,
  NeTextInput,
  useItemPagination
} from '@nethesis/vue-components'
import { faCircleInfo, faShield } from '@fortawesome/free-solid-svg-icons'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import IpsDisableRuleDrawer from '@/components/standalone/security/ips/IpsDisableRuleDrawer.vue'
import type { Rule } from '@/components/standalone/security/ips/IpsDisabledRules.vue'

type IpsRule = {
  gid: string
  sid: string
  action: string
  description: string
  classtype: string
  enabled: boolean
}

type RulesResponse = AxiosResponse<{
  rules: IpsRule[]
}>

const { t } = useI18n()
const ipsStatus = useIpsStatusStore()
const changes = useUciPendingChangesStore()

const loading = ref(true)
const rules = ref<IpsRule[]>([])
const error = ref<Error>()

onMounted(() => {
  fetchRules()
  fetchCategories()
  fetchUpdateStatus()
})

function fetchRules() {
  loading.value = true
  error.value = undefined
  ubusCall('ns.snort', 'list-rules')
    .then((response: RulesResponse) => {
      rules.value = response.data.rules
    })
    .catch((reason: Error) => {
      error.value = reason
    })
    .finally(() => {
      loading.value = false
    })
}

const searchFilter = ref('')
type StatusFilter = 'all' | 'enabled' | 'disabled'
const statusFilter = ref<StatusFilter[]>(['all'])

type CustomFilter = FilterOption & {
  id: StatusFilter
  label: string
}

const statusFilterOptions = ref<CustomFilter[]>([
  { id: 'all', label: t('common.any') },
  { id: 'enabled', label: t('common.enabled') },
  { id: 'disabled', label: t('common.disabled') }
])

function clearFilters() {
  searchFilter.value = ''
  statusFilter.value = ['all']
}

const filteredRules = computed((): IpsRule[] => {
  return rules.value.filter((rule) => {
    const search = searchFilter.value.toLowerCase()
    const matchesSearch =
      search === '' ||
      rule.description.toLowerCase().includes(search) ||
      rule.sid.includes(search) ||
      rule.gid.includes(search) ||
      rule.classtype.toLowerCase().includes(search)
    const matchesStatus =
      statusFilter.value.includes('all') ||
      (statusFilter.value.includes('enabled') && rule.enabled) ||
      (statusFilter.value.includes('disabled') && !rule.enabled)
    return matchesSearch && matchesStatus
  })
})

const pageSize = ref(25)
const { currentPage, paginatedItems } = useItemPagination(filteredRules, {
  itemsPerPage: pageSize
})

const totalRules = computed(() => rules.value.length)
const activeRules = computed(() => rules.value.filter((r) => r.enabled).length)
const disabledRules = computed(() => rules.value.filter((r) => !r.enabled).length)

// Rule categories (#13)
type RuleCategory = {
  classtype: string
  total: number
  enabled: number
  disabled: number
}
const categories = ref<RuleCategory[]>([])
const loadingCategories = ref(false)
const isBulkDisabling = ref(false)

async function fetchCategories() {
  loadingCategories.value = true
  try {
    const res = await ubusCall('ns.snort', 'get-rule-categories')
    categories.value = res.data.categories || []
  } catch {
    // optional
  } finally {
    loadingCategories.value = false
  }
}

async function bulkDisableByClasstype(classtype: string) {
  isBulkDisabling.value = true
  try {
    await ubusCall('ns.snort', 'bulk-disable-rules', { classtype })
    await changes.getChanges()
    fetchRules()
    fetchCategories()
  } catch {
    // error handled silently
  } finally {
    isBulkDisabling.value = false
  }
}

// Update status (#15)
const updateStatus = ref({
  auto_update_enabled: false,
  last_download: '',
  rule_count: 0
})

async function fetchUpdateStatus() {
  try {
    const res = await ubusCall('ns.snort', 'get-update-status')
    updateStatus.value = res.data
  } catch {
    // optional
  }
}

const ruleToDisable = ref<Rule>()
function disableRule(rule: IpsRule) {
  ruleToDisable.value = {
    gid: rule.gid,
    sid: rule.sid,
    description: rule.description
  }
}
function disabledRuleHandler() {
  ruleToDisable.value = undefined
  changes.getChanges()
  fetchRules()
}
</script>

<template>
  <div class="space-y-8">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <p class="max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
        {{ t('standalone.ips.rule_browser_description') }}
      </p>
      <IpsEnabledBadge v-if="ipsStatus.enabled" />
    </div>
    <NeSkeleton v-if="loading" :lines="8" size="lg" />
    <IpsDisabledEmptyState v-else-if="ipsStatus.enabled == false" />
    <template v-else>
      <NeInlineNotification
        v-if="error"
        :description="t(getAxiosErrorMessage(error))"
        :title="t('standalone.ips.error_loading_rules')"
        kind="error"
      />
      <template v-if="rules.length > 0">
        <div class="flex flex-wrap items-center gap-6">
          <NeBadge :text="`${t('standalone.ips.total_rules')}: ${totalRules}`" kind="secondary" />
          <NeBadge :text="`${t('standalone.ips.active_rules')}: ${activeRules}`" kind="success" />
          <NeBadge
            :text="`${t('standalone.ips.disabled_rules_count')}: ${disabledRules}`"
            kind="warning"
          />
          <NeBadge
            :text="`${t('standalone.ips.auto_update')}: ${updateStatus.auto_update_enabled ? t('common.enabled') : t('common.disabled')}`"
            :kind="updateStatus.auto_update_enabled ? 'success' : 'warning'"
          />
          <NeBadge
            v-if="updateStatus.last_download"
            :text="`${t('standalone.ips.last_download')}: ${new Date(updateStatus.last_download).toLocaleString()}`"
            kind="secondary"
          />
        </div>
        <!-- Rule Category Summary (#13) -->
        <div v-if="categories.length > 0">
          <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
            {{ t('standalone.ips.rule_categories') }}
          </h4>
          <div class="overflow-x-auto">
            <table class="min-w-full text-sm">
              <thead>
                <tr class="border-b border-gray-200 dark:border-gray-700">
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">{{ t('standalone.ips.rule_classtype') }}</th>
                  <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('standalone.ips.total_rules') }}</th>
                  <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('standalone.ips.active_rules') }}</th>
                  <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('standalone.ips.disabled_rules_count') }}</th>
                  <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">{{ t('common.actions') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cat in categories.slice(0, 20)" :key="cat.classtype" class="border-b border-gray-100 dark:border-gray-800">
                  <td class="px-3 py-2 font-medium text-gray-900 dark:text-gray-100">{{ cat.classtype }}</td>
                  <td class="px-3 py-2 text-right text-gray-600 dark:text-gray-400">{{ cat.total }}</td>
                  <td class="px-3 py-2 text-right text-gray-600 dark:text-gray-400">{{ cat.enabled }}</td>
                  <td class="px-3 py-2 text-right text-gray-600 dark:text-gray-400">{{ cat.disabled }}</td>
                  <td class="px-3 py-2 text-right">
                    <NeButton
                      v-if="cat.enabled > 0"
                      kind="tertiary"
                      size="sm"
                      :disabled="isBulkDisabling"
                      @click="bulkDisableByClasstype(cat.classtype)"
                    >
                      {{ t('standalone.ips.disable_all') }}
                    </NeButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-4">
          <NeTextInput
            v-model.trim="searchFilter"
            :placeholder="t('standalone.ips.filter_events')"
            is-search
          />
          <NeDropdownFilter
            v-model="statusFilter"
            :clear-filter-label="t('ne_dropdown_filter.clear_filter')"
            :clear-search-label="t('ne_dropdown_filter.clear_search')"
            :label="t('standalone.ips.rule_status')"
            :open-menu-aria-label="t('ne_dropdown_filter.open_filter')"
            :options="statusFilterOptions"
            kind="radio"
            :no-options-label="t('ne_dropdown_filter.no_options')"
            :more-options-hidden-label="t('ne_dropdown_filter.more_options_hidden')"
          />
          <NeButton kind="tertiary" @click="clearFilters">
            {{ t('common.clear_filters') }}
          </NeButton>
        </div>
        <NeTable :aria-label="t('standalone.ips.rule_browser_tab')" card-breakpoint="xl">
          <NeTableHead>
            <NeTableHeadCell>{{ t('standalone.ips.table_id_description') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ips.description') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ips.rule_classtype') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ips.rule_action') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ips.rule_status') }}</NeTableHeadCell>
            <NeTableHeadCell></NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-if="filteredRules.length < 1">
              <NeTableCell colspan="6">
                <NeEmptyState
                  :description="t('common.try_changing_search_filters')"
                  :icon="faCircleInfo"
                  :title="t('standalone.ips.no_rules_found')"
                  class="bg-white dark:bg-gray-950"
                >
                  <NeButton kind="tertiary" @click="clearFilters">
                    {{ t('common.clear_filters') }}
                  </NeButton>
                </NeEmptyState>
              </NeTableCell>
            </NeTableRow>
            <NeTableRow v-for="rule in paginatedItems" v-else :key="`${rule.gid}-${rule.sid}`">
              <NeTableCell :data-label="t('standalone.ips.table_id_description')">
                <span class="font-mono text-sm">{{ rule.gid }}:{{ rule.sid }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ips.description')">
                {{ rule.description }}
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ips.rule_classtype')">
                {{ rule.classtype || '-' }}
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ips.rule_action')">
                <NeBadge
                  :text="rule.action"
                  :kind="rule.action === 'drop' ? 'error' : rule.action === 'alert' ? 'warning' : 'secondary'"
                />
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ips.rule_status')">
                <NeBadge
                  :text="rule.enabled ? t('common.enabled') : t('common.disabled')"
                  :kind="rule.enabled ? 'success' : 'warning'"
                />
              </NeTableCell>
              <NeTableCell :data-label="t('common.actions')">
                <NeButton
                  v-if="rule.enabled"
                  kind="tertiary"
                  size="sm"
                  @click="disableRule(rule)"
                >
                  {{ t('standalone.ips.disable_rule') }}
                </NeButton>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
          <template #paginator>
            <NePaginator
              :current-page="currentPage"
              :nav-pagination-label="t('ne_table.pagination')"
              :next-label="t('ne_table.go_to_next_page')"
              :page-size="pageSize"
              :page-size-label="t('ne_table.show')"
              :previous-label="t('ne_table.go_to_previous_page')"
              :range-of-total-label="t('ne_table.of')"
              :total-rows="filteredRules.length"
              @select-page-size="(size: number) => { pageSize = size }"
              @select-page="(page: number) => { currentPage = page }"
            />
          </template>
        </NeTable>
      </template>
      <NeEmptyState v-else :icon="faShield" :title="t('standalone.ips.no_rules_loaded')" />
    </template>
  </div>
  <IpsDisableRuleDrawer
    :rule="ruleToDisable"
    :visible="ruleToDisable != undefined"
    @close="ruleToDisable = undefined"
    @save="disabledRuleHandler()"
  />
</template>
