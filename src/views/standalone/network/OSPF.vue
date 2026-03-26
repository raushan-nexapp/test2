<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { Success, Saved, Add, Update, Delete } from '@/lib/tost'
import DeleteModal from '@/components/DeleteModal.vue'
import {
  NeHeading,
  NeButton,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeToggle,
  NeTextInput,
  NeInlineNotification,
  NeSkeleton,
  NeSideDrawer,
  NeEmptyState,
  NeBadge
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Types ----

interface OspfNetworkItem {
  name: string
  network: string
  area: string
  enabled?: string
}

interface OspfInterfaceItem {
  name: string
  interface: string
  cost?: string
  network_type?: string
  hello_interval?: string
  dead_interval?: string
  passive?: string
  enabled?: string
}

interface OspfStatusData {
  protocol?: string
  enabled?: boolean
  state?: string
  neighbors_summary?: string
  [key: string]: any
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const {
  getOspfConfig,
  setOspfConfig,
  addOspfNetwork,
  editOspfNetwork,
  deleteOspfNetwork,
  addOspfInterface,
  editOspfInterface,
  deleteOspfInterface,
  getOspfStatus,
  listRoutingInterfaces
} = useNsBonding()

// ---- Loading & Error State ----

const loading = ref(true)
const savingGlobal = ref(false)
const savingNetwork = ref(false)
const savingInterface = ref(false)
const globalError = ref({ title: '', description: '' })
const fetchError = ref({ title: '', description: '' })

// ---- Global Config State ----

const ospfEnabled = ref(false)
const routerId = ref('')
const redistributeConnected = ref(false)
const redistributeStatic = ref(false)
const redistributeKernel = ref(false)
const defaultInfoOriginate = ref(false)
const defaultInfoAlways = ref(false)
const defaultInfoMetric = ref('')

// BFD (Bidirectional Forwarding Detection)
const bfdEnabled = ref(false)
const bfdMinRx = ref('300')
const bfdMinTx = ref('300')
const bfdDetectMultiplier = ref('3')

// ---- Networks State ----

const networks = ref<OspfNetworkItem[]>([])

// ---- Interfaces State ----

const interfaces = ref<OspfInterfaceItem[]>([])

// ---- Status State ----

const ospfStatus = ref<OspfStatusData | null>(null)
const loadingStatus = ref(true)

// ---- Interface list for dropdowns ----
interface IfaceOption { name: string; label: string; type: string }
const routingInterfaces = ref<IfaceOption[]>([])

// ---- Network Drawer State ----

const showNetworkDrawer = ref(false)
const isEditingNetwork = ref(false)
const editingNetworkName = ref('')
const networkDrawerError = ref({ title: '', description: '' })
const networkDrawerErrors = ref<Record<string, string>>({})
const networkForm = ref({
  name: '',
  network: '',
  area: '0',
  enabled: true
})

// ---- Interface Drawer State ----

const showInterfaceDrawer = ref(false)
const isEditingInterface = ref(false)
const editingInterfaceName = ref('')
const interfaceDrawerError = ref({ title: '', description: '' })
const interfaceDrawerErrors = ref<Record<string, string>>({})
const interfaceForm = ref({
  name: '',
  interface: '',
  cost: '10',
  network_type: 'broadcast',
  hello_interval: '',
  dead_interval: '',
  passive: false,
  enabled: true
})

// ---- Delete Modal State ----

const showDeleteNetworkModal = ref(false)
const networkToDelete = ref<OspfNetworkItem | null>(null)

const showDeleteInterfaceModal = ref(false)
const interfaceToDelete = ref<OspfInterfaceItem | null>(null)

// ---- Global Config Validation ----

const routerIdError = ref('')

// ---- Validation Regexes ----

const ipv4Regex =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

const ipv4CidrRegex =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}\/([0-9]|[1-2][0-9]|3[0-2])$/

const ipv6CidrRegex =
  /^([0-9a-fA-F]{0,4}:){1,7}[0-9a-fA-F]{0,4}\/([0-9]|[1-9][0-9]|1[0-1][0-9]|12[0-8])$/

const uciNameRegex = /^[a-zA-Z0-9_]+$/

function isValidCIDR(value: string): boolean {
  return ipv4CidrRegex.test(value) || ipv6CidrRegex.test(value)
}

function isValidIntRange(value: string, min: number, max: number): boolean {
  if (!value) return false
  const num = parseInt(value, 10)
  return !isNaN(num) && num >= min && num <= max
}

// ---- Computed: Status badge helpers ----

const statusBadgeKind = computed(() => {
  if (!ospfStatus.value) return 'secondary' as const
  const state = ospfStatus.value.state?.toLowerCase()
  if (state === 'up' || state === 'running' || state === 'active') return 'success' as const
  if (state === 'no_neighbors') return 'warning' as const
  if (state === 'stopped' || state === 'down' || state === 'error') return 'error' as const
  return 'secondary' as const
})

const statusLabel = computed(() => {
  if (!ospfStatus.value) return 'Unknown'
  return ospfStatus.value.state || 'Unknown'
})

const networkTypeOptions = [
  { value: 'broadcast', label: 'Broadcast' },
  { value: 'non-broadcast', label: 'Non-Broadcast' },
  { value: 'point-to-point', label: 'Point-to-Point' },
  { value: 'point-to-multipoint', label: 'Point-to-Multipoint' }
]

// ---- Data Fetching ----

async function fetchOspfConfig() {
  loading.value = true
  fetchError.value = { title: '', description: '' }

  try {
    const res = await getOspfConfig()
    const data = (res?.result ?? res) as any

    if (data && !data.error) {
      ospfEnabled.value = data.enabled === '1' || data.enabled === true
      routerId.value = data.router_id || ''
      redistributeConnected.value = data.redistribute_connected === '1' || data.redistribute_connected === true
      redistributeStatic.value = data.redistribute_static === '1' || data.redistribute_static === true
      redistributeKernel.value = data.redistribute_kernel === '1' || data.redistribute_kernel === true
      defaultInfoOriginate.value = data.default_information_originate === '1'
      defaultInfoAlways.value = data.default_information_always === '1'
      defaultInfoMetric.value = data.default_information_metric || ''
      // BFD
      bfdEnabled.value = data.bfd_enabled === '1'
      bfdMinRx.value = data.bfd_min_rx || '300'
      bfdMinTx.value = data.bfd_min_tx || '300'
      bfdDetectMultiplier.value = data.bfd_detect_multiplier || '3'

      networks.value = Array.isArray(data.networks)
        ? data.networks.map((n: any) => ({
            name: n.name || '',
            network: n.network || '',
            area: n.area || '0',
            enabled: n.enabled ?? '1'
          }))
        : []

      interfaces.value = Array.isArray(data.interfaces)
        ? data.interfaces.map((i: any) => ({
            name: i.name || '',
            interface: i.interface || '',
            cost: i.cost || '',
            network_type: i.network_type || 'broadcast',
            hello_interval: i.hello_interval || '',
            dead_interval: i.dead_interval || '',
            passive: i.passive || '0',
            enabled: i.enabled ?? '1'
          }))
        : []
    }
  } catch (err: any) {
    fetchError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to load OSPF configuration.')
    }
  } finally {
    loading.value = false
  }
}

