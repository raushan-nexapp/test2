<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

  DpiAppDatabase - App Intelligence Database
  Shows discovered apps, unknown flows, custom app management.
  Better than FortiGate: auto-discovery + one-click classify from unknown flows.
-->

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { Success, Add, Delete } from '@/lib/tost'
import DeleteModal from '@/components/DeleteModal.vue'
import {
  NeButton,
  NeBadge,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeTextInput,
  NeInlineNotification,
  NeSkeleton,
  NeSideDrawer,
  NeEmptyState,
  NeCombobox,
  type NeComboboxOption
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const {
  getDpiStats, listDiscoveredApps,
  addCustomApp, deleteCustomApp, listDpiCategories
} = useNsBonding()

// ---- State ----
const loading = ref(true)
const apps = ref<any[]>([])
const dpiStats = ref<any>(null)
const sourceFilter = ref('all')
const searchQuery = ref('')

// Categories from DPI engine
const categoryOptions = ref<NeComboboxOption[]>([])

// Drawer
const showAddDrawer = ref(false)
const savingApp = ref(false)
const formName = ref('')
const formCategory = ref('')
const formTrafficClass = ref('besteffort')
const formDescription = ref('')
const formProtocol = ref('any')
const formDomains = ref('')
const formIps = ref('')
const formPorts = ref('')
const formError = ref({ title: '', description: '' })
const formErrorBag = ref<Record<string, string>>({})

// Delete
const showDeleteModal = ref(false)
const deletingAppTag = ref('')


// ---- Filter Options ----
const sourceOptions: NeComboboxOption[] = [
  { id: 'all', label: 'All' },
  { id: 'dpi', label: 'DPI (Netifyd)' },
  { id: 'admin', label: 'Custom' }
]

const trafficClassOptions: NeComboboxOption[] = [
  { id: 'voice', label: 'Voice' },
  { id: 'video', label: 'Video' },
  { id: 'besteffort', label: 'Best Effort' },
  { id: 'bulk', label: 'Bulk' }
]

const protocolOptions: NeComboboxOption[] = [
  { id: 'any', label: 'Any' },
  { id: 'tcp', label: 'TCP' },
  { id: 'udp', label: 'UDP' }
]

// ---- Computed ----
const filteredApps = computed(() => {
  let list = apps.value
  if (sourceFilter.value !== 'all') {
    list = list.filter((a: any) => a.source === sourceFilter.value)
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase()
    list = list.filter((a: any) =>
      (a.app_tag || '').toLowerCase().includes(q) ||
      (a.app_name || '').toLowerCase().includes(q) ||
      (a.category || '').toLowerCase().includes(q)
    )
  }
  return list
})

const statsCards = computed(() => {
  const d = dpiStats.value
  if (!d) return null
  return {
    total: d.app_count ?? 0,
    custom: d.custom_count ?? 0,
    categories: d.categories?.length ?? 0,
    available: d.available ?? false
  }
})

// ---- Helpers ----
function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const k = 1024
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1)
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${units[i]}`
}

function formatNumber(n: number): string {
  if (!n) return '0'
  return n.toLocaleString()
}

function formatTime(ts: number): string {
  if (!ts) return '-'
  return new Date(ts * 1000).toLocaleString()
}

type BadgeKind = 'primary' | 'warning' | 'success' | 'secondary' | 'error' | 'info'

function sourceBadgeKind(source: string): BadgeKind {
  if (source === 'dpi') return 'primary'
  if (source === 'ut1') return 'warning'
  if (source === 'admin') return 'success'
  return 'secondary'
}

function trafficClassBadge(cls: string): BadgeKind {
  if (cls === 'voice') return 'error'
  if (cls === 'video') return 'primary'
  if (cls === 'bulk') return 'warning'
  return 'secondary'
}

// ---- API Calls ----
async function fetchData() {
  try {
    const [statsRes, appsRes, catsRes] = await Promise.all([
      getDpiStats(),
      listDiscoveredApps('', '', 200),
      listDpiCategories()
    ])
    const sd = (statsRes?.result ?? statsRes) as any
    if (sd && !sd.error) dpiStats.value = sd

    const ad = (appsRes?.result ?? appsRes) as any
    if (ad && !ad.error) apps.value = Array.isArray(ad.apps) ? ad.apps : []

    const cd = (catsRes?.result ?? catsRes) as any
    if (cd && !cd.error && Array.isArray(cd.categories)) {
      categoryOptions.value = cd.categories.map((c: string) => ({
        id: c,
        label: c.charAt(0).toUpperCase() + c.slice(1).replace(/-/g, ' ')
      }))
    }
  } catch {
    // Silent — informational page
  } finally {
    loading.value = false
  }
}

// ---- Add Custom App ----
function resetForm() {
  formName.value = ''
  formCategory.value = ''
  formTrafficClass.value = 'besteffort'
  formDescription.value = ''
  formProtocol.value = 'any'
  formDomains.value = ''
  formIps.value = ''
  formPorts.value = ''
  formError.value = { title: '', description: '' }
  formErrorBag.value = {}
}

function generateAppTag(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function openAddDrawer() {
  resetForm()
  showAddDrawer.value = true
}


function validateForm(): boolean {
  formErrorBag.value = {}
  if (!formName.value.trim()) {
    formErrorBag.value.name = 'Display name is required'
  }
  if (!formCategory.value.trim()) {
    formErrorBag.value.category = 'Category is required'
  }
  return Object.keys(formErrorBag.value).length === 0
}

function buildMatchRules(): Record<string, any> {
  const rules: Record<string, any> = {}
  if (formDescription.value.trim()) rules.description = formDescription.value.trim()
  if (formProtocol.value && formProtocol.value !== 'any') rules.protocol = formProtocol.value
  const domains = formDomains.value.split(/[,\n]/).map(s => s.trim()).filter(Boolean)
  if (domains.length) rules.domains = domains
  const ips = formIps.value.split(/[,\n]/).map(s => s.trim()).filter(Boolean)
  if (ips.length) rules.ips = ips
  const ports = formPorts.value.split(/[,\n]/).map(s => s.trim()).filter(Boolean)
  if (ports.length) rules.ports = ports
  return rules
}

async function saveApp() {
  if (!validateForm()) return
  savingApp.value = true
  formError.value = { title: '', description: '' }
  try {
    const matchRules = buildMatchRules()
    const autoTag = generateAppTag(formName.value)
    const res = await addCustomApp({
      app_tag: autoTag,
      name: formName.value.trim(),
      category: formCategory.value.trim(),
      traffic_class: formTrafficClass.value,
      match_rules: Object.keys(matchRules).length > 0 ? matchRules : undefined
    })
    const data = (res?.result ?? res) as any
    if (data?.error) {
      formError.value = {
        title: 'Failed to add app',
        description: typeof data.error === 'string' ? data.error : data.error.message || 'Unknown error'
      }
      return
    }
    notificationsStore.createNotification({ title: Success, description: Add, kind: 'success' })
    showAddDrawer.value = false
    await fetchData()
  } catch (e: any) {
    formError.value = { title: 'Failed to add app', description: e?.message || 'Network error' }
  } finally {
    savingApp.value = false
  }
}

// ---- Delete ----
function confirmDelete(appTag: string) {
  deletingAppTag.value = appTag
  showDeleteModal.value = true
}

async function doDelete() {
  await deleteCustomApp(deletingAppTag.value)
}

function onDeleted() {
  showDeleteModal.value = false
  notificationsStore.createNotification({ title: Success, description: Delete, kind: 'success' })
  fetchData()
}

onMounted(fetchData)
</script>

<template>
  <div>
    <!-- Stats Bar -->
    <div v-if="statsCards" class="mb-6 grid grid-cols-3 gap-3">
      <div class="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-900">
        <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Total App Signatures</p>
        <p class="text-xl font-bold text-blue-600 dark:text-blue-400">{{ formatNumber(statsCards.total) }}</p>
      </div>
      <div class="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-900">
        <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Custom Apps</p>
        <p class="text-xl font-bold text-green-600 dark:text-green-400">{{ formatNumber(statsCards.custom) }}</p>
      </div>
      <div class="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-900">
        <p class="text-xs font-medium text-gray-500 dark:text-gray-400">Categories</p>
        <p class="text-xl font-bold text-gray-900 dark:text-gray-100">{{ formatNumber(statsCards.categories) }}</p>
      </div>
    </div>

    <!-- Toolbar -->
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <NeCombobox
        v-model="sourceFilter"
        :options="sourceOptions"
        :noResultsLabel="'No results'"
        :selectedLabel="'Selected'"
        :limitedOptionsLabel="'Continue typing'"
        :noOptionsLabel="'No options'"
        :userInputLabel="'Custom'"
        :optionalLabel="'Optional'"
        class="w-48"
      />
      <NeTextInput
        v-model="searchQuery"
        placeholder="Search apps..."
        class="w-64"
      />
      <div class="ml-auto flex gap-2">
        <NeButton kind="primary" @click="openAddDrawer">
          <template #prefix>
            <font-awesome-icon :icon="['fas', 'plus']" class="h-4 w-4" />
          </template>
          Add Custom App
        </NeButton>
      </div>
    </div>

    <!-- Loading -->
    <NeSkeleton v-if="loading" :lines="8" />

    <!-- Empty State -->
    <NeEmptyState
      v-else-if="filteredApps.length === 0"
      title="No applications discovered"
      :icon="['fas', 'magnifying-glass']"
      description="The DPI engine will auto-discover applications as traffic flows through the bonding tunnel."
      class="mt-8"
    />

    <template v-else>
      <!-- Discovered Apps Table -->
      <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
        Discovered Applications
        <span class="ml-1 text-xs font-normal text-gray-500">({{ filteredApps.length }})</span>
      </h4>

      <NeTable v-if="filteredApps.length > 0" cardBreakpoint="md" class="mb-8">
        <NeTableHead>
          <NeTableHeadCell>App Tag</NeTableHeadCell>
          <NeTableHeadCell>Name</NeTableHeadCell>
          <NeTableHeadCell>Category</NeTableHeadCell>
          <NeTableHeadCell>Class</NeTableHeadCell>
          <NeTableHeadCell>Source</NeTableHeadCell>
          <NeTableHeadCell>Sessions</NeTableHeadCell>
          <NeTableHeadCell>Traffic</NeTableHeadCell>
          <NeTableHeadCell>Last Seen</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="app in filteredApps" :key="app.app_tag">
            <NeTableCell data-label="App Tag">
              <span class="font-mono text-sm font-medium text-gray-900 dark:text-gray-100">
                {{ app.app_tag }}
              </span>
            </NeTableCell>
            <NeTableCell data-label="Name">
              {{ app.app_name || '-' }}
            </NeTableCell>
            <NeTableCell data-label="Category">
              <NeBadge v-if="app.category" size="xs" kind="secondary" :text="app.category" />
              <span v-else class="text-gray-400">-</span>
            </NeTableCell>
            <NeTableCell data-label="Class">
              <NeBadge
                v-if="app.traffic_class"
                size="xs"
                :kind="trafficClassBadge(app.traffic_class)"
                :text="app.traffic_class"
              />
              <span v-else class="text-gray-400">-</span>
            </NeTableCell>
            <NeTableCell data-label="Source">
              <NeBadge size="xs" :kind="sourceBadgeKind(app.source)" :text="app.source || 'unknown'" />
            </NeTableCell>
            <NeTableCell data-label="Sessions">
              <span class="font-mono text-sm">{{ formatNumber(app.total_sessions) }}</span>
            </NeTableCell>
            <NeTableCell data-label="Traffic">
              <span class="font-mono text-sm">{{ formatBytes(app.total_bytes) }}</span>
            </NeTableCell>
            <NeTableCell data-label="Last Seen">
              <span class="text-xs text-gray-500 dark:text-gray-400">{{ formatTime(app.last_seen) }}</span>
            </NeTableCell>
            <NeTableCell data-label="Actions">
              <NeButton
                v-if="app.source === 'admin'"
                kind="tertiary"
                size="sm"
                @click="confirmDelete(app.app_tag)"
              >
                <font-awesome-icon :icon="['fas', 'trash']" class="h-3.5 w-3.5 text-red-500" />
              </NeButton>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>

      <NeEmptyState
        v-else
        title="No matching apps"
        :icon="['fas', 'filter']"
        description="Try a different source filter or search query."
        class="mb-8"
      />

    </template>

    <!-- Add Custom App Drawer -->
    <NeSideDrawer
      :isShown="showAddDrawer"
      title="Add Custom Application"
      :closeAriaLabel="t('common.close')"
      @close="showAddDrawer = false"
    >
      <NeInlineNotification
        v-if="formError.title"
        kind="error"
        :title="formError.title"
        :description="formError.description"
        class="mb-4"
      />

      <form class="space-y-5" @submit.prevent="saveApp">
        <!-- Application Identity -->
        <p class="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Application Identity
        </p>
        <NeTextInput
          v-model="formName"
          label="Application Name"
          placeholder="e.g. My CRM, Zoom Meeting"
          :invalidMessage="formErrorBag.name"
          helperText="App tag will be generated automatically from the name"
        />
        <NeTextInput
          v-model="formDescription"
          label="Description"
          placeholder="e.g. Internal CRM system used by sales team"
          helperText="Optional — describe the application purpose"
        />

        <!-- Classification -->
        <p class="mt-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Classification
        </p>
        <NeCombobox
          v-model="formCategory"
          :options="categoryOptions"
          label="Category"
          placeholder="Select a category"
          :invalidMessage="formErrorBag.category"
          :noResultsLabel="'No results'"
          :selectedLabel="'Selected'"
          :limitedOptionsLabel="'Continue typing'"
          :noOptionsLabel="'No categories loaded'"
          :userInputLabel="'Custom'"
          :optionalLabel="'Optional'"
        />
        <NeCombobox
          v-model="formTrafficClass"
          :options="trafficClassOptions"
          label="Traffic Class"
          :noResultsLabel="'No results'"
          :selectedLabel="'Selected'"
          :limitedOptionsLabel="'Continue typing'"
          :noOptionsLabel="'No options'"
          :userInputLabel="'Custom'"
          :optionalLabel="'Optional'"
          helperText="Determines SD-WAN steering priority"
        />

        <!-- Match Criteria -->
        <p class="mt-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Match Criteria
        </p>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          Define how traffic is identified. At least one match field recommended.
        </p>
        <NeCombobox
          v-model="formProtocol"
          :options="protocolOptions"
          label="Protocol"
          :noResultsLabel="'No results'"
          :selectedLabel="'Selected'"
          :limitedOptionsLabel="'Continue typing'"
          :noOptionsLabel="'No options'"
          :userInputLabel="'Custom'"
          :optionalLabel="'Optional'"
        />
        <NeTextInput
          v-model="formDomains"
          label="Domains / SNI Patterns"
          placeholder="e.g. *.example.com, app.internal.io"
          helperText="Comma-separated domain or SNI patterns"
          :invalidMessage="formErrorBag.domains"
        />
        <NeTextInput
          v-model="formIps"
          label="IP Addresses / CIDRs"
          placeholder="e.g. 10.0.1.0/24, 192.168.1.100"
          helperText="Comma-separated IPs or CIDR ranges"
          :invalidMessage="formErrorBag.ips"
        />
        <NeTextInput
          v-model="formPorts"
          label="Destination Ports"
          placeholder="e.g. 443, 8080-8090, 5060"
          helperText="Comma-separated ports or ranges"
          :invalidMessage="formErrorBag.ports"
        />

        <div class="flex justify-end gap-3 pt-4">
          <NeButton kind="tertiary" @click.prevent="showAddDrawer = false">
            {{ t('common.cancel') }}
          </NeButton>
          <NeButton
            kind="primary"
            :loading="savingApp"
            :disabled="savingApp"
            @click.prevent="saveApp"
          >
            {{ t('common.save') }}
          </NeButton>
        </div>
      </form>
    </NeSideDrawer>

    <!-- Delete Modal -->
    <DeleteModal
      :visible="showDeleteModal"
      title="Delete Custom App"
      deleteButtonLabel="Delete App"
      errorNotificationTitle="Cannot delete app"
      :deleteFunction="doDelete"
      @close="showDeleteModal = false"
      @reloadData="onDeleted"
    >
      <p class="text-sm text-gray-500 dark:text-gray-400">
        Are you sure you want to delete
        <strong class="text-gray-900 dark:text-gray-100">{{ deletingAppTag }}</strong>?
        This only removes custom (admin-defined) apps.
      </p>
    </DeleteModal>
  </div>
</template>
