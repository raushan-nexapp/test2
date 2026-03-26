<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { NeBadge, NeSkeleton } from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faXmark, faFileLines, faChevronDown, faChevronRight, faCode } from '@fortawesome/free-solid-svg-icons'
import { ref } from 'vue'
import type { EventRecord } from '@/composables/useEventLogs'

const showRawLog = ref(false)
const showJsonView = ref(false)

defineProps<{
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
  <div class="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950">
    <!-- Header -->
    <div class="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
      <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
        {{ t('standalone.event_logs.detail.title') }}
        <span v-if="event" class="font-normal text-gray-500 dark:text-gray-400"> #{{ event.id }}</span>
      </h3>
      <button
        v-if="event"
        class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
        @click="emit('close')"
      >
        <FontAwesomeIcon :icon="faXmark" class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <!-- Empty state -->
    <div v-if="!event && !loading" class="flex flex-1 flex-col items-center justify-center gap-3 p-6">
      <FontAwesomeIcon :icon="faFileLines" class="h-10 w-10 text-gray-300 dark:text-gray-600" aria-hidden="true" />
      <p class="text-center text-sm text-gray-400 dark:text-gray-500">
        {{ t('standalone.event_logs.detail.empty_state') }}
      </p>
    </div>

    <!-- Loading skeleton -->
    <div v-else-if="loading" class="p-4">
      <NeSkeleton :lines="12" size="lg" />
    </div>

    <!-- Event details -->
    <div v-else-if="event" class="flex-1 overflow-y-auto p-4">
      <dl class="divide-y divide-gray-100 dark:divide-gray-800">
        <!-- Timestamp -->
        <div class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.timestamp') }}
          </dt>
          <dd class="mt-0.5 text-sm text-gray-900 dark:text-gray-100">
            {{ formatTimestamp(event.timestamp) }}
          </dd>
        </div>

        <!-- Category -->
        <div class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.category') }}
          </dt>
          <dd
            class="mt-0.5 cursor-pointer text-sm text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('category', event.category)"
          >
            {{ event.category }}
          </dd>
        </div>

        <!-- Subtype -->
        <div v-if="event.subtype" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.subtype') }}
          </dt>
          <dd class="mt-0.5 text-sm text-gray-900 dark:text-gray-100">
            {{ event.subtype }}
          </dd>
        </div>

        <!-- Severity -->
        <div class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.severity') }}
          </dt>
          <dd class="mt-0.5">
            <span class="cursor-pointer" @click="addFilter('severity', event.severity)">
              <NeBadge
                :kind="getSeverityBadgeKind(event.severity)"
                :text="capitalize(event.severity)"
                size="sm"
              />
            </span>
          </dd>
        </div>

        <!-- Source IP -->
        <div v-if="event.source_ip" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.source_ip') }}
          </dt>
          <dd
            class="mt-0.5 cursor-pointer text-sm text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('source_ip', event.source_ip)"
          >
            {{ event.source_ip }}<span v-if="event.source_port > 0">:{{ event.source_port }}</span>
          </dd>
        </div>

        <!-- Destination IP -->
        <div v-if="event.destination_ip" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.destination_ip') }}
          </dt>
          <dd
            class="mt-0.5 cursor-pointer text-sm text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('destination_ip', event.destination_ip)"
          >
            {{ event.destination_ip }}<span v-if="event.destination_port > 0">:{{ event.destination_port }}</span>
          </dd>
        </div>

        <!-- Protocol -->
        <div v-if="event.protocol" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.protocol') }}
          </dt>
          <dd
            class="mt-0.5 cursor-pointer text-sm text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('protocol', event.protocol)"
          >
            {{ event.protocol.toUpperCase() }}
          </dd>
        </div>

        <!-- Action -->
        <div v-if="event.action" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.action') }}
          </dt>
          <dd
            class="mt-0.5 cursor-pointer text-sm text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('action', event.action)"
          >
            {{ capitalize(event.action) }}
          </dd>
        </div>

        <!-- Interface -->
        <div v-if="event.interface" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.interface') }}
          </dt>
          <dd
            class="mt-0.5 cursor-pointer text-sm text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('interface', event.interface)"
          >
            {{ event.interface }}
          </dd>
        </div>

        <!-- Username -->
        <div v-if="event.username" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.username') }}
          </dt>
          <dd
            class="mt-0.5 cursor-pointer text-sm text-gray-900 transition-colors hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            @click="addFilter('username', event.username)"
          >
            {{ event.username }}
          </dd>
        </div>

        <!-- Policy ID -->
        <div v-if="event.policy_id" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.policy_id') }}
          </dt>
          <dd class="mt-0.5 text-sm text-gray-900 dark:text-gray-100">
            {{ event.policy_id }}
          </dd>
        </div>

        <!-- Bytes -->
        <div v-if="event.bytes > 0" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.bytes') }}
          </dt>
          <dd class="mt-0.5 text-sm text-gray-900 dark:text-gray-100">
            {{ formatBytes(event.bytes) }}
          </dd>
        </div>

        <!-- Log ID -->
        <div v-if="event.logid" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.logid') }}
          </dt>
          <dd class="mt-0.5 text-sm text-gray-900 dark:text-gray-100">
            {{ event.logid }}
          </dd>
        </div>

        <!-- Message -->
        <div v-if="event.message" class="py-2.5">
          <dt class="text-xs font-medium text-gray-400 dark:text-gray-500">
            {{ t('standalone.event_logs.detail.message') }}
          </dt>
          <dd class="mt-0.5 text-sm text-gray-900 dark:text-gray-100">
            {{ event.message }}
          </dd>
        </div>
      </dl>

      <!-- Full JSON View (collapsible) -->
      <div class="mt-4 border-t border-gray-200 pt-3 dark:border-gray-700">
        <button
          class="flex w-full items-center gap-2 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          @click="showJsonView = !showJsonView"
        >
          <FontAwesomeIcon :icon="showJsonView ? faChevronDown : faChevronRight" class="h-3 w-3" />
          <FontAwesomeIcon :icon="faCode" class="h-3 w-3" />
          {{ t('standalone.event_logs.detail.json_view') }}
        </button>
        <pre
          v-if="showJsonView"
          class="mt-2 max-h-64 overflow-auto rounded-md bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-800 dark:bg-gray-900 dark:text-gray-200"
          style="white-space: pre-wrap; word-break: break-all;"
        >{{ JSON.stringify(event, null, 2) }}</pre>
      </div>

      <!-- Raw Log (collapsible toggle) -->
      <div class="mt-3 border-t border-gray-200 pt-3 dark:border-gray-700">
        <button
          class="flex w-full items-center gap-2 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          @click="showRawLog = !showRawLog"
        >
          <FontAwesomeIcon :icon="showRawLog ? faChevronDown : faChevronRight" class="h-3 w-3" />
          {{ t('standalone.event_logs.detail.raw_log') }}
        </button>
        <pre
          v-if="showRawLog && event.raw_log"
          class="mt-2 max-h-48 overflow-auto rounded-md bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-800 dark:bg-gray-900 dark:text-gray-200"
          style="white-space: pre-wrap; word-break: break-all;"
        >{{ event.raw_log }}</pre>
        <p v-if="showRawLog && !event.raw_log" class="mt-2 text-xs italic text-gray-400 dark:text-gray-500">
          {{ t('standalone.event_logs.detail.no_raw_log') }}
        </p>
      </div>
    </div>
  </div>
</template>
