<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
  NeHeading,
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeModal
} from '@nethesis/vue-components'
import { onMounted, ref, nextTick, computed } from 'vue'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import * as Toast from '@/lib/tost'

import DeletePolicyModal from '@/components/standalone/application_aware_routing/application_aware_routing_delete.vue'
import PolicyDrawer from '@/components/standalone/application_aware_routing/application_aware_routing_drawer.vue'

export interface SteeringPolicy {
  name: string
  enabled: string
  priority: string
  strategy: string
  action?: string
  breakout_wan?: string
  src_ip?: string
  dst_ip?: string
  src_port?: string
  dst_port?: string
  protocol?: string
  dpi_app?: string
  dpi_category?: string
  traffic_class?: string
  dscp_match?: string
  dscp_mark?: string
  path_monitor?: string
  tier_id?: string
  path_preference: string[]
  min_trust_level?: string
  duplicate?: string
  fec?: string
  hold_down_time?: string
  link_cost_factor?: string
  sla_latency_max?: string
  sla_jitter_max?: string
  sla_loss_max?: string
  sla_mos_min?: string
  stats?: Record<string, any>
}

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listSteeringPolicies, getBreakoutStatus, setDefaultPolicy } = useNsBonding()

const loading = ref(true)
const policies = ref<SteeringPolicy[]>([])
const selectedPolicy = ref<SteeringPolicy | null>(null)
const showDrawer = ref(false)
const showDeleteModal = ref(false)
const showPolicyToggleConfirm = ref(false)
const selectedPolicyName = ref<string | null>(null)

const error = ref({
  notificationTitle: '',
  notificationDescription: ''
})

// Internet Breakout
const breakoutStatus = ref<{
  enabled: boolean
  mode: string
  default_policy: string
  default_policy_strategy?: string
  tunnel_rules: number
  breakout_rules: number
} | null>(null)

const selectedStrategy = ref('load-balance')

function breakoutModeLabel(mode: string): string {
  switch (mode) {
    case 'centralized': return 'Centralized'
    case 'local': return 'Local Breakout'
    case 'split': return 'Split (Per-Rule)'
    default: return 'Disabled'
  }
}

function actionBadgeKind(action: string) {
  return action === 'breakout' ? 'warning' as const : 'primary' as const
}

function actionLabel(action: string): string {
  return action === 'breakout' ? 'Direct' : 'Tunnel'
}

function confirmToggleDefaultPolicy() {
  showPolicyToggleConfirm.value = true
}

async function toggleDefaultPolicy() {
  showPolicyToggleConfirm.value = false
  const newPolicy = breakoutStatus.value?.default_policy === 'tunnel' ? 'breakout' : 'tunnel'
  try {
    await setDefaultPolicy(newPolicy, selectedStrategy.value)
    notificationsStore.createNotification({ title: Toast.Saved, kind: 'success' })
    await fetchBreakoutStatus()
  } catch {
    // ignore
  }
}

async function updateStrategy(strategy: string) {
  selectedStrategy.value = strategy
  const currentPolicy = breakoutStatus.value?.default_policy || 'breakout'
  try {
    await setDefaultPolicy(currentPolicy, strategy)
    notificationsStore.createNotification({ title: Toast.Saved, kind: 'success' })
    await fetchBreakoutStatus()
  } catch {
    // ignore
  }
}

async function fetchBreakoutStatus() {
  try {
    const res = await getBreakoutStatus()
    if (res?.result) {
      breakoutStatus.value = res.result
      if (res.result.default_policy_strategy) {
        selectedStrategy.value = res.result.default_policy_strategy
      }
    }
  } catch {
    // non-critical
  }
}

// Strategy badge config
function strategyBadgeKind(strategy: string) {
  switch (strategy) {
    case 'manual': return 'secondary' as const
    case 'priority': return 'primary' as const
    case 'best-quality': return 'success' as const
    case 'lowest-cost': return 'warning' as const
    case 'load-balance': return 'info' as const
    case 'bonded': return 'error' as const
    default: return 'secondary' as const
  }
}

function strategyLabel(strategy: string): string {
  switch (strategy) {
    case 'manual': return 'Manual'
    case 'priority': return 'Priority'
    case 'best-quality': return 'Best Quality'
    case 'lowest-cost': return 'Lowest Cost'
    case 'load-balance': return 'Load Balance'
    case 'bonded': return 'Bonded'
    default: return strategy || '--'
  }
}

