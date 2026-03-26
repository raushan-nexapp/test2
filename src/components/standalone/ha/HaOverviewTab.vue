<!-- Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved. -->
<script setup lang="ts">
import { NeBadge, NeButton, NeDropdown, NeSkeleton } from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import {
  faSync,
  faStop,
  faPlay,
  faTrash,
  faCircleInfo,
  faArrowUpRightFromSquare,
  faChevronDown
} from '@fortawesome/free-solid-svg-icons'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'

interface Props {
  status: Record<string, any>
  actionLoading: boolean
  isServiceStopped: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'force-sync': []
  'stop-service': []
  'enable-service': []
  reset: []
  refresh: []
}>()

const { t } = useI18n()

const s = computed(() => props.status)

// -- Service card
const isServiceActive = computed(() => s.value.status === 'enabled')
const serviceBadgeKind = computed(() => (isServiceActive.value ? 'success' : 'error'))
const serviceBadgeLabel = computed(() => (isServiceActive.value ? 'Enabled' : 'Disabled'))

// -- Primary node card
const primaryRole = computed(() => {
  const r = s.value.role
  return r === 'master' ? 'Master' : r === 'backup' ? 'Backup' : 'Unknown'
})
const primaryRoleBadgeKind = computed(() =>
  s.value.role === 'master' ? 'success' : s.value.role === 'backup' ? 'info' : 'secondary'
)
const primaryStatusBadgeKind = computed(() => (isServiceActive.value ? 'success' : 'error'))
const primaryStatusBadgeLabel = computed(() => (isServiceActive.value ? 'Enabled' : 'Disabled'))

// -- Secondary node card
const secondaryRole = computed(() => {
  const st = s.value.state
  return st === 'master' ? 'Master' : st === 'backup' ? 'Backup' : 'Offline'
})
const secondaryRoleBadgeKind = computed(() => {
  switch (s.value.state) {
    case 'master':
      return 'success'
    case 'backup':
      return 'info'
    default:
      return 'error'
  }
})
const secondaryStatusBadgeKind = computed(() =>
  s.value.state === 'master' || s.value.state === 'backup' ? 'success' : 'error'
)
const secondaryStatusBadgeLabel = computed(() =>
  s.value.state === 'master' || s.value.state === 'backup' ? 'Enabled' : 'Disabled'
)

// -- Synchronization card
const syncStatusRaw = computed(() =>
  (s.value.last_sync_status || '').toLowerCase().replace(/ /g, '_')
)
const syncBadgeKind = computed(() => {
  switch (syncStatusRaw.value) {
    case 'up_to_date':
    case 'successful':
      return 'success'
    case 'ssh_connection_failed':
    case 'rsync_detection_failed':
    case 'rsync_transfer_failed':
      return 'error'
    default:
      return 'secondary'
  }
})
const syncBadgeLabel = computed(() => {
  switch (syncStatusRaw.value) {
    case 'up_to_date':
      return 'Up to Date'
    case 'successful':
      return 'Successful'
    case 'ssh_connection_failed':
      return 'SSH Failed'
    case 'rsync_detection_failed':
      return 'Rsync Detection Failed'
    case 'rsync_transfer_failed':
      return 'Rsync Transfer Failed'
    default:
      return s.value.last_sync_status || 'Unknown'
  }
})
const lastSyncFormatted = computed(() => {
  const ts = s.value.last_sync_time
  if (!ts || ts === 0) return 'Never'
  return new Date(ts * 1000).toLocaleString()
})

// -- Actions dropdown items
const actionItems = computed(() => {
  const items = []
  if (props.isServiceStopped) {
    items.push({
      id: 'start',
      label: 'Start service',
      icon: faPlay,
      action: () => emit('enable-service')
    })
  } else {
    items.push({
      id: 'stop',
      label: 'Stop service',
      icon: faStop,
      action: () => emit('stop-service')
    })
  }
  items.push({
    id: 'reset',
    label: 'Reset configuration',
    icon: faTrash,
    danger: true,
    action: () => emit('reset')
  })
  return items
})
</script>

