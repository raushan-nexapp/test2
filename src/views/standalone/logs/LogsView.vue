<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'

// Lightweight views - load eagerly
import EventLogsView from './EventLogsView.vue'
import Log from './Log.vue'
import Syslog from './Syslog.vue'
import SDWanAgentLog from './SDWanAgentLog.vue'

// Heavy views (Chart.js) - lazy load on demand
const EventDashboard = defineAsyncComponent(
  () => import('@/components/standalone/event_logs/EventDashboard.vue')
)
const EventLogSettings = defineAsyncComponent(
  () => import('@/components/standalone/event_logs/EventLogSettings.vue')
)
const TrafficReport = defineAsyncComponent(
  () => import('@/components/standalone/event_logs/TrafficReport.vue')
)
const SecurityReport = defineAsyncComponent(
  () => import('@/components/standalone/event_logs/SecurityReport.vue')
)

const route = useRoute()

// Current view slug from route param (e.g., 'forward-traffic', 'dashboard', 'settings')
const currentView = computed(() => (route.params.view as string) || '')

// URL slug → API category key mapping
const CATEGORY_MAP: Record<string, string> = {
  '': 'all',
  'all-events': 'all',
  'forward-traffic': 'traffic.forward',
  'local-traffic': 'traffic.local',
  'system-events': 'events.system',
  'admin-events': 'events.admin',
  'intrusion-prevention': 'security.ips',
  'malware-protection': 'security.malware',
  'web-filter': 'security.webfilter',
  'app-control': 'security.appcontrol',
  'dns-query': 'dns.query'
}

// Special view slugs that are NOT event categories
// 'threat-score' merged into 'security-report'
const SPECIAL_VIEWS = ['dashboard', 'threat-score', 'traffic-report', 'security-report', 'system-logs', 'sdwan-agent', 'syslog', 'settings']

const isEventView = computed(() => !SPECIAL_VIEWS.includes(currentView.value))
const categoryKey = computed(() => CATEGORY_MAP[currentView.value] || 'all')
</script>

<template>
  <div>
    <EventLogsView v-if="isEventView" :category="categoryKey" />
    <EventDashboard v-else-if="currentView === 'dashboard'" />
    <!-- threat-score now redirects to SecurityReport (merged) -->
    <SecurityReport v-else-if="currentView === 'threat-score' || currentView === 'security-report'" />
    <TrafficReport v-else-if="currentView === 'traffic-report'" />
    <Log v-else-if="currentView === 'system-logs'" />
    <SDWanAgentLog v-else-if="currentView === 'sdwan-agent'" />
    <Syslog v-else-if="currentView === 'syslog'" />
    <EventLogSettings v-else-if="currentView === 'settings'" />
    <EventLogsView v-else :category="'all'" />
  </div>
</template>