// Build a concise match summary for each policy
function matchSummary(policy: SteeringPolicy): string {
  const parts: string[] = []
  if (policy.protocol) parts.push(policy.protocol.toUpperCase())
  if (policy.dst_ip) parts.push(`dst:${policy.dst_ip}`)
  if (policy.src_ip) parts.push(`src:${policy.src_ip}`)
  if (policy.dst_port) parts.push(`port:${policy.dst_port}`)
  if (policy.dpi_app) parts.push(policy.dpi_app)
  if (policy.dpi_category) parts.push(`cat:${policy.dpi_category}`)
  return parts.length > 0 ? parts.join(', ') : 'All traffic'
}

function openDrawer(policy: SteeringPolicy | null) {
  selectedPolicy.value = policy
  showDrawer.value = true
}

async function openDeleteModal(policyName: string) {
  selectedPolicyName.value = policyName
  await nextTick()
  showDeleteModal.value = true
}

function closeModalsAndDrawers() {
  selectedPolicy.value = null
  showDrawer.value = false
  showDeleteModal.value = false
}

const sortedPolicies = computed(() => {
  return [...policies.value].sort((a, b) => Number(a.priority) - Number(b.priority))
})

onMounted(() => {
  fetchPolicies()
  fetchBreakoutStatus()
})

