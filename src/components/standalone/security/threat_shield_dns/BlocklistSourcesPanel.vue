<!--
  Copyright (C) 2025 Nethesis S.r.l.
  SPDX-License-Identifier: GPL-3.0-or-later
-->

<script setup lang="ts">
import {
  NeBadge,
  NeButton,
  NeInlineNotification,
  NeTextInput,
  NeEmptyState,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { faCircleInfo, faCheck } from '@fortawesome/free-solid-svg-icons'
import BlocklistTable from '../threat_shield/BlocklistTable.vue'
import { useThreatShieldStore, type Blocklist } from '@/stores/standalone/threatShield'
import TsDisabledEmptyState from './TsDisabledEmptyState.vue'
import { ubusCall } from '@/lib/standalone/ubus'

const { t } = useI18n()
const tsStore = useThreatShieldStore()
const textFilter = ref('')
// show table skeleton only on first load
const firstLoadingListDnsBlocklists = ref(true)

// DNS Stats
const dnsStats = ref({
  running: false,
  blocked_domains: 0,
  active_sources: 0,
  last_update: '',
  recent_blocks: [] as string[]
})
const isUpdating = ref(false)
const updateError = ref('')

const filteredBlocklists = computed(() => {
  if (!textFilter.value) {
    return tsStore.dnsBlocklists
  }

  return tsStore.dnsBlocklists.filter((blocklist) => {
    return tsStore.searchStringInDnsBlocklist(blocklist, textFilter.value)
  })
})

async function fetchDnsStats() {
  try {
    const res = await ubusCall('ns.threatshield', 'dns-get-stats')
    dnsStats.value = res.data.data
  } catch {
    // stats are optional, don't block UI
  }
}

async function forceUpdateDns() {
  isUpdating.value = true
  updateError.value = ''
  try {
    await ubusCall('ns.threatshield', 'dns-force-update')
    await fetchDnsStats()
  } catch (err: any) {
    updateError.value = t(getAxiosErrorMessage(err))
  } finally {
    isUpdating.value = false
  }
}

function formatLastUpdate(iso: string): string {
  if (!iso) return t('standalone.threat_shield.never_updated')
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

onMounted(() => {
  loadData()
})

async function loadData() {
  try {
    await tsStore.listDnsBlocklist()
    await fetchDnsStats()
  } finally {
    firstLoadingListDnsBlocklists.value = false
  }
}

async function toggleBlocklist(blocklist: Blocklist) {
  try {
    await tsStore.editDnsBlocklist(blocklist.name, blocklist.enabled)
    tsStore.listDnsBlocklist()
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (err: unknown) {
    // exception already handled in threat shield store
  }
}

function clearFilter() {
  textFilter.value = ''
}
</script>

<template>
  <div>
    <div class="mb-8">
      <div class="flex flex-col items-start justify-between gap-6 xl:flex-row">
        <div class="max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
          <p>
            {{ t('standalone.threat_shield_dns.blocklist_sources_description') }}
          </p>
          <div v-if="tsStore.isEnterprise" class="mt-2 flex flex-row gap-x-2">
            <FontAwesomeIcon
              :icon="faCircleInfo"
              class="h-4 w-4 text-indigo-500 dark:text-indigo-300"
            />
            <p>
              {{ t('standalone.threat_shield_dns.blocklist_subscription_description') }}
            </p>
          </div>
        </div>
        <NeBadge
          v-if="tsStore.dnsSettings?.enabled"
          :icon="faCheck"
          :text="t('standalone.threat_shield_dns.threat_shield_dns_enabled')"
          kind="success"
        />
      </div>
    </div>
    <div class="space-y-6">
      <!-- dns-list-blocklist error notification -->
      <NeInlineNotification
        v-if="tsStore.errorListDnsBlocklists"
        kind="error"
        :title="t('error.cannot_retrieve_blocklists')"
        :description="tsStore.errorListDnsBlocklists"
        class="mb-5"
      >
        <template v-if="tsStore.errorListDnsBlocklistsDetails" #details>
          {{ tsStore.errorListDnsBlocklistsDetails }}
        </template>
      </NeInlineNotification>
      <!-- dns-edit-blocklist error notification -->
      <NeInlineNotification
        v-if="tsStore.errorEditDnsBlocklist"
        kind="error"
        :title="t('error.cannot_edit_blocklist')"
        :description="tsStore.errorEditDnsBlocklist"
        class="mb-5"
      >
        <template v-if="tsStore.errorEditDnsBlocklistDetails" #details>
          {{ tsStore.errorEditDnsBlocklistDetails }}
        </template>
      </NeInlineNotification>
      <template v-else>
        <!-- threat shield is disabled -->
        <TsDisabledEmptyState
          v-if="!tsStore.loadingListDnsSettings && !tsStore.dnsSettings?.enabled"
        />
        <template v-else>
          <!-- DNS Stats bar -->
          <div class="flex flex-wrap items-center gap-4">
            <NeBadge
              :text="`${t('standalone.threat_shield_dns.service_status')}: ${dnsStats.running ? t('common.running') : t('common.stopped')}`"
              :kind="dnsStats.running ? 'success' : 'error'"
            />
            <NeBadge
              :text="`${t('standalone.threat_shield_dns.blocked_domains')}: ${dnsStats.blocked_domains.toLocaleString()}`"
              kind="error"
            />
            <NeBadge
              :text="`${t('standalone.threat_shield_dns.active_sources_count')}: ${dnsStats.active_sources}`"
              kind="success"
            />
            <NeBadge
              :text="`${t('standalone.threat_shield.last_updated')}: ${formatLastUpdate(dnsStats.last_update)}`"
              kind="secondary"
            />
            <NeButton
              kind="secondary"
              size="sm"
              :disabled="isUpdating"
              :loading="isUpdating"
              @click="forceUpdateDns"
            >
              {{ t('standalone.threat_shield_dns.update_blocklists') }}
            </NeButton>
          </div>
          <!-- Force update error -->
          <NeInlineNotification
            v-if="updateError"
            kind="error"
            :title="t('standalone.threat_shield.force_update_error')"
            :description="updateError"
            class="my-2"
          />
          <NeTextInput
            v-model.trim="textFilter"
            :placeholder="t('standalone.threat_shield.filter_blocklists')"
            is-search
            :disabled="firstLoadingListDnsBlocklists || tsStore.loadingListDnsSettings"
            class="max-w-xs sm:max-w-sm"
          />
          <!-- empty state -->
          <NeEmptyState
            v-if="!tsStore.dnsBlocklists.length && !tsStore.loadingListDnsBlocklists"
            :title="t('standalone.threat_shield_dns.no_blocklists')"
            :icon="['fas', 'circle-info']"
            class="mt-4"
          />
          <!-- no blocklists matching filter -->
          <NeEmptyState
            v-else-if="!filteredBlocklists.length && !tsStore.loadingListDnsBlocklists"
            :title="t('standalone.threat_shield_dns.no_blocklists_found')"
            :description="t('common.try_changing_search_filters')"
            :icon="['fas', 'circle-info']"
            class="mt-4"
          >
            <NeButton kind="tertiary" @click="clearFilter">
              {{ t('common.clear_filter') }}
            </NeButton>
          </NeEmptyState>
          <!-- blocklists table -->
          <BlocklistTable
            v-else
            :blocklists="filteredBlocklists"
            :disable-toggles="tsStore.loadingEditDnsBlocklist"
            kind="dns"
            :loading="firstLoadingListDnsBlocklists || tsStore.loadingListDnsSettings"
            @toggle-blocklist="toggleBlocklist"
          />
        </template>
      </template>
    </div>
  </div>
</template>
