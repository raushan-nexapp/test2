<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Dynamic DNS (DDNS) — CRUD management for ddns-scripts services
-->

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import DeleteModal from '@/components/DeleteModal.vue'
import {
  NeHeading,
  NeButton,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeToggle,
  NeTextInput,
  NeCombobox,
  NeInlineNotification,
  NeSkeleton,
  NeSideDrawer,
  NeEmptyState
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Types ----

interface DdnsService {
  name: string
  service_name: string
  lookup_host: string
  domain: string
  username: string
  interface: string
  ip_source: string
  ip_network: string
  use_ipv6: boolean
  enabled: boolean
  check_interval: string
  force_interval: string
  use_https: boolean
  force_dnstcp: boolean
}

interface DdnsStatus {
  name: string
  enabled: boolean
  running: boolean
  domain: string
  service_name: string
  last_ip: string
  last_update: string
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

// ---- State ----

const loading = ref(true)
const saving = ref(false)
const services = ref<DdnsService[]>([])
const statusMap = ref<Record<string, DdnsStatus>>({})
const providers = ref<{ label: string; id: string }[]>([])
const fetchError = ref({ title: '', description: '' })
let statusInterval: ReturnType<typeof setInterval> | null = null

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const editingName = ref('')
const drawerError = ref({ title: '', description: '' })
const errorBag = ref<Record<string, string>>({})

// Drawer form fields
const formEnabled = ref(true)
const formName = ref('')
const formProvider = ref('')
const formDomain = ref('')
const formUsername = ref('')
const formPassword = ref('')
const formInterface = ref('wan')
const formIpSource = ref('network')
const formUseIpv6 = ref(false)
const formUseHttps = ref(false)
const formCheckInterval = ref('10')
const formForceInterval = ref('72')

// Delete state
const showDeleteModal = ref(false)
const deletingName = ref('')

// Force update state
const updatingName = ref('')

// ---- Options ----

const ipSourceOptions = [
  { label: 'Network', id: 'network' },
  { label: 'Web (External)', id: 'web' },
  { label: 'Interface', id: 'interface' },
  { label: 'Script', id: 'script' }
]

const interfaceOptions = [
  { label: 'wan', id: 'wan' },
  { label: 'wan6', id: 'wan6' }
]

// ---- Computed ----

const mergedServices = computed(() => {
  return services.value.map(svc => {
    const st = statusMap.value[svc.name]
    return {
      ...svc,
      running: st?.running ?? false,
      last_ip: st?.last_ip ?? '',
      last_update: st?.last_update ?? ''
    }
  })
})

// ---- Validation ----

function validate(): boolean {
  errorBag.value = {}

  if (!isEditing.value && !formName.value.trim()) {
    errorBag.value.name = 'Service name is required.'
  } else if (!isEditing.value && !/^[a-zA-Z0-9_]+$/.test(formName.value.trim())) {
    errorBag.value.name = 'Only letters, numbers, and underscore allowed.'
  }

  if (!formProvider.value) {
    errorBag.value.provider = 'Provider is required.'
  }

  if (!formDomain.value.trim()) {
    errorBag.value.domain = 'Domain is required.'
  }

  if (formCheckInterval.value) {
    const ci = parseInt(formCheckInterval.value)
    if (isNaN(ci) || ci < 1 || ci > 1440) {
      errorBag.value.checkInterval = 'Must be between 1 and 1440 minutes.'
    }
  }

  if (formForceInterval.value) {
    const fi = parseInt(formForceInterval.value)
    if (isNaN(fi) || fi < 1 || fi > 720) {
      errorBag.value.forceInterval = 'Must be between 1 and 720 hours.'
    }
  }

  return Object.keys(errorBag.value).length === 0
}

// ---- Data Fetching ----

async function fetchServices() {
  loading.value = true
  fetchError.value = { title: '', description: '' }
  try {
    const res = await ubusCall('ns.ddns', 'list-services')
    if (res.data?.result) {
      services.value = Array.isArray(res.data.result) ? res.data.result : []
    } else {
      fetchError.value = { title: 'Error', description: 'Failed to load DDNS services.' }
    }
  } catch (err: any) {
    fetchError.value = { title: 'Error', description: err?.message || 'Failed to load DDNS services.' }
  } finally {
    loading.value = false
  }
}

async function fetchProviders() {
  try {
    const res = await ubusCall('ns.ddns', 'list-providers')
    if (res.data?.result && Array.isArray(res.data.result)) {
      providers.value = res.data.result.map((p: string) => ({
        label: p,
        id: p
      }))
    }
  } catch {
    // Non-critical
  }
}

async function fetchStatus() {
  try {
    const res = await ubusCall('ns.ddns', 'get-service-status')
    if (res.data?.result && Array.isArray(res.data.result)) {
      const map: Record<string, DdnsStatus> = {}
      for (const s of res.data.result) {
        map[s.name] = s
      }
      statusMap.value = map
    }
  } catch {
    // Non-critical — status polling
  }
}

// ---- Drawer: Add / Edit ----

function openAddDrawer() {
  isEditing.value = false
  editingName.value = ''
  formEnabled.value = true
  formName.value = ''
  formProvider.value = ''
  formDomain.value = ''
  formUsername.value = ''
  formPassword.value = ''
  formInterface.value = 'wan'
  formIpSource.value = 'network'
  formUseIpv6.value = false
  formUseHttps.value = false
  formCheckInterval.value = '10'
  formForceInterval.value = '72'
  drawerError.value = { title: '', description: '' }
  errorBag.value = {}
  showDrawer.value = true
}

function openEditDrawer(svc: DdnsService) {
  isEditing.value = true
  editingName.value = svc.name
  formEnabled.value = svc.enabled
  formName.value = svc.name
  formProvider.value = svc.service_name
  formDomain.value = svc.domain
  formUsername.value = svc.username
  formPassword.value = ''
  formInterface.value = svc.interface || 'wan'
  formIpSource.value = svc.ip_source || 'network'
  formUseIpv6.value = svc.use_ipv6
  formUseHttps.value = svc.use_https
  formCheckInterval.value = svc.check_interval || '10'
  formForceInterval.value = svc.force_interval || '72'
  drawerError.value = { title: '', description: '' }
  errorBag.value = {}
  showDrawer.value = true
}

async function saveService() {
  drawerError.value = { title: '', description: '' }
  if (!validate()) return

  saving.value = true
  try {
    const data: Record<string, any> = {
      enabled: formEnabled.value,
      service_name: formProvider.value,
      domain: formDomain.value.trim(),
      username: formUsername.value.trim(),
      interface: formInterface.value,
      ip_source: formIpSource.value,
      ip_network: formInterface.value,
      use_ipv6: formUseIpv6.value,
      use_https: formUseHttps.value,
      check_interval: formCheckInterval.value,
      force_interval: formForceInterval.value,
    }

    // Only include password if provided (don't blank existing)
    if (formPassword.value) {
      data.password = formPassword.value
    }

    const method = isEditing.value ? 'edit-service' : 'add-service'
    const name = isEditing.value ? editingName.value : formName.value.trim()

    const res = await ubusCall('ns.ddns', method, { name, data })

    if (res.data?.result) {
      notificationsStore.createNotification({
        title: 'Success',
        description: isEditing.value ? 'DDNS service updated.' : 'DDNS service added.',
        kind: 'success'
      })
      showDrawer.value = false
      await fetchServices()
      await fetchStatus()
    } else if (res.data?.validation) {
      drawerError.value = { title: 'Validation Error', description: 'Please fix the highlighted fields.' }
    } else {
      drawerError.value = {
        title: 'Error',
        description: res.data?.error || 'Failed to save DDNS service.'
      }
    }
  } catch (err: any) {
    drawerError.value = { title: 'Error', description: err?.message || 'Failed to save DDNS service.' }
  } finally {
    saving.value = false
  }
}

// ---- Toggle Enable ----

async function toggleEnabled(svc: DdnsService) {
  try {
    await ubusCall('ns.ddns', 'set-service-enabled', {
      name: svc.name,
      enabled: !svc.enabled
    })
    notificationsStore.createNotification({
      title: 'Success',
      description: `${svc.domain} ${svc.enabled ? 'disabled' : 'enabled'}.`,
      kind: 'success'
    })
    await fetchServices()
    await fetchStatus()
  } catch {
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to toggle service.',
      kind: 'error'
    })
  }
}

