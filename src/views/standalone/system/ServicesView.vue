<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeHeading,
  NeToggle,
  NeSkeleton,
  NeInlineNotification,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

interface ServiceInfo {
  name: string
  label: string
  description: string
  installed: boolean
  enabled: boolean
  running: boolean
}

interface ServiceCategories {
  [key: string]: ServiceInfo[]
}

const loading = ref(true)
const services = ref<ServiceCategories>({})
const togglingService = ref<string | null>(null)
const error = ref('')

const categoryIcons: Record<string, string[]> = {
  network: ['fas', 'network-wired'],
  vpn: ['fas', 'shield-halved'],
  security: ['fas', 'lock'],
  monitoring: ['fas', 'chart-line'],
  system: ['fas', 'server'],
}

const categoryLabels: Record<string, string> = {
  network: 'standalone.services.network',
  vpn: 'standalone.services.vpn',
  security: 'standalone.services.security',
  monitoring: 'standalone.services.monitoring',
  system: 'standalone.services.system',
}

async function fetchServices() {
  try {
    loading.value = true
    error.value = ''
    const res = await ubusCall('ns.services', 'list-services')
    services.value = res.data?.services || {}
  } catch (err: any) {
    error.value = 'Failed to load services'
    console.error(err)
  } finally {
    loading.value = false
  }
}

async function toggleService(svc: ServiceInfo) {
  const action = svc.enabled ? 'disable-service' : 'enable-service'
  const newState = !svc.enabled
  togglingService.value = svc.name

  try {
    const res = await ubusCall('ns.services', action, { name: svc.name })
    if (res.data?.error) {
      notificationsStore.createNotification({
        title: t('standalone.services.toggle_error'),
        description: res.data.error,
        kind: 'danger'
      })
    } else {
      // Update local state from response
      if (res.data?.status) {
        svc.enabled = res.data.status.enabled
        svc.running = res.data.status.running
      } else {
        svc.enabled = newState
        svc.running = newState
      }
      notificationsStore.createNotification({
        title: newState
          ? t('standalone.services.enable_success')
          : t('standalone.services.disable_success'),
        description: svc.label,
        kind: 'success'
      })
    }
  } catch (err: any) {
    notificationsStore.createNotification({
      title: t('standalone.services.toggle_error'),
      description: err.toString(),
      kind: 'danger'
    })
  } finally {
    togglingService.value = null
  }
}

onMounted(fetchServices)
</script>

<template>
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'sliders']" class="mr-2 h-5 w-5" aria-hidden="true" />
    {{ t('standalone.services.title') }}
  </NeHeading>
  <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
    {{ t('standalone.services.description') }}
  </p>

  <NeInlineNotification v-if="error" kind="error" :title="error" class="mb-4" />

  <NeSkeleton v-if="loading" :lines="12" size="lg" />

  <div v-else class="space-y-6">
    <template v-for="(categoryServices, category) in services" :key="category">
      <div class="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
        <!-- Category header -->
        <div class="flex items-center gap-2 border-b border-gray-200 px-5 py-3 dark:border-gray-700">
          <FontAwesomeIcon
            :icon="categoryIcons[category] || ['fas', 'gear']"
            class="h-4 w-4 text-indigo-500"
            aria-hidden="true"
          />
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ t(categoryLabels[category] || category) }}
          </h4>
          <NeBadge
            :text="`${categoryServices.filter((s: ServiceInfo) => s.installed && s.enabled).length}/${categoryServices.filter((s: ServiceInfo) => s.installed).length}`"
            kind="secondary"
            size="sm"
          />
        </div>

        <!-- Service table -->
        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>Service</NeTableHeadCell>
            <NeTableHeadCell>Description</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
            <NeTableHeadCell>Action</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="svc in categoryServices" :key="svc.name">
              <NeTableCell data-label="Service">
                <span class="font-medium text-gray-900 dark:text-gray-100">
                  {{ svc.label }}
                </span>
              </NeTableCell>
              <NeTableCell data-label="Description">
                <span class="text-sm text-gray-500 dark:text-gray-400">
                  {{ svc.description }}
                </span>
              </NeTableCell>
              <NeTableCell data-label="Status">
                <div v-if="!svc.installed">
                  <NeBadge :text="t('standalone.services.not_installed')" kind="secondary" size="sm" />
                </div>
                <div v-else class="flex items-center gap-2">
                  <NeBadge
                    :text="svc.running ? t('standalone.services.running') : t('standalone.services.stopped')"
                    :kind="svc.running ? 'success' : 'secondary'"
                    size="sm"
                  />
                </div>
              </NeTableCell>
              <NeTableCell data-label="Action">
                <NeToggle
                  v-if="svc.installed"
                  :modelValue="svc.enabled"
                  :disabled="togglingService === svc.name"
                  :label="svc.enabled ? t('standalone.services.enabled') : t('standalone.services.disabled')"
                  @update:modelValue="toggleService(svc)"
                />
                <span v-else class="text-xs text-gray-400">--</span>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>
  </div>
</template>
