<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { NeSideDrawer, NeBadge, NeSkeleton } from '@nethesis/vue-components'
import type { EventRecord } from '@/composables/useEventLogs'

const props = defineProps<{
  isShown: boolean
  event: EventRecord | null
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'add-filter', field: string, value: string): void
}>()

function addFilter(field: string, value: string) {
  if (value) emit('add-filter', field, value)
}

const { t } = useI18n()

// Severity badge kind mapping (same as table)
type BadgeKind = 'primary' | 'secondary' | 'tertiary' | 'error' | 'warning' | 'success' | 'info' | 'custom'

function getSeverityBadgeKind(severity: string): BadgeKind {
  switch (severity) {
    case 'emergency':
    case 'alert':
    case 'critical':
    case 'error':
      return 'error'
    case 'warning':
      return 'warning'
    case 'notification':
      return 'primary'
    case 'information':
    case 'debug':
    default:
      return 'secondary'
  }
}

function capitalize(str: string): string {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1)
}

function formatTimestamp(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString()
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0'
  return bytes.toLocaleString()
}
</script>

<template>
  <NeSideDrawer
    :is-shown="isShown"
    :title="t('standalone.event_logs.detail.title') + (event ? ' #' + event.id : '')"
    :close-aria-label="t('common.shell.close_side_drawer')"
    @close="emit('close')"
  >
    <!-- Loading skeleton -->
    <template v-if="loading">
      <NeSkeleton :lines="12" size="lg" />
    </template>

    <!-- Event details -->
    <template v-else-if="event">
      <dl class="divide-y divide-gray-200 dark:divide-gray-700">
        <!-- Timestamp -->
        <div class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.timestamp') }}
          </dt>
          <dd class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0">
            {{ formatTimestamp(event.timestamp) }}
          </dd>
        </div>

        <!-- Category -->
        <div class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.category') }}
          </dt>
          <dd
            class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0 cursor-pointer hover:text-primary-500 dark:hover:text-primary-400 transition-colors"
            @click="addFilter('category', event.category)"
          >
            {{ event.category }}
          </dd>
        </div>

        <!-- Subtype (only if non-empty) -->
        <div v-if="event.subtype" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.subtype') }}
          </dt>
          <dd class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0">
            {{ event.subtype }}
          </dd>
        </div>

        <!-- Severity -->
        <div class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.severity') }}
          </dt>
          <dd class="mt-1 text-sm sm:col-span-2 sm:mt-0">
            <span
              class="cursor-pointer"
              @click="addFilter('severity', event.severity)"
            >
              <NeBadge
                :kind="getSeverityBadgeKind(event.severity)"
                :text="capitalize(event.severity)"
                size="sm"
              />
            </span>
          </dd>
        </div>

        <!-- Source IP (only if non-empty) -->
        <div v-if="event.source_ip" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.source_ip') }}
          </dt>
          <dd
            class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0 cursor-pointer hover:text-primary-500 dark:hover:text-primary-400 transition-colors"
            @click="addFilter('source_ip', event.source_ip)"
          >
            {{ event.source_ip }}<span v-if="event.source_port > 0">:{{ event.source_port }}</span>
          </dd>
        </div>

        <!-- Destination IP (only if non-empty) -->
        <div v-if="event.destination_ip" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.destination_ip') }}
          </dt>
          <dd
            class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0 cursor-pointer hover:text-primary-500 dark:hover:text-primary-400 transition-colors"
            @click="addFilter('destination_ip', event.destination_ip)"
          >
            {{ event.destination_ip }}<span v-if="event.destination_port > 0">:{{ event.destination_port }}</span>
          </dd>
        </div>

        <!-- Protocol (only if non-empty) -->
        <div v-if="event.protocol" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.protocol') }}
          </dt>
          <dd
            class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0 cursor-pointer hover:text-primary-500 dark:hover:text-primary-400 transition-colors"
            @click="addFilter('protocol', event.protocol)"
          >
            {{ event.protocol.toUpperCase() }}
          </dd>
        </div>

        <!-- Action (only if non-empty) -->
        <div v-if="event.action" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.action') }}
          </dt>
          <dd
            class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0 cursor-pointer hover:text-primary-500 dark:hover:text-primary-400 transition-colors"
            @click="addFilter('action', event.action)"
          >
            {{ capitalize(event.action) }}
          </dd>
        </div>

        <!-- Interface (only if non-empty) -->
        <div v-if="event.interface" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.interface') }}
          </dt>
          <dd
            class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0 cursor-pointer hover:text-primary-500 dark:hover:text-primary-400 transition-colors"
            @click="addFilter('interface', event.interface)"
          >
            {{ event.interface }}
          </dd>
        </div>

        <!-- Username (only if non-empty) -->
        <div v-if="event.username" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.username') }}
          </dt>
          <dd
            class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0 cursor-pointer hover:text-primary-500 dark:hover:text-primary-400 transition-colors"
            @click="addFilter('username', event.username)"
          >
            {{ event.username }}
          </dd>
        </div>

        <!-- Policy ID (only if non-empty) -->
        <div v-if="event.policy_id" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.policy_id') }}
          </dt>
          <dd class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0">
            {{ event.policy_id }}
          </dd>
        </div>

        <!-- Bytes (only if > 0) -->
        <div v-if="event.bytes > 0" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.bytes') }}
          </dt>
          <dd class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0">
            {{ formatBytes(event.bytes) }}
          </dd>
        </div>

        <!-- Log ID (only if non-empty) -->
        <div v-if="event.logid" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.logid') }}
          </dt>
          <dd class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0">
            {{ event.logid }}
          </dd>
        </div>

        <!-- Message -->
        <div v-if="event.message" class="py-3 sm:grid sm:grid-cols-3 sm:gap-4">
          <dt class="text-sm font-medium text-gray-500 dark:text-gray-400">
            {{ t('standalone.event_logs.detail.message') }}
          </dt>
          <dd class="mt-1 text-sm text-gray-900 dark:text-gray-100 sm:col-span-2 sm:mt-0">
            {{ event.message }}
          </dd>
        </div>
      </dl>

      <!-- Raw Log section -->
      <div class="mt-6 border-t border-gray-200 pt-4 dark:border-gray-700">
        <h4 class="mb-2 text-sm font-medium text-gray-500 dark:text-gray-400">
          {{ t('standalone.event_logs.detail.raw_log') }}
        </h4>
        <pre
          v-if="event.raw_log"
          class="rounded bg-gray-100 p-3 text-xs font-mono overflow-x-auto whitespace-pre-wrap break-all text-gray-900 dark:bg-gray-800 dark:text-gray-100"
        >{{ event.raw_log }}</pre>
        <p v-else class="text-sm text-gray-400 dark:text-gray-500 italic">
          {{ t('standalone.event_logs.detail.no_raw_log') }}
        </p>
      </div>
    </template>
  </NeSideDrawer>
</template>