// ---- Force Update ----

async function doForceUpdate(name: string) {
  updatingName.value = name
  try {
    await ubusCall('ns.ddns', 'force-update', { name })
    notificationsStore.createNotification({
      title: 'Success',
      description: 'Update triggered.',
      kind: 'success'
    })
    // Poll status after a short delay
    setTimeout(fetchStatus, 2000)
  } catch {
    notificationsStore.createNotification({
      title: 'Error',
      description: 'Failed to trigger update.',
      kind: 'error'
    })
  } finally {
    updatingName.value = ''
  }
}

// ---- Delete ----

function confirmDelete(name: string) {
  deletingName.value = name
  showDeleteModal.value = true
}

async function doDelete() {
  await ubusCall('ns.ddns', 'delete-service', { name: deletingName.value })
}

async function onDeleted() {
  notificationsStore.createNotification({
    title: 'Success',
    description: 'DDNS service deleted.',
    kind: 'success'
  })
  await fetchServices()
}

// ---- Helpers ----

function getStatusBadge(svc: any): { kind: 'secondary' | 'success' | 'warning'; text: string } {
  if (!svc.enabled) return { kind: 'secondary', text: 'Disabled' }
  if (svc.running) return { kind: 'success', text: 'Active' }
  return { kind: 'warning', text: 'Stopped' }
}