const fetchPolicies = async () => {
  try {
    loading.value = true
    error.value = { notificationTitle: '', notificationDescription: '' }

    const res = await listSteeringPolicies()

    if (res?.error) {
      error.value = {
        notificationTitle: 'Error',
        notificationDescription:
          typeof res.error === 'string' ? res.error : 'Failed to load steering policies.'
      }
    } else {
      const data = res?.result ?? []
      // Normalize legacy sdwan_rule sections (defense in depth — backend also normalizes)
      policies.value = Array.isArray(data)
        ? data.map((p: any) => ({
            ...p,
            enabled: p.enabled ?? '1',
            priority: p.priority || '100',
            strategy: p.strategy || 'manual',
            action: p.action || 'tunnel',
            path_preference: Array.isArray(p.path_preference) ? p.path_preference : []
          })) as SteeringPolicy[]
        : []
    }
  } catch (err: any) {
    error.value = {
      notificationTitle: 'Error',
      notificationDescription: err?.message || 'Failed to load steering policies.'
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- Header -->
    <div>
      <NeHeading tag="h3" class="mb-2">
        {{ t('Application Aware Routing') }}
      </NeHeading>
      <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
        Steering policies direct traffic through preferred paths based on application type,
        source/destination, or protocol. Policies are matched in priority order (lowest number first).
      </p>
    </div>

    <!-- Internet Breakout Status Panel -->
    <div
      v-if="breakoutStatus"
      class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-4">
          <div>
            <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Internet Breakout</h4>
            <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <span>Default:</span>
              <NeBadge
                size="sm"
                :kind="breakoutStatus.default_policy === 'tunnel' ? 'primary' : 'warning'"
                :text="breakoutStatus.default_policy === 'tunnel' ? 'Tunnel' : 'Direct'"
              />
              <span v-if="breakoutStatus.mode !== 'none'" class="text-gray-300 dark:text-gray-600">|</span>
              <span v-if="breakoutStatus.mode !== 'none'">
                {{ breakoutModeLabel(breakoutStatus.mode) }}
              </span>
              <span class="text-gray-300 dark:text-gray-600">|</span>
              <span>{{ breakoutStatus.tunnel_rules }} tunnel, {{ breakoutStatus.breakout_rules }} direct</span>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <div v-if="breakoutStatus.default_policy === 'breakout'" class="flex items-center gap-2">
            <span class="text-xs text-gray-500 dark:text-gray-400">Strategy:</span>
            <select
              :value="selectedStrategy"
              @change="updateStrategy(($event.target as HTMLSelectElement).value)"
              class="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
            >
              <option value="load-balance">Load Balance</option>
              <option value="best-quality">Best Quality</option>
              <option value="lowest-cost">Lowest Cost</option>
              <option value="priority">Priority</option>
              <option value="manual">Manual</option>
            </select>
          </div>
          <NeButton size="sm" kind="secondary" @click="confirmToggleDefaultPolicy">
            Switch to {{ breakoutStatus.default_policy === 'tunnel' ? 'Direct' : 'Tunnel' }}
          </NeButton>
        </div>
      </div>
    </div>

    <!-- Error -->
    <NeInlineNotification
      v-if="error.notificationTitle"
      kind="error"
      :title="error.notificationTitle"
      :description="error.notificationDescription"
    />

    <!-- Loading -->
    <NeSkeleton v-if="loading" :lines="6" size="lg" />

    <!-- Content -->
    <template v-else>
      <!-- Add button -->
      <div>
        <NeButton kind="primary" @click="openDrawer(null)">
          <template #prefix>
            <font-awesome-icon
              :icon="['fas', 'circle-plus']"
              class="h-4 w-4"
              aria-hidden="true"
            />
          </template>
          {{ t('Add Policy') }}
        </NeButton>
      </div>

      <!-- Empty state -->
      <div
        v-if="sortedPolicies.length === 0"
        class="rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center dark:border-gray-600 dark:bg-gray-900"
      >
        <font-awesome-icon
          :icon="['fas', 'route']"
          class="mx-auto mb-3 h-8 w-8 text-gray-300 dark:text-gray-600"
        />
        <p class="text-sm font-medium text-gray-500 dark:text-gray-400">
          No steering policies configured
        </p>
        <p class="mt-1 text-xs text-gray-400 dark:text-gray-500">
          Create a policy to start directing traffic through preferred paths.
        </p>
      </div>

      <!-- Policy table -->
      <NeTable v-else cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>Name</NeTableHeadCell>
          <NeTableHeadCell>Match</NeTableHeadCell>
          <NeTableHeadCell>Strategy</NeTableHeadCell>
          <NeTableHeadCell>Action</NeTableHeadCell>
          <NeTableHeadCell>Status</NeTableHeadCell>
          <NeTableHeadCell></NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="policy in sortedPolicies" :key="policy.name">
            <!-- Priority -->
            <NeTableCell>
              <span class="font-mono text-xs font-semibold text-gray-500 dark:text-gray-400">
                {{ policy.priority }}
              </span>
            </NeTableCell>

            <!-- Name -->
            <NeTableCell>
              <span class="font-medium text-gray-900 dark:text-gray-100">
                {{ policy.name }}
              </span>
            </NeTableCell>

            <!-- Match summary -->
            <NeTableCell>
              <span class="text-xs text-gray-500 dark:text-gray-400">
                {{ matchSummary(policy) }}
              </span>
            </NeTableCell>

            <!-- Strategy -->
            <NeTableCell>
              <NeBadge
                size="sm"
                :kind="strategyBadgeKind(policy.strategy)"
                :text="strategyLabel(policy.strategy)"
              />
            </NeTableCell>

            <!-- Action -->
            <NeTableCell>
              <div class="flex items-center gap-1.5">
                <NeBadge
                  size="sm"
                  :kind="actionBadgeKind(policy.action || 'tunnel')"
                  :text="actionLabel(policy.action || 'tunnel')"
                />
                <span v-if="policy.breakout_wan" class="text-xs text-gray-400">
                  via {{ policy.breakout_wan }}
                </span>
              </div>
            </NeTableCell>

            <!-- Enabled -->
            <NeTableCell>
              <NeBadge
                size="sm"
                :kind="
                  policy.enabled === '1' || policy.enabled === 'true' ? 'success' : 'secondary'
                "
                :text="policy.enabled === '1' || policy.enabled === 'true' ? 'Active' : 'Inactive'"
              />
            </NeTableCell>

            <!-- Actions -->
            <NeTableCell>
              <div class="flex justify-end gap-2">
                <NeButton kind="tertiary" size="sm" @click="openDrawer(policy)">
                  <font-awesome-icon
                    :icon="['fas', 'pen-to-square']"
                    class="h-3.5 w-3.5"
                  />
                </NeButton>

                <NeButton kind="tertiary" size="sm" @click="openDeleteModal(policy.name)">
                  <font-awesome-icon
                    :icon="['fas', 'trash']"
                    class="h-3.5 w-3.5 text-red-500 dark:text-red-400"
                  />
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </template>
  </div>

  <NeModal
    :visible="showPolicyToggleConfirm"
    kind="warning"
    :title="'Switch Default Policy to ' + (breakoutStatus?.default_policy === 'tunnel' ? 'Direct' : 'Tunnel')"
    primaryLabel="Confirm"
    :close-aria-label="t('common.close')"
    @primaryClick="toggleDefaultPolicy()"
    @close="showPolicyToggleConfirm = false"
  >
    <template v-if="breakoutStatus?.default_policy === 'tunnel'">
      This will route <strong>all unmatched traffic</strong> directly to the internet, bypassing the SD-WAN tunnel.
      Only traffic matching specific tunnel policies will continue through the overlay.
    </template>
    <template v-else>
      This will route <strong>all unmatched traffic</strong> through the SD-WAN tunnel.
      Only traffic matching specific breakout policies will use direct internet.
    </template>
  </NeModal>

  <DeletePolicyModal
    :visible="showDeleteModal"
    :itemToDelete="selectedPolicyName"
    @close="showDeleteModal = false"
    @policy-deleted="fetchPolicies"
  />

  <PolicyDrawer
    :is-shown="showDrawer"
    :item-to-edit="selectedPolicy"
    @close="closeModalsAndDrawers"
    @policy-saved="fetchPolicies"
  />
</template>