async function fetchOspfStatus() {
  loadingStatus.value = true
  try {
    const res = await getOspfStatus()
    const data = (res?.result ?? res) as any
    ospfStatus.value = (data && !data.error) ? data : null
  } catch {
    ospfStatus.value = null
  } finally {
    loadingStatus.value = false
  }
}

// ---- Save Global Config ----

function validateGlobalConfig(): boolean {
  routerIdError.value = ''

  if (routerId.value.trim() && !ipv4Regex.test(routerId.value.trim())) {
    routerIdError.value = t('Router ID must be a valid IPv4 address (e.g. 1.1.1.1).')
    return false
  }

  return true
}

async function saveGlobalConfig() {
  if (!validateGlobalConfig()) return

  savingGlobal.value = true
  globalError.value = { title: '', description: '' }

  try {
    const payload: Record<string, any> = {
      enabled: ospfEnabled.value ? '1' : '0',
      router_id: routerId.value.trim(),
      redistribute_connected: redistributeConnected.value ? '1' : '0',
      redistribute_static: redistributeStatic.value ? '1' : '0',
      redistribute_kernel: redistributeKernel.value ? '1' : '0',
      default_information_originate: defaultInfoOriginate.value ? '1' : '0',
      default_information_always: defaultInfoAlways.value ? '1' : '0'
    }
    if (defaultInfoMetric.value.trim()) payload.default_information_metric = defaultInfoMetric.value.trim()
    // BFD
    payload.bfd_enabled = bfdEnabled.value ? '1' : '0'
    if (bfdMinRx.value.trim()) payload.bfd_min_rx = bfdMinRx.value.trim()
    if (bfdMinTx.value.trim()) payload.bfd_min_tx = bfdMinTx.value.trim()
    if (bfdDetectMultiplier.value.trim()) payload.bfd_detect_multiplier = bfdDetectMultiplier.value.trim()

    const res = await setOspfConfig(payload)

    if (res?.validation) {
      const validationErrors = res.validation.errors || []
      const messages = validationErrors
        .map((ve: any) => `${ve.parameter}: ${ve.message}`)
        .filter(Boolean)
      globalError.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    if (res?.error) {
      const errMsg =
        typeof res.error === 'string'
          ? res.error
          : (res.error as any)?.message || JSON.stringify(res.error)
      globalError.value = { title: t('Error'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: Saved,
      kind: 'success'
    })

    // Refresh status after toggling
    await fetchOspfStatus()
  } catch (err: any) {
    globalError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to save OSPF configuration.')
    }
  } finally {
    savingGlobal.value = false
  }
}

// ---- Network Drawer ----

function openAddNetworkDrawer() {
  isEditingNetwork.value = false
  editingNetworkName.value = ''
  networkForm.value = { name: '', network: '', area: '0', enabled: true }
  networkDrawerError.value = { title: '', description: '' }
  networkDrawerErrors.value = {}
  showNetworkDrawer.value = true
}

function openEditNetworkDrawer(net: OspfNetworkItem) {
  isEditingNetwork.value = true
  editingNetworkName.value = net.name
  networkForm.value = {
    name: net.name,
    network: net.network || '',
    area: net.area || '0',
    enabled: net.enabled !== '0'
  }
  networkDrawerError.value = { title: '', description: '' }
  networkDrawerErrors.value = {}
  showNetworkDrawer.value = true
}

function closeNetworkDrawer() {
  showNetworkDrawer.value = false
}

function validateNetworkForm(): boolean {
  networkDrawerErrors.value = {}

  if (!isEditingNetwork.value) {
    if (!networkForm.value.name.trim()) {
      networkDrawerErrors.value.name = t('Name is required.')
    } else if (!uciNameRegex.test(networkForm.value.name.trim())) {
      networkDrawerErrors.value.name = t('Name must be alphanumeric with underscores only.')
    }
  }

  if (!networkForm.value.network.trim()) {
    networkDrawerErrors.value.network = t('Network is required.')
  } else if (!ipv4CidrRegex.test(networkForm.value.network.trim())) {
    networkDrawerErrors.value.network = t('Enter a valid IPv4 CIDR (e.g. 10.0.0.0/8).')
  }

  if (!networkForm.value.area.trim()) {
    networkDrawerErrors.value.area = t('Area is required.')
  } else if (!isValidIntRange(networkForm.value.area.trim(), 0, 4294967295)) {
    networkDrawerErrors.value.area = t('Area must be an integer between 0 and 4294967295 (or dotted-quad notation).')
  }

  return Object.keys(networkDrawerErrors.value).length === 0
}

async function saveNetwork() {
  if (!validateNetworkForm()) return

  savingNetwork.value = true
  networkDrawerError.value = { title: '', description: '' }

  try {
    const networkData = {
      network: networkForm.value.network.trim(),
      area: networkForm.value.area.trim(),
      enabled: networkForm.value.enabled ? '1' : '0'
    }
    const res = isEditingNetwork.value
      ? await editOspfNetwork(editingNetworkName.value, networkData)
      : await addOspfNetwork(networkForm.value.name.trim(), networkData)

    if (res?.validation) {
      const validationErrors = res.validation.errors || []
      const messages = validationErrors
        .map((ve: any) => `${ve.parameter}: ${ve.message}`)
        .filter(Boolean)
      networkDrawerError.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    if (res?.error) {
      const errMsg =
        typeof res.error === 'string'
          ? res.error
          : (res.error as any)?.message || JSON.stringify(res.error)
      networkDrawerError.value = { title: t('Error'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: isEditingNetwork.value ? Update : Add,
      kind: 'success'
    })

    closeNetworkDrawer()
    await fetchOspfConfig()
  } catch (err: any) {
    networkDrawerError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to add OSPF network.')
    }
  } finally {
    savingNetwork.value = false
  }
}

// ---- Delete Network ----

function openDeleteNetworkModal(network: OspfNetworkItem) {
  networkToDelete.value = network
  showDeleteNetworkModal.value = true
}

async function doDeleteNetwork(): Promise<void> {
  if (!networkToDelete.value) return

  const res = await deleteOspfNetwork(networkToDelete.value.name)

  if (res?.error) {
    const errMsg =
      typeof res.error === 'string'
        ? res.error
        : (res.error as any)?.message || JSON.stringify(res.error)
    throw new Error(errMsg)
  }

  notificationsStore.createNotification({
    title: Success,
    description: Delete,
    kind: 'success'
  })
}

function handleDeleteNetworkClose() {
  showDeleteNetworkModal.value = false
  networkToDelete.value = null
}

async function handleDeleteNetworkReload() {
  networkToDelete.value = null
  await fetchOspfConfig()
}

// ---- Interface Drawer ----

function openAddInterfaceDrawer() {
  isEditingInterface.value = false
  editingInterfaceName.value = ''
  interfaceForm.value = {
    name: '',
    interface: '',
    cost: '10',
    network_type: 'broadcast',
    hello_interval: '',
    dead_interval: '',
    passive: false,
    enabled: true
  }
  interfaceDrawerError.value = { title: '', description: '' }
  interfaceDrawerErrors.value = {}
  fetchInterfaces()
  showInterfaceDrawer.value = true
}

function openEditInterfaceDrawer(iface: OspfInterfaceItem) {
  isEditingInterface.value = true
  editingInterfaceName.value = iface.name
  interfaceForm.value = {
    name: iface.name,
    interface: iface.interface || '',
    cost: iface.cost || '10',
    network_type: iface.network_type || 'broadcast',
    hello_interval: iface.hello_interval || '10',
    dead_interval: iface.dead_interval || '40',
    passive: iface.passive === '1',
    enabled: iface.enabled !== '0'
  }
  interfaceDrawerError.value = { title: '', description: '' }
  interfaceDrawerErrors.value = {}
  fetchInterfaces()
  showInterfaceDrawer.value = true
}

function closeInterfaceDrawer() {
  showInterfaceDrawer.value = false
}

function validateInterfaceForm(): boolean {
  interfaceDrawerErrors.value = {}

  if (!isEditingInterface.value) {
    if (!interfaceForm.value.name.trim()) {
      interfaceDrawerErrors.value.name = t('Name is required.')
    } else if (!uciNameRegex.test(interfaceForm.value.name.trim())) {
      interfaceDrawerErrors.value.name = t('Name must be alphanumeric with underscores only.')
    }
  }

  if (!interfaceForm.value.interface.trim()) {
    interfaceDrawerErrors.value.interface = t('Interface is required.')
  }

  if (!interfaceForm.value.cost.trim()) {
    interfaceDrawerErrors.value.cost = t('Cost is required.')
  } else if (!isValidIntRange(interfaceForm.value.cost.trim(), 1, 65535)) {
    interfaceDrawerErrors.value.cost = t('Cost must be an integer between 1 and 65535.')
  }

  const validTypes = ['broadcast', 'non-broadcast', 'point-to-point', 'point-to-multipoint']
  if (!validTypes.includes(interfaceForm.value.network_type)) {
    interfaceDrawerErrors.value.network_type = t('Select a valid network type.')
  }

  if (interfaceForm.value.hello_interval.trim()) {
    if (!isValidIntRange(interfaceForm.value.hello_interval.trim(), 1, 65535)) {
      interfaceDrawerErrors.value.hello_interval = t('Hello interval must be 1-65535 seconds.')
    }
  }

  if (interfaceForm.value.dead_interval.trim()) {
    if (!isValidIntRange(interfaceForm.value.dead_interval.trim(), 1, 65535)) {
      interfaceDrawerErrors.value.dead_interval = t('Dead interval must be 1-65535 seconds.')
    }
  }

  return Object.keys(interfaceDrawerErrors.value).length === 0
}

async function saveInterface() {
  if (!validateInterfaceForm()) return

  savingInterface.value = true
  interfaceDrawerError.value = { title: '', description: '' }

  try {
    const data: Record<string, any> = {
      interface: interfaceForm.value.interface.trim(),
      cost: interfaceForm.value.cost.trim(),
      network_type: interfaceForm.value.network_type,
      passive: interfaceForm.value.passive ? '1' : '0',
      enabled: interfaceForm.value.enabled ? '1' : '0'
    }

    if (interfaceForm.value.hello_interval.trim()) {
      data.hello_interval = interfaceForm.value.hello_interval.trim()
    }

    if (interfaceForm.value.dead_interval.trim()) {
      data.dead_interval = interfaceForm.value.dead_interval.trim()
    }

    const res = isEditingInterface.value
      ? await editOspfInterface(editingInterfaceName.value, data)
      : await addOspfInterface(interfaceForm.value.name.trim(), data)

    if (res?.validation) {
      const validationErrors = res.validation.errors || []
      const messages = validationErrors
        .map((ve: any) => `${ve.parameter}: ${ve.message}`)
        .filter(Boolean)
      interfaceDrawerError.value = {
        title: t('Validation Error'),
        description: messages.length > 0 ? messages.join(', ') : t('Please check your input.')
      }
      return
    }

    if (res?.error) {
      const errMsg =
        typeof res.error === 'string'
          ? res.error
          : (res.error as any)?.message || JSON.stringify(res.error)
      interfaceDrawerError.value = { title: t('Error'), description: errMsg }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: isEditingInterface.value ? Update : Add,
      kind: 'success'
    })

    closeInterfaceDrawer()
    await fetchOspfConfig()
  } catch (err: any) {
    interfaceDrawerError.value = {
      title: t('Error'),
      description: err?.message || t('Failed to add OSPF interface.')
    }
  } finally {
    savingInterface.value = false
  }
}

// ---- Delete Interface ----

function openDeleteInterfaceModal(iface: OspfInterfaceItem) {
  interfaceToDelete.value = iface
  showDeleteInterfaceModal.value = true
}

async function doDeleteInterface(): Promise<void> {
  if (!interfaceToDelete.value) return

  const res = await deleteOspfInterface(interfaceToDelete.value.name)

  if (res?.error) {
    const errMsg =
      typeof res.error === 'string'
        ? res.error
        : (res.error as any)?.message || JSON.stringify(res.error)
    throw new Error(errMsg)
  }

  notificationsStore.createNotification({
    title: Success,
    description: Delete,
    kind: 'success'
  })
}

function handleDeleteInterfaceClose() {
  showDeleteInterfaceModal.value = false
  interfaceToDelete.value = null
}

async function handleDeleteInterfaceReload() {
  interfaceToDelete.value = null
  await fetchOspfConfig()
}

// ---- Helpers ----

function networkTypeLabel(type: string): string {
  const found = networkTypeOptions.find((o) => o.value === type)
  return found ? found.label : type || '--'
}

// ---- Interface Fetching ----

async function fetchInterfaces() {
  try {
    const res = await listRoutingInterfaces()
    const data = (res?.result ?? res) as any
    routingInterfaces.value = data?.interfaces || []
  } catch {
    routingInterfaces.value = []
  }
}

// ---- Lifecycle ----

onMounted(() => {
  fetchOspfConfig()
  fetchOspfStatus()
  fetchInterfaces()
})
</script>

<template>
  <!-- ============================= -->
  <!-- PAGE HEADER                   -->
  <!-- ============================= -->
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'route']" class="mr-2 h-5 w-5" aria-hidden="true" />
    OSPF Configuration
  </NeHeading>
  <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
    {{
      t(
        'Configure Open Shortest Path First (OSPF) dynamic routing. Manage router identity, route redistribution, network advertisements, and interface-level OSPF parameters.'
      )
    }}
  </p>

  <!-- Fetch error -->
  <NeInlineNotification
    v-if="fetchError.title"
    kind="error"
    :title="fetchError.title"
    :description="fetchError.description"
    class="mb-6"
  />

  <!-- Loading skeleton -->
  <NeSkeleton v-if="loading" :lines="10" size="lg" />

  <template v-else>
    <!-- ============================= -->
    <!-- STATUS PANEL                  -->
    <!-- ============================= -->
    <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <h4 class="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        OSPF Runtime Status
      </h4>

      <NeSkeleton v-if="loadingStatus" :lines="2" size="sm" />

      <div v-else-if="ospfStatus" class="grid grid-cols-2 gap-x-8 gap-y-3 text-sm md:grid-cols-3 lg:grid-cols-4">
        <div>
          <span class="text-gray-500 dark:text-gray-400">{{ t('Protocol') }}</span>
          <p class="mt-1 font-medium text-gray-900 dark:text-gray-100">
            {{ ospfStatus.protocol || 'OSPFv2' }}
          </p>
        </div>
        <div>
          <span class="text-gray-500 dark:text-gray-400">{{ t('State') }}</span>
          <div class="mt-1">
            <NeBadge size="sm" :kind="statusBadgeKind" :text="statusLabel" />
          </div>
        </div>
        <div>
          <span class="text-gray-500 dark:text-gray-400">{{ t('Service') }}</span>
          <div class="mt-1">
            <NeBadge
              size="sm"
              :kind="ospfEnabled ? 'success' : 'secondary'"
              :text="ospfEnabled ? t('Enabled') : t('Disabled')"
            />
          </div>
        </div>
        <div v-if="ospfStatus.neighbors_summary">
          <span class="text-gray-500 dark:text-gray-400">{{ t('Neighbors') }}</span>
          <p class="mt-1 font-medium text-gray-900 dark:text-gray-100">
            {{ ospfStatus.neighbors_summary }}
          </p>
        </div>
      </div>

      <div v-else class="text-sm text-gray-500 dark:text-gray-400">
        {{ t('No OSPF status available. The OSPF daemon may not be running.') }}
      </div>
    </div>

    <!-- ============================= -->
    <!-- GLOBAL CONFIG SECTION         -->
    <!-- ============================= -->
    <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <h4 class="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Global Settings
      </h4>

      <!-- Global error -->
      <NeInlineNotification
        v-if="globalError.title"
        kind="error"
        :title="globalError.title"
        :description="globalError.description"
        class="mb-4"
      />

      <!-- Enable/Disable toggle -->
      <NeToggle
        v-model="ospfEnabled"
        :label="ospfEnabled ? t('Enabled') : t('Disabled')"
        :topLabel="t('OSPF Service')"
        class="mb-4"
      />

      <!-- Fields shown only when enabled -->
      <template v-if="ospfEnabled">
        <div class="mb-4 flex flex-col gap-4">
          <!-- Router ID -->
          <NeTextInput
            v-model="routerId"
            :label="t('Router ID')"
            :placeholder="t('e.g. 1.1.1.1')"
            :helperText="t('Unique router identifier in IPv4 format. Leave empty for auto-detection.')"
            :invalidMessage="routerIdError"
            :disabled="savingGlobal"
          />

          <!-- Redistribute toggles -->
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NeToggle
              v-model="redistributeConnected"
              :label="redistributeConnected ? t('Enabled') : t('Disabled')"
              :topLabel="t('Redistribute Connected')"
            />
            <NeToggle
              v-model="redistributeStatic"
              :label="redistributeStatic ? t('Enabled') : t('Disabled')"
              :topLabel="t('Redistribute Static')"
            />
            <NeToggle
              v-model="redistributeKernel"
              :label="redistributeKernel ? t('Enabled') : t('Disabled')"
              :topLabel="t('Redistribute Kernel')"
            />
          </div>

          <!-- Default-Information Originate -->
          <div class="mt-4">
            <h5 class="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Default Route Advertisement
            </h5>
            <div class="flex flex-col gap-3">
              <NeToggle
                v-model="defaultInfoOriginate"
                :label="defaultInfoOriginate ? t('Enabled') : t('Disabled')"
                :topLabel="t('Default-Information Originate')"
              />
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('Advertise a default route (0.0.0.0/0) into OSPF. Enable on hub routers so spokes learn the default route.') }}
              </p>
              <template v-if="defaultInfoOriginate">
                <NeToggle
                  v-model="defaultInfoAlways"
                  :label="defaultInfoAlways ? t('Always') : t('Only when default route exists')"
                  :topLabel="t('Always Advertise')"
                />
                <NeTextInput
                  v-model.trim="defaultInfoMetric"
                  :label="t('Metric')"
                  placeholder="e.g. 10"
                  :helperText="t('External metric for the advertised default route. Leave empty for default.')"
                  :optionalLabel="t('common.optional')"
                  optional
                />
              </template>
            </div>
          </div>
        </div>

        <!-- BFD (Bidirectional Forwarding Detection) -->
        <div class="mt-4 rounded-lg border border-gray-200 p-4 dark:border-gray-700">
          <h5 class="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            BFD (Fast Failure Detection)
          </h5>
          <p class="mb-3 text-xs text-gray-400 dark:text-gray-500">
            Sub-second OSPF neighbor failure detection. Without BFD, dead interval is typically 40s.
          </p>
          <div class="flex flex-col gap-3 sm:flex-row sm:gap-6">
            <NeToggle
              v-model="bfdEnabled"
              :label="bfdEnabled ? t('Enabled') : t('Disabled')"
              :topLabel="'BFD'"
            />
          </div>
          <div v-if="bfdEnabled" class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <NeTextInput
              v-model.trim="bfdMinRx"
              :label="t('Min Receive Interval (ms)')"
              placeholder="300"
              :helperText="t('50-60000ms, default 300')"
            />
            <NeTextInput
              v-model.trim="bfdMinTx"
              :label="t('Min Transmit Interval (ms)')"
              placeholder="300"
              :helperText="t('50-60000ms, default 300')"
            />
            <NeTextInput
              v-model.trim="bfdDetectMultiplier"
              :label="t('Detect Multiplier')"
              placeholder="3"
              :helperText="t('2-255, default 3')"
            />
          </div>
        </div>
      </template>

      <!-- Save global config button -->
      <div class="flex justify-end pt-2">
        <NeButton
          kind="primary"
          :loading="savingGlobal"
          :disabled="savingGlobal"
          @click.prevent="saveGlobalConfig"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('common.save') }}
        </NeButton>
      </div>
    </div>

    <!-- Sections below only visible when OSPF is enabled -->
    <template v-if="ospfEnabled">
      <!-- ============================= -->
      <!-- NETWORKS SECTION              -->
      <!-- ============================= -->
      <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <FontAwesomeIcon
              :icon="['fas', 'network-wired']"
              class="mr-1.5 h-3.5 w-3.5"
              aria-hidden="true"
            />
            Networks
          </h4>
          <NeButton kind="secondary" @click="openAddNetworkDrawer">
            <template #prefix>
              <FontAwesomeIcon
                :icon="['fas', 'circle-plus']"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </template>
            {{ t('Add Network') }}
          </NeButton>
        </div>

        <NeEmptyState
          v-if="networks.length === 0"
          :title="t('No OSPF networks configured')"
          :icon="['fas', 'network-wired']"
        >
          <NeButton kind="secondary" @click="openAddNetworkDrawer">
            <template #prefix>
              <FontAwesomeIcon
                :icon="['fas', 'circle-plus']"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </template>
            {{ t('Add Network') }}
          </NeButton>
        </NeEmptyState>

        <NeTable v-else cardBreakpoint="md" :ariaLabel="t('OSPF Networks')">
          <NeTableHead>
            <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Network') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Area') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="net in networks" :key="net.name">
              <NeTableCell :data-label="t('Name')">
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ net.name }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Network')">
                <code class="text-xs">{{ net.network }}</code>
              </NeTableCell>
              <NeTableCell :data-label="t('Area')">
                {{ net.area }}
              </NeTableCell>
              <NeTableCell :data-label="t('Status')">
                <NeBadge
                  size="sm"
                  :kind="net.enabled !== '0' ? 'success' : 'secondary'"
                  :text="net.enabled !== '0' ? t('Enabled') : t('Disabled')"
                />
              </NeTableCell>
              <NeTableCell :data-label="t('Actions')">
                <div class="-ml-2.5 flex gap-2 xl:ml-0 xl:justify-end">
                  <NeButton kind="tertiary" size="lg" @click="openEditNetworkDrawer(net)">
                    <template #prefix>
                      <FontAwesomeIcon
                        :icon="['fas', 'pen-to-square']"
                        class="h-4 w-4"
                        aria-hidden="true"
                      />
                    </template>
                    {{ t('common.edit') }}
                  </NeButton>
                  <NeButton kind="tertiary" size="lg" @click="openDeleteNetworkModal(net)">
                    <template #prefix>
                      <FontAwesomeIcon
                        :icon="['fas', 'trash']"
                        class="h-4 w-4"
                        aria-hidden="true"
                      />
                    </template>
                    {{ t('common.delete') }}
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>

      <!-- ============================= -->
      <!-- INTERFACES SECTION            -->
      <!-- ============================= -->
      <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Interfaces
          </h4>
          <NeButton kind="secondary" @click="openAddInterfaceDrawer">
            <template #prefix>
              <FontAwesomeIcon
                :icon="['fas', 'circle-plus']"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </template>
            {{ t('Add Interface') }}
          </NeButton>
        </div>

        <NeEmptyState
          v-if="interfaces.length === 0"
          :title="t('No OSPF interfaces configured')"
          :icon="['fas', 'network-wired']"
        >
          <NeButton kind="secondary" @click="openAddInterfaceDrawer">
            <template #prefix>
              <FontAwesomeIcon
                :icon="['fas', 'circle-plus']"
                class="h-4 w-4"
                aria-hidden="true"
              />
            </template>
            {{ t('Add Interface') }}
          </NeButton>
        </NeEmptyState>

        <NeTable v-else cardBreakpoint="md" :ariaLabel="t('OSPF Interfaces')">
          <NeTableHead>
            <NeTableHeadCell>{{ t('Name') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Interface') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Cost') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Network Type') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Hello / Dead') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Passive') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Status') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('Actions') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="iface in interfaces" :key="iface.name">
              <NeTableCell :data-label="t('Name')">
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ iface.name }}</span>
              </NeTableCell>
              <NeTableCell :data-label="t('Interface')">
                <code class="text-xs">{{ iface.interface }}</code>
              </NeTableCell>
              <NeTableCell :data-label="t('Cost')">
                {{ iface.cost || '--' }}
              </NeTableCell>
              <NeTableCell :data-label="t('Network Type')">
                {{ networkTypeLabel(iface.network_type || '') }}
              </NeTableCell>
              <NeTableCell :data-label="t('Hello / Dead')">
                {{ iface.hello_interval || '10' }}s / {{ iface.dead_interval || '40' }}s
              </NeTableCell>
              <NeTableCell :data-label="t('Passive')">
                <NeBadge
                  size="sm"
                  :kind="iface.passive === '1' ? 'success' : 'secondary'"
                  :text="iface.passive === '1' ? t('Yes') : t('No')"
                />
              </NeTableCell>
              <NeTableCell :data-label="t('Status')">
                <NeBadge
                  size="sm"
                  :kind="iface.enabled !== '0' ? 'success' : 'secondary'"
                  :text="iface.enabled !== '0' ? t('Enabled') : t('Disabled')"
                />
              </NeTableCell>
              <NeTableCell :data-label="t('Actions')">
                <div class="-ml-2.5 flex gap-2 xl:ml-0 xl:justify-end">
                  <NeButton kind="tertiary" size="lg" @click="openEditInterfaceDrawer(iface)">
                    <template #prefix>
                      <FontAwesomeIcon
                        :icon="['fas', 'pen-to-square']"
                        class="h-4 w-4"
                        aria-hidden="true"
                      />
                    </template>
                    {{ t('common.edit') }}
                  </NeButton>
                  <NeButton kind="tertiary" size="lg" @click="openDeleteInterfaceModal(iface)">
                    <template #prefix>
                      <FontAwesomeIcon
                        :icon="['fas', 'trash']"
                        class="h-4 w-4"
                        aria-hidden="true"
                      />
                    </template>
                    {{ t('common.delete') }}
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>
  </template>

  <!-- ============================= -->
  <!-- ADD NETWORK DRAWER            -->
  <!-- ============================= -->
  <NeSideDrawer
    :isShown="showNetworkDrawer"
    :title="isEditingNetwork ? t('Edit OSPF Network') : t('Add OSPF Network')"
    :closeAriaLabel="t('common.close')"
    @close="closeNetworkDrawer"
  >
    <NeInlineNotification
      v-if="networkDrawerError.title"
      kind="error"
      :title="networkDrawerError.title"
      :description="networkDrawerError.description"
      class="mb-4"
    />

    <form class="space-y-5" @submit.prevent="saveNetwork">
      <!-- UCI Section Name -->
      <NeTextInput
        v-model="networkForm.name"
        :label="t('Name')"
        :placeholder="t('e.g. lan_network')"
        :helperText="t('Unique UCI section name (letters, numbers, underscores only).')"
        :disabled="isEditingNetwork"
        :invalidMessage="networkDrawerErrors.name"
      />

      <!-- Network CIDR -->
      <NeTextInput
        v-model="networkForm.network"
        :label="t('Network (CIDR)')"
        :placeholder="t('e.g. 10.0.0.0/8 or 2001:db8::/32')"
        :helperText="t('IPv4 or IPv6 network in CIDR notation to advertise via OSPF.')"
        :invalidMessage="networkDrawerErrors.network"
      />

      <!-- Area -->
      <NeTextInput
        v-model="networkForm.area"
        :label="t('Area')"
        type="number"
        :placeholder="t('0')"
        :helperText="t('OSPF area number (0-4294967295). Area 0 is the backbone.')"
        :invalidMessage="networkDrawerErrors.area"
      />

      <!-- Enabled toggle -->
      <NeToggle
        v-model="networkForm.enabled"
        :label="networkForm.enabled ? t('Enabled') : t('Disabled')"
        :topLabel="t('Status')"
      />

      <!-- Action buttons -->
      <div class="flex justify-end gap-3 pt-2">
        <NeButton kind="tertiary" @click.prevent="closeNetworkDrawer">
          {{ t('common.cancel') }}
        </NeButton>
        <NeButton
          kind="primary"
          :loading="savingNetwork"
          :disabled="savingNetwork"
          @click.prevent="saveNetwork"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', isEditingNetwork ? 'floppy-disk' : 'circle-plus']" class="h-4 w-4" />
          </template>
          {{ isEditingNetwork ? t('common.save') : t('Add Network') }}
        </NeButton>
      </div>
    </form>
  </NeSideDrawer>

  <!-- ============================= -->
  <!-- ADD INTERFACE DRAWER          -->
  <!-- ============================= -->
  <NeSideDrawer
    :isShown="showInterfaceDrawer"
    :title="isEditingInterface ? t('Edit OSPF Interface') : t('Add OSPF Interface')"
    :closeAriaLabel="t('common.close')"
    @close="closeInterfaceDrawer"
  >
    <NeInlineNotification
      v-if="interfaceDrawerError.title"
      kind="error"
      :title="interfaceDrawerError.title"
      :description="interfaceDrawerError.description"
      class="mb-4"
    />

    <form class="space-y-5" @submit.prevent="saveInterface">
      <!-- UCI Section Name -->
      <NeTextInput
        v-model="interfaceForm.name"
        :label="t('Name')"
        :placeholder="t('e.g. eth0_ospf')"
        :disabled="isEditingInterface"
        :helperText="t('Unique UCI section name (letters, numbers, underscores only).')"
        :invalidMessage="interfaceDrawerErrors.name"
      />

      <!-- Interface — dropdown with bond + WAN interfaces -->
      <div>
        <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">
          {{ t('Interface') }}
        </label>
        <select
          v-model="interfaceForm.interface"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
        >
          <option value="">{{ t('-- Select Interface --') }}</option>
          <optgroup v-if="routingInterfaces.filter(i => i.type === 'bond').length" :label="t('Bonding Interfaces')">
            <option v-for="iface in routingInterfaces.filter(i => i.type === 'bond')" :key="iface.name" :value="iface.name">
              {{ iface.label }}
            </option>
          </optgroup>
          <optgroup v-if="routingInterfaces.filter(i => i.type === 'wan').length" :label="t('WAN / LAN Interfaces')">
            <option v-for="iface in routingInterfaces.filter(i => i.type === 'wan')" :key="iface.name" :value="iface.name">
              {{ iface.label }}
            </option>
          </optgroup>
        </select>
        <p
          v-if="interfaceDrawerErrors.interface"
          class="mt-1 text-sm text-rose-700 dark:text-rose-400"
        >
          {{ interfaceDrawerErrors.interface }}
        </p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ t('The network interface to run OSPF on. Use bonding interfaces for SD-WAN overlay routing.') }}
        </p>
      </div>

      <!-- Cost -->
      <NeTextInput
        v-model="interfaceForm.cost"
        :label="t('Cost')"
        type="number"
        :placeholder="t('10')"
        :helperText="t('OSPF interface cost metric (1-65535). Lower cost paths are preferred.')"
        :invalidMessage="interfaceDrawerErrors.cost"
      />

      <!-- Network Type -->
      <div>
        <label class="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">
          {{ t('Network Type') }}
        </label>
        <select
          v-model="interfaceForm.network_type"
          class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
        >
          <option v-for="opt in networkTypeOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
        <p
          v-if="interfaceDrawerErrors.network_type"
          class="mt-1 text-sm text-rose-700 dark:text-rose-400"
        >
          {{ interfaceDrawerErrors.network_type }}
        </p>
        <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {{ t('OSPF network type for this interface.') }}
        </p>
      </div>

      <!-- Hello / Dead intervals in a grid -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model="interfaceForm.hello_interval"
          :label="t('Hello Interval')"
          type="number"
          :placeholder="t('10')"
          :helperText="t('Seconds between hello packets (1-65535). Optional.')"
          :invalidMessage="interfaceDrawerErrors.hello_interval"
          optional
          :optionalLabel="t('common.optional')"
        />
        <NeTextInput
          v-model="interfaceForm.dead_interval"
          :label="t('Dead Interval')"
          type="number"
          :placeholder="t('40')"
          :helperText="t('Seconds before neighbor declared dead (1-65535). Optional.')"
          :invalidMessage="interfaceDrawerErrors.dead_interval"
          optional
          :optionalLabel="t('common.optional')"
        />
      </div>

      <!-- Passive toggle -->
      <NeToggle
        v-model="interfaceForm.passive"
        :label="interfaceForm.passive ? t('Yes') : t('No')"
        :topLabel="t('Passive Interface')"
      />

      <!-- Enabled toggle -->
      <NeToggle
        v-model="interfaceForm.enabled"
        :label="interfaceForm.enabled ? t('Enabled') : t('Disabled')"
        :topLabel="t('Status')"
      />

      <!-- Action buttons -->
      <div class="flex justify-end gap-3 pt-2">
        <NeButton kind="tertiary" @click.prevent="closeInterfaceDrawer">
          {{ t('common.cancel') }}
        </NeButton>
        <NeButton
          kind="primary"
          :loading="savingInterface"
          :disabled="savingInterface"
          @click.prevent="saveInterface"
        >
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', isEditingInterface ? 'floppy-disk' : 'circle-plus']" class="h-4 w-4" />
          </template>
          {{ isEditingInterface ? t('common.save') : t('Add Interface') }}
        </NeButton>
      </div>
    </form>
  </NeSideDrawer>

  <!-- ============================= -->
  <!-- DELETE NETWORK MODAL          -->
  <!-- ============================= -->
  <DeleteModal
    :visible="showDeleteNetworkModal"
    :title="t('Delete Network')"
    :deleteButtonLabel="t('Delete Network')"
    :errorNotificationTitle="t('Cannot delete network')"
    :deleteFunction="doDeleteNetwork"
    @close="handleDeleteNetworkClose"
    @reload-data="handleDeleteNetworkReload"
  >
    <template v-if="networkToDelete">
      {{ t('Are you sure you want to delete OSPF network') }}
      <strong>{{ networkToDelete.name }}</strong>
      (<code class="text-xs">{{ networkToDelete.network }}</code>, Area {{ networkToDelete.area }})?
      {{ t('This action cannot be undone.') }}
    </template>
  </DeleteModal>

  <!-- ============================= -->
  <!-- DELETE INTERFACE MODAL        -->
  <!-- ============================= -->
  <DeleteModal
    :visible="showDeleteInterfaceModal"
    :title="t('Delete Interface')"
    :deleteButtonLabel="t('Delete Interface')"
    :errorNotificationTitle="t('Cannot delete interface')"
    :deleteFunction="doDeleteInterface"
    @close="handleDeleteInterfaceClose"
    @reload-data="handleDeleteInterfaceReload"
  >
    <template v-if="interfaceToDelete">
      {{ t('Are you sure you want to delete OSPF interface configuration') }}
      <strong>{{ interfaceToDelete.name }}</strong>
      (<code class="text-xs">{{ interfaceToDelete.interface }}</code>)?
      {{ t('This action cannot be undone.') }}
    </template>
  </DeleteModal>
</template>
