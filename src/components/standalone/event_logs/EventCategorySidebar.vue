<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeBadge } from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import {
  faListUl,
  faArrowRight,
  faArrowsLeftRight,
  faGear,
  faUserShield,
  faShieldHalved,
  faBug,
  faLink,
  faWindowRestore,
  faGlobe
} from '@fortawesome/free-solid-svg-icons'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'

const props = defineProps<{
  categories: string[]
  categoryStats: Record<string, number>
  selectedCategory: string
}>()

const emit = defineEmits<{
  (e: 'select-category', category: string): void
}>()

const { t } = useI18n()

interface CategoryItem {
  key: string
  i18nKey: string
  icon: IconDefinition
}

interface CategoryGroup {
  labelKey: string
  items: CategoryItem[]
}

const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    labelKey: 'standalone.event_logs.sidebar.log_and_reports',
    items: [
      { key: 'all', i18nKey: 'standalone.event_logs.all_events', icon: faListUl }
    ]
  },
  {
    labelKey: 'standalone.event_logs.sidebar.traffic',
    items: [
      { key: 'traffic.forward', i18nKey: 'standalone.event_logs.categories.traffic_forward', icon: faArrowRight },
      { key: 'traffic.local', i18nKey: 'standalone.event_logs.categories.traffic_local', icon: faArrowsLeftRight }
    ]
  },
  {
    labelKey: 'standalone.event_logs.sidebar.events',
    items: [
      { key: 'events.system', i18nKey: 'standalone.event_logs.categories.events_system', icon: faGear },
      { key: 'events.admin', i18nKey: 'standalone.event_logs.categories.events_admin', icon: faUserShield }
    ]
  },
  {
    labelKey: 'standalone.event_logs.sidebar.security',
    items: [
      { key: 'security.ips', i18nKey: 'standalone.event_logs.categories.security_ips', icon: faShieldHalved },
      { key: 'security.malware', i18nKey: 'standalone.event_logs.categories.security_malware', icon: faBug },
      { key: 'security.webfilter', i18nKey: 'standalone.event_logs.categories.security_webfilter', icon: faLink },
      { key: 'security.appcontrol', i18nKey: 'standalone.event_logs.categories.security_appcontrol', icon: faWindowRestore }
    ]
  },
  {
    labelKey: 'standalone.event_logs.sidebar.other',
    items: [
      { key: 'dns.query', i18nKey: 'standalone.event_logs.categories.dns_query', icon: faGlobe }
    ]
  }
]

// Only show groups/items that have active categories (or 'all')
const filteredGroups = computed(() => {
  return CATEGORY_GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => item.key === 'all' || props.categories.includes(item.key)
      )
    }))
    .filter((group) => group.items.length > 0)
})

function getCount(key: string): number {
  if (key === 'all') {
    return Object.values(props.categoryStats).reduce((sum, n) => sum + n, 0)
  }
  return props.categoryStats[key] ?? 0
}
</script>

<template>
  <nav class="flex h-full flex-col overflow-y-auto border-r border-gray-200 bg-white py-3 dark:border-gray-700 dark:bg-gray-950">
    <div
      v-for="group in filteredGroups"
      :key="group.labelKey"
      class="mb-3"
    >
      <!-- Group header -->
      <p class="mb-1 px-4 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
        {{ t(group.labelKey) }}
      </p>

      <!-- Category items -->
      <button
        v-for="item in group.items"
        :key="item.key"
        :class="[
          'flex w-full items-center justify-between gap-2 px-4 py-1.5 text-sm transition-colors',
          selectedCategory === item.key
            ? 'border-l-3 border-primary-600 bg-primary-50 font-medium text-primary-700 dark:border-primary-400 dark:bg-primary-900/20 dark:text-primary-300'
            : 'border-l-3 border-transparent text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-800/50'
        ]"
        @click="emit('select-category', item.key)"
      >
        <span class="flex items-center gap-2.5 truncate">
          <FontAwesomeIcon :icon="item.icon" class="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
          <span class="truncate">{{ t(item.i18nKey) }}</span>
        </span>
        <NeBadge
          v-if="getCount(item.key) > 0"
          :text="getCount(item.key).toLocaleString()"
          :kind="selectedCategory === item.key ? 'success' : 'secondary'"
          size="sm"
        />
      </button>
    </div>
  </nav>
</template>