function formatProvider(name: string): string {
  // "cloudflare.com-v4" → "cloudflare.com"
  return name.replace(/-v\d+$/, '').replace(/\.json$/, '')
}

// ---- Lifecycle ----

onMounted(async () => {
  await Promise.all([fetchServices(), fetchProviders()])
  await fetchStatus()
  // Poll status every 15s
  statusInterval = setInterval(fetchStatus, 15000)
})

onUnmounted(() => {
  if (statusInterval) {
    clearInterval(statusInterval)
    statusInterval = null
  }
})
</script>

<template>
  <!-- Page Header -->
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'globe']" class="mr-2 h-5 w-5" aria-hidden="true" />
    Dynamic DNS
  </NeHeading>
  <p class="mb-6 max-w-3xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Automatically update DNS records when your WAN IP address changes.
    Configure providers like Cloudflare, No-IP, DuckDNS, and 80+ others.
  </p>

  <!-- Loading skeleton -->
  <template v-if="loading">
    <NeSkeleton :lines="6" />
  </template>

  <template v-else>
    <!-- Fetch error -->
    <NeInlineNotification
      v-if="fetchError.title"
      kind="error"
      :title="fetchError.title"
      :description="fetchError.description"
      class="mb-4"
    />

    <!-- Services card -->
    <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <div class="mb-4 flex items-center justify-between">
        <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
          <FontAwesomeIcon :icon="['fas', 'list']" class="mr-2 h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
          DDNS Services
        </h4>
        <NeButton kind="primary" @click="openAddDrawer">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Add Service
        </NeButton>
      </div>

      <!-- Empty state -->
      <NeEmptyState
        v-if="mergedServices.length === 0"
        title="No DDNS services configured"
        description="Add a Dynamic DNS service to keep your domain updated with your current IP."
        :icon="['fas', 'globe']"
        class="py-6"
      />

      <!-- Services table -->
      <NeTable v-else cardBreakpoint="md" ariaLabel="Dynamic DNS Services">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>Domain</NeTableHeadCell>
          <NeTableHeadCell>Provider</NeTableHeadCell>
          <NeTableHeadCell>Interface</NeTableHeadCell>
          <NeTableHeadCell>Status</NeTableHeadCell>
          <NeTableHeadCell>Last IP</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(svc, index) in mergedServices" :key="svc.name">
            <NeTableCell data-label="#">{{ index + 1 }}</NeTableCell>
            <NeTableCell data-label="Domain">
              <div>
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ svc.domain }}</span>
                <div class="text-xs text-gray-400">{{ svc.name }}</div>
              </div>
            </NeTableCell>
            <NeTableCell data-label="Provider">
              <span class="text-sm">{{ formatProvider(svc.service_name) }}</span>
            </NeTableCell>
            <NeTableCell data-label="Interface">
              <span class="font-mono text-sm">{{ svc.interface || 'wan' }}</span>
            </NeTableCell>
            <NeTableCell data-label="Status">
              <NeBadge :kind="getStatusBadge(svc).kind" :text="getStatusBadge(svc).text" />
            </NeTableCell>
            <NeTableCell data-label="Last IP">
              <span v-if="svc.last_ip" class="font-mono text-sm text-gray-700 dark:text-gray-300">
                {{ svc.last_ip }}
              </span>
              <span v-else class="text-xs text-gray-400">—</span>
            </NeTableCell>
            <NeTableCell data-label="Actions">
              <div class="flex items-center gap-2">
                <NeButton size="sm" kind="tertiary"
                  :title="svc.enabled ? 'Disable' : 'Enable'"
                  @click="toggleEnabled(svc)">
                  <FontAwesomeIcon
                    :icon="svc.enabled ? ['fas', 'toggle-on'] : ['fas', 'toggle-off']"
                    class="h-4 w-4"
                    :class="svc.enabled ? 'text-emerald-500' : 'text-gray-400'"
                    aria-hidden="true" />
                </NeButton>
                <NeButton size="sm" kind="tertiary" title="Force Update"
                  :disabled="!svc.enabled || updatingName === svc.name"
                  @click="doForceUpdate(svc.name)">
                  <FontAwesomeIcon :icon="['fas', 'rotate']"
                    class="h-4 w-4"
                    :class="updatingName === svc.name ? 'animate-spin text-indigo-500' : 'text-indigo-400'"
                    aria-hidden="true" />
                </NeButton>
                <NeButton size="sm" kind="tertiary" @click="openEditDrawer(svc)">
                  <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                </NeButton>
                <NeButton size="sm" kind="tertiary" @click="confirmDelete(svc.name)">
                  <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                </NeButton>
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </div>
  </template>

  <!-- Side Drawer: Add / Edit -->
  <NeSideDrawer
    :isShown="showDrawer"
    :title="isEditing ? 'Edit DDNS Service' : 'Add DDNS Service'"
    :closeAriaLabel="t('common.close')"
    @close="showDrawer = false"
  >
    <NeInlineNotification
      v-if="drawerError.title"
      kind="error"
      :title="drawerError.title"
      :description="drawerError.description"
      class="mb-4"
    />

    <div class="space-y-5">
      <!-- Enable toggle -->
      <NeToggle
        v-model="formEnabled"
        :label="formEnabled ? 'Enabled' : 'Disabled'"
        topLabel="Service"
        :disabled="saving"
      />

      <!-- Service Name (create only) -->
      <NeTextInput
        v-if="!isEditing"
        v-model.trim="formName"
        label="Service Name"
        placeholder="e.g. my_ddns"
        :invalidMessage="errorBag.name"
        :disabled="saving"
      >
        <template #helper>
          Unique identifier. Letters, numbers, underscore only.
        </template>
      </NeTextInput>

      <!-- Provider -->
      <NeCombobox
        v-model="formProvider"
        :options="providers"
        label="Provider"
        :noResultsLabel="'No providers found'"
        :limitedOptionsLabel="'Scroll for more'"
        :noOptionsLabel="'No providers available'"
        :selected-label="'Selected'"
        :user-input-label="'Custom'"
        :optionalLabel="''"
        :invalidMessage="errorBag.provider"
        :disabled="saving"
        placeholder="Search providers..."
      />

      <!-- Domain -->
      <NeTextInput
        v-model.trim="formDomain"
        label="Domain / Hostname"
        placeholder="e.g. myhost.example.com"
        :invalidMessage="errorBag.domain"
        :disabled="saving"
      />

      <!-- Credentials -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model.trim="formUsername"
          label="Username / Email"
          placeholder="e.g. user@example.com"
          :disabled="saving"
        />
        <NeTextInput
          v-model="formPassword"
          label="Password / API Token"
          :placeholder="isEditing ? '(unchanged)' : 'Enter password'"
          type="password"
          :disabled="saving"
        />
      </div>

      <!-- Network Settings -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeCombobox
          v-model="formInterface"
          :options="interfaceOptions"
          label="WAN Interface"
          :noResultsLabel="'No results'"
          :limitedOptionsLabel="'More'"
          :noOptionsLabel="'None'"
          :selected-label="'Selected'"
          :user-input-label="'Custom'"
          :optionalLabel="''"
          :disabled="saving"
        />
        <NeCombobox
          v-model="formIpSource"
          :options="ipSourceOptions"
          label="IP Source"
          :noResultsLabel="'No results'"
          :limitedOptionsLabel="'More'"
          :noOptionsLabel="'None'"
          :selected-label="'Selected'"
          :user-input-label="'Custom'"
          :optionalLabel="''"
          :disabled="saving"
        />
      </div>

      <!-- Toggles -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeToggle
          v-model="formUseIpv6"
          label="Use IPv6"
          :disabled="saving"
        />
        <NeToggle
          v-model="formUseHttps"
          label="Use HTTPS"
          :disabled="saving"
        />
      </div>

      <!-- Timing -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model.trim="formCheckInterval"
          label="Check Interval (min)"
          placeholder="10"
          :invalidMessage="errorBag.checkInterval"
          :disabled="saving"
        >
          <template #helper>How often to check for IP changes (1–1440 min).</template>
        </NeTextInput>
        <NeTextInput
          v-model.trim="formForceInterval"
          label="Force Interval (hours)"
          placeholder="72"
          :invalidMessage="errorBag.forceInterval"
          :disabled="saving"
        >
          <template #helper>Force update even if IP unchanged (1–720 hours).</template>
        </NeTextInput>
      </div>
    </div>

    <!-- Footer -->
    <hr class="my-8 border-gray-200 dark:border-gray-700" />
    <div class="flex justify-end gap-3">
      <NeButton kind="tertiary" size="lg" @click.prevent="showDrawer = false" :disabled="saving">
        {{ t('common.cancel') }}
      </NeButton>
      <NeButton kind="primary" size="lg" @click.prevent="saveService" :disabled="saving" :loading="saving">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('common.save') }}
      </NeButton>
    </div>
  </NeSideDrawer>

  <!-- Delete Modal -->
  <DeleteModal
    :visible="showDeleteModal"
    title="Delete DDNS Service"
    deleteButtonLabel="Delete"
    errorNotificationTitle="Cannot delete DDNS service"
    :deleteFunction="doDelete"
    @close="showDeleteModal = false"
    @reloadData="onDeleted"
  >
    Are you sure you want to delete the DDNS service
    <strong>{{ deletingName }}</strong>?
  </DeleteModal>
</template>