<template>
  <div class="space-y-6">
    <!-- Description + action buttons -->
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <p class="max-w-2xl text-sm text-gray-500 dark:text-gray-400">
        View the current status of the high availability cluster, including node roles, service
        states, and synchronization. Config/admin changes are available only on the primary node.
      </p>

      <!-- Action buttons -->
      <div class="flex shrink-0 items-center gap-2">
        <NeDropdown :items="actionItems" :align-to-right="true">
          <template #button>
            <NeButton kind="secondary" size="md">
              Actions
              <template #suffix>
                <FontAwesomeIcon :icon="faChevronDown" class="h-3 w-3" />
              </template>
            </NeButton>
          </template>
        </NeDropdown>
        <NeButton kind="primary" size="md" @click="emit('force-sync')">
          <template #prefix>
            <FontAwesomeIcon :icon="faSync" />
          </template>
          Force sync
        </NeButton>
      </div>
    </div>

    <!-- Status cards -->
    <template v-if="actionLoading">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div
          v-for="i in 4"
          :key="i"
          class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        >
          <NeSkeleton class="mb-3 h-4 w-32" />
          <NeSkeleton class="mb-2 h-5 w-24" />
          <NeSkeleton class="h-5 w-20" />
        </div>
      </div>
    </template>
    <template v-else>
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <!-- High availability service -->
        <div
          class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="mb-3 flex items-center justify-between">
            <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
              High availability service
            </p>
            <div class="flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
              <FontAwesomeIcon :icon="faCircleInfo" class="h-3.5 w-3.5" />
              <FontAwesomeIcon :icon="faArrowUpRightFromSquare" class="h-3.5 w-3.5" />
            </div>
          </div>
          <div class="flex items-center justify-between text-sm">
            <span class="text-gray-500 dark:text-gray-400">Status</span>
            <NeBadge :kind="serviceBadgeKind" :text="serviceBadgeLabel" />
          </div>
        </div>

        <!-- Primary node (this unit) -->
        <div
          class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="mb-3 flex items-center justify-between">
            <p class="text-sm font-medium text-gray-700 dark:text-gray-300">
              Primary node (this unit)
            </p>
            <div class="flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
              <FontAwesomeIcon :icon="faCircleInfo" class="h-3.5 w-3.5" />
              <FontAwesomeIcon :icon="faArrowUpRightFromSquare" class="h-3.5 w-3.5" />
            </div>
          </div>
          <div class="space-y-2">
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-500 dark:text-gray-400">Role</span>
              <NeBadge :kind="primaryRoleBadgeKind" :text="primaryRole" />
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-500 dark:text-gray-400">Status</span>
              <NeBadge :kind="primaryStatusBadgeKind" :text="primaryStatusBadgeLabel" />
            </div>
          </div>
        </div>

        <!-- Secondary node -->
        <div
          class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="mb-3 flex items-center justify-between">
            <p class="text-sm font-medium text-gray-700 dark:text-gray-300">Secondary node</p>
            <div class="flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
              <FontAwesomeIcon :icon="faCircleInfo" class="h-3.5 w-3.5" />
              <FontAwesomeIcon :icon="faArrowUpRightFromSquare" class="h-3.5 w-3.5" />
            </div>
          </div>
          <div class="space-y-2">
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-500 dark:text-gray-400">Role</span>
              <NeBadge :kind="secondaryRoleBadgeKind" :text="secondaryRole" />
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-500 dark:text-gray-400">Status</span>
              <NeBadge :kind="secondaryStatusBadgeKind" :text="secondaryStatusBadgeLabel" />
            </div>
          </div>
        </div>

        <!-- Synchronization -->
        <div
          class="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="mb-3 flex items-center justify-between">
            <p class="text-sm font-medium text-gray-700 dark:text-gray-300">Synchronization</p>
            <div class="flex items-center gap-1.5 text-gray-400 dark:text-gray-500">
              <FontAwesomeIcon :icon="faCircleInfo" class="h-3.5 w-3.5" />
              <FontAwesomeIcon :icon="faArrowUpRightFromSquare" class="h-3.5 w-3.5" />
            </div>
          </div>
          <div class="space-y-2">
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-500 dark:text-gray-400">Status</span>
              <NeBadge :kind="syncBadgeKind" :text="syncBadgeLabel" />
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-500 dark:text-gray-400">Last synced</span>
              <span class="text-xs text-gray-600 dark:text-gray-400">{{ lastSyncFormatted }}</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
