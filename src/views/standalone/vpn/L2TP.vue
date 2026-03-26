<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  Phase 4.2: L2TP Tunnel Management — BGP design language (Client + Server tabs)
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTunnels } from '@/composables/useTunnels'
import { useNotificationsStore } from '@/stores/notifications'
import { useTabs } from '@/composables/useTabs'
import { Success, Saved, Add, Delete } from '@/lib/tost'
import DeleteModal from '@/components/DeleteModal.vue'
import {
  NeHeading,
  NeButton,
  NeBadge,
  NeTabs,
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
  NeTooltip
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Types ----

interface L2tpClient {
  interface_name: string
  server: string
  username: string
  password: string
  service?: string
  status?: string
}

interface L2tpServerConfig {
  service: string
  ip_start: string
  ip_end: string
  local_ip: string
  username: string
  password: string
  mru: string
  mtu: string
  lcp_interval: string
  lcp_failure: string
  chap: string
  pap: string
  auth: string
  require_mschap_v2: string
  require_chap: string
  require_pap: string
  defailtroute: string
  ipdefault: string
  proxyarp: string
  client?: Array<{ ifname: string; ip: string; status: string }>
}

// ---- Composables ----

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { listL2tpClient, addL2tpClient, deleteL2tpClient, getL2tpServer, setL2tpServer } = useTunnels()

const { tabs, selectedTab } = useTabs([
  { name: 'client', label: 'Client Tunnel' },
  { name: 'server', label: 'Server Tunnel' }
])

// ======== CLIENT STATE ========

const clientLoading = ref(true)
const clientSaving = ref(false)
const clients = ref<L2tpClient[]>([])
const clientFetchError = ref({ title: '', description: '' })

// Client drawer
const showClientDrawer = ref(false)
const clientDrawerError = ref({ title: '', description: '' })
const clientErrorBag = ref<Record<string, string>>({})

// Client form
const clientFormService = ref(true)
const clientFormInterfaceName = ref('')
const clientFormServer = ref('')
const clientFormUsername = ref('')
const clientFormPassword = ref('')

// Client delete
const showClientDelete = ref(false)
const deletingClientName = ref('')

// ======== SERVER STATE ========

const serverLoading = ref(true)
const serverSaving = ref(false)
const serverConfig = ref<L2tpServerConfig | null>(null)
const serverFetchError = ref({ title: '', description: '' })
const serverError = ref({ title: '', description: '' })
const serverErrorBag = ref<Record<string, string>>({})

// Server drawer
const showServerDrawer = ref(false)
const serverDrawerMode = ref<'add' | 'edit'>('add')

// Server form
const srvService = ref(false)
const srvIpStart = ref('')
const srvIpEnd = ref('')
const srvLocalIp = ref('')
const srvUsername = ref('')
const srvPassword = ref('')
const srvMru = ref('1440')
const srvMtu = ref('1440')
const srvLcpInterval = ref('20')
const srvLcpFailure = ref('5')
const srvChap = ref(true)
const srvPap = ref(true)
const srvAuth = ref(false)
const srvRequireMschapV2 = ref(true)
const srvRequireChap = ref(true)
const srvRequirePap = ref(true)
const srvDefailtroute = ref(false)
const srvIpdefault = ref(false)
const srvProxyarp = ref(true)

// ---- Helpers ----

/** Wait for goahead to recover after network restart (set/delete triggers /etc/init.d/network restart) */
async function waitForApi(retries = 5, delayMs = 3000): Promise<void> {
  for (let i = 0; i < retries; i++) {
    await new Promise((r) => setTimeout(r, delayMs))
    try {
      const res = await listL2tpClient()
      if (res.data.code === 200) return
    } catch {
      // API not ready yet, retry
    }
  }
}

// ---- Validation Helpers ----

const ipv4Regex =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

function isValidIPv4(ip: string): boolean {
  return ipv4Regex.test(ip.trim())
}

function isValidNumRange(val: string, min: number, max: number): boolean {
  const n = parseInt(val, 10)
  return !isNaN(n) && n >= min && n <= max
}

function ipToNumber(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0
}

// ======== CLIENT LOGIC ========

function validateClient(): boolean {
  clientErrorBag.value = {}

  if (!clientFormInterfaceName.value.trim()) {
    clientErrorBag.value.interfaceName = 'Interface Name is required.'
  } else if (!/^[a-zA-Z0-9_]{1,32}$/.test(clientFormInterfaceName.value.trim())) {
    clientErrorBag.value.interfaceName = 'Only letters, numbers, and underscores (max 32 chars).'
  }

  if (!clientFormServer.value.trim()) {
    clientErrorBag.value.server = 'Server IP is required.'
  } else if (!isValidIPv4(clientFormServer.value)) {
    clientErrorBag.value.server = 'Enter a valid IPv4 address.'
  }

  if (!clientFormUsername.value.trim()) {
    clientErrorBag.value.username = 'Username is required.'
  }

  if (!clientFormPassword.value.trim()) {
    clientErrorBag.value.password = 'Password is required.'
  }

  return Object.keys(clientErrorBag.value).length === 0
}

async function fetchClients() {
  clientLoading.value = true
  clientFetchError.value = { title: '', description: '' }
  try {
    const res = await listL2tpClient()
    if (res.data.code === 200) {
      clients.value = Array.isArray(res.data.data) ? res.data.data : []
    } else {
      clientFetchError.value = { title: 'Error', description: 'Failed to load L2TP client tunnels.' }
    }
  } catch (err: any) {
    clientFetchError.value = { title: 'Error', description: err?.message || 'Failed to load L2TP client tunnels.' }
  } finally {
    clientLoading.value = false
  }
}

function openAddClientDrawer() {
  clientFormService.value = true
  clientFormInterfaceName.value = ''
  clientFormServer.value = ''
  clientFormUsername.value = ''
  clientFormPassword.value = ''
  clientDrawerError.value = { title: '', description: '' }
  clientErrorBag.value = {}
  showClientDrawer.value = true
}

async function saveClient() {
  clientDrawerError.value = { title: '', description: '' }
  if (!validateClient()) return

  clientSaving.value = true
  try {
    const payload = {
      service: clientFormService.value ? 'enable' : 'disable',
      interface_name: clientFormInterfaceName.value.trim(),
      server: clientFormServer.value.trim(),
      username: clientFormUsername.value.trim(),
      password: clientFormPassword.value.trim()
    }

    const res = await addL2tpClient(payload)
    if (res.data.code === 200) {
      notificationsStore.createNotification({ title: Success, description: Add, kind: 'success' })
      showClientDrawer.value = false
      await waitForApi()
      // Retry fetch — network restart may delay data availability
      for (let attempt = 0; attempt < 3; attempt++) {
        await fetchClients()
        if (clients.value.length > 0) break
        await new Promise((r) => setTimeout(r, 2000))
      }
    } else {
      clientDrawerError.value = { title: 'Error', description: 'Failed to save L2TP client tunnel.' }
    }
  } catch (err: any) {
    clientDrawerError.value = { title: 'Error', description: err?.message || 'Failed to save.' }
  } finally {
    clientSaving.value = false
  }
}

function confirmDeleteClient(interfaceName: string) {
  deletingClientName.value = interfaceName
  showClientDelete.value = true
}

async function doDeleteClient() {
  const res = await deleteL2tpClient({ interface_name: deletingClientName.value })
  if (res.data.code !== 200) {
    throw new Error(res.data.message || 'Failed to delete L2TP client tunnel.')
  }
}

async function onClientDeleted() {
  notificationsStore.createNotification({ title: Success, description: Delete, kind: 'success' })
  await waitForApi()
  // Retry fetch after delete — network restart may delay
  for (let attempt = 0; attempt < 3; attempt++) {
    await fetchClients()
    if (!clients.value.find(c => c.interface_name === deletingClientName.value)) break
    await new Promise((r) => setTimeout(r, 2000))
  }
}

// ======== SERVER LOGIC ========

function openAddServerDrawer() {
  serverDrawerMode.value = 'add'
  srvService.value = true
  srvIpStart.value = ''
  srvIpEnd.value = ''
  srvLocalIp.value = ''
  srvUsername.value = ''
  srvPassword.value = ''
  srvMru.value = '1440'
  srvMtu.value = '1440'
  srvLcpInterval.value = '20'
  srvLcpFailure.value = '5'
  srvChap.value = false
  srvPap.value = false
  srvAuth.value = false
  srvRequireMschapV2.value = false
  srvRequireChap.value = false
  srvRequirePap.value = false
  srvDefailtroute.value = false
  srvIpdefault.value = false
  srvProxyarp.value = false
  serverErrorBag.value = {}
  serverError.value = { title: '', description: '' }
  showServerDrawer.value = true
}

function openEditServerDrawer() {
  serverDrawerMode.value = 'edit'
  serverErrorBag.value = {}
  serverError.value = { title: '', description: '' }
  showServerDrawer.value = true
}

function yesNo(val: boolean): string {
  return val ? 'yes' : 'no'
}

function isYes(val: string | undefined): boolean {
  return val === 'yes'
}

async function fetchServer() {
  serverLoading.value = true
  serverFetchError.value = { title: '', description: '' }
  try {
    const res = await getL2tpServer()
    if (res.data.code === 200) {
      const d = res.data.data
      const cfg = Array.isArray(d) ? d[0] : d
      if (cfg) {
        serverConfig.value = cfg
        srvService.value = cfg.service === 'enable'
        srvIpStart.value = cfg.ip_start || ''
        srvIpEnd.value = cfg.ip_end || ''
        srvLocalIp.value = cfg.local_ip || ''
        srvUsername.value = cfg.username || ''
        srvPassword.value = cfg.password || ''
        srvMru.value = cfg.mru || '1440'
        srvMtu.value = cfg.mtu || '1440'
        srvLcpInterval.value = cfg.lcp_interval || '20'
        srvLcpFailure.value = cfg.lcp_failure || '5'
        srvChap.value = isYes(cfg.chap)
        srvPap.value = isYes(cfg.pap)
        srvAuth.value = isYes(cfg.auth)
        srvRequireMschapV2.value = isYes(cfg.require_mschap_v2)
        srvRequireChap.value = isYes(cfg.require_chap)
        srvRequirePap.value = isYes(cfg.require_pap)
        srvDefailtroute.value = isYes(cfg.defailtroute)
        srvIpdefault.value = isYes(cfg.ipdefault)
        srvProxyarp.value = isYes(cfg.proxyarp)
      }
    } else {
      serverFetchError.value = { title: 'Error', description: 'Failed to load L2TP server config.' }
    }
  } catch (err: any) {
    serverFetchError.value = { title: 'Error', description: err?.message || 'Failed to load L2TP server config.' }
  } finally {
    serverLoading.value = false
  }
}

function validateServer(): boolean {
  serverErrorBag.value = {}

  if (srvIpStart.value.trim() && !isValidIPv4(srvIpStart.value)) {
    serverErrorBag.value.ipStart = 'Enter a valid IPv4 address.'
  }
  if (srvIpEnd.value.trim() && !isValidIPv4(srvIpEnd.value)) {
    serverErrorBag.value.ipEnd = 'Enter a valid IPv4 address.'
  }
  if (srvLocalIp.value.trim() && !isValidIPv4(srvLocalIp.value)) {
    serverErrorBag.value.localIp = 'Enter a valid IPv4 address.'
  }

  // Numeric range validation (matching backend ranges)
  if (srvMtu.value.trim() && !isValidNumRange(srvMtu.value, 128, 9000)) {
    serverErrorBag.value.mtu = 'MTU must be between 128 and 9000.'
  }
  if (srvMru.value.trim() && !isValidNumRange(srvMru.value, 128, 9000)) {
    serverErrorBag.value.mru = 'MRU must be between 128 and 9000.'
  }
  if (srvLcpInterval.value.trim() && !isValidNumRange(srvLcpInterval.value, 0, 300)) {
    serverErrorBag.value.lcpInterval = 'LCP Interval must be between 0 and 300.'
  }
  if (srvLcpFailure.value.trim() && !isValidNumRange(srvLcpFailure.value, 0, 300)) {
    serverErrorBag.value.lcpFailure = 'LCP Failure must be between 0 and 300.'
  }

  // IP pool cross-validation
  if (
    !serverErrorBag.value.ipStart &&
    !serverErrorBag.value.ipEnd &&
    srvIpStart.value.trim() &&
    srvIpEnd.value.trim()
  ) {
    if (ipToNumber(srvIpStart.value) > ipToNumber(srvIpEnd.value)) {
      serverErrorBag.value.ipEnd = 'Must be >= IP Pool Start.'
    }
  }

  return Object.keys(serverErrorBag.value).length === 0
}

async function saveServer() {
  serverError.value = { title: '', description: '' }
  if (!validateServer()) return

  serverSaving.value = true
  try {
    const payload: Record<string, string> = {
      service: srvService.value ? 'enable' : 'disable',
      ip_start: srvIpStart.value.trim(),
      ip_end: srvIpEnd.value.trim(),
      local_ip: srvLocalIp.value.trim(),
      username: srvUsername.value.trim(),
      password: srvPassword.value.trim(),
      mru: srvMru.value.trim(),
      mtu: srvMtu.value.trim(),
      lcp_interval: srvLcpInterval.value.trim(),
      lcp_failure: srvLcpFailure.value.trim(),
      chap: yesNo(srvChap.value),
      pap: yesNo(srvPap.value),
      auth: yesNo(srvAuth.value),
      require_mschap_v2: yesNo(srvRequireMschapV2.value),
      require_chap: yesNo(srvRequireChap.value),
      require_pap: yesNo(srvRequirePap.value),
      defailtroute: yesNo(srvDefailtroute.value),
      ipdefault: yesNo(srvIpdefault.value),
      proxyarp: yesNo(srvProxyarp.value)
    }

    const res = await setL2tpServer(payload)
    if (res.data.code === 200) {
      notificationsStore.createNotification({ title: Success, description: Saved, kind: 'success' })
      showServerDrawer.value = false
      await waitForApi()
      await fetchServer()
    } else {
      serverError.value = { title: 'Error', description: 'Failed to save L2TP server configuration.' }
    }
  } catch (err: any) {
    serverError.value = { title: 'Error', description: err?.message || 'Failed to save.' }
  } finally {
    serverSaving.value = false
  }
}

async function deleteServerConfig() {
  serverSaving.value = true
  try {
    const payload: Record<string, string> = {
      service: 'disable',
      ip_start: '',
      ip_end: '',
      local_ip: '',
      username: '',
      password: '',
      mru: '',
      mtu: '',
      lcp_interval: '',
      lcp_failure: '',
      chap: 'no',
      pap: 'no',
      auth: 'no',
      require_mschap_v2: 'no',
      require_chap: 'no',
      require_pap: 'no',
      defailtroute: 'no',
      ipdefault: 'no',
      proxyarp: 'no'
    }
    const res = await setL2tpServer(payload)
    if (res.data.code === 200) {
      notificationsStore.createNotification({ title: Success, description: Delete, kind: 'success' })
      await waitForApi()
      await fetchServer()
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to delete.', kind: 'error' })
  } finally {
    serverSaving.value = false
  }
}

// ---- Lifecycle ----

onMounted(() => {
  fetchClients()
  fetchServer()
})
</script>

<template>
  <!-- Page Header -->
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'right-left']" class="mr-2 h-5 w-5" aria-hidden="true" />
    L2TP
  </NeHeading>
  <p class="mb-6 max-w-3xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Configure L2TP client tunnels for connecting to remote VPN servers, and manage the
    L2TP server for accepting incoming connections with PPP authentication.
  </p>

  <!-- Tabs -->
  <NeTabs
    :tabs="tabs"
    :selected="selectedTab"
    :srTabsLabel="t('ne_tabs.tabs')"
    :srSelectTabLabel="t('ne_tabs.select_a_tab')"
    @selectTab="selectedTab = $event"
    class="mb-8"
  />

  <!-- ===================== CLIENT TAB ===================== -->
  <template v-if="selectedTab === 'client'">
    <template v-if="clientLoading">
      <NeSkeleton :lines="6" />
    </template>

    <template v-else>
      <NeInlineNotification
        v-if="clientFetchError.title"
        kind="error"
        :title="clientFetchError.title"
        :description="clientFetchError.description"
        class="mb-4"
      />

      <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Client Tunnels</h4>
          <NeButton kind="primary" @click="openAddClientDrawer">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Add Client Tunnel
          </NeButton>
        </div>

        <NeEmptyState
          v-if="clients.length === 0"
          :title="t('No L2TP client tunnels configured')"
          :description="t('Add a client tunnel to connect to a remote L2TP server.')"
          :icon="['fas', 'right-left']"
          class="py-6"
        />

        <NeTable v-else cardBreakpoint="md" ariaLabel="L2TP Client Tunnels Table">
          <NeTableHead>
            <NeTableHeadCell>#</NeTableHeadCell>
            <NeTableHeadCell>Interface Name</NeTableHeadCell>
            <NeTableHeadCell>Server</NeTableHeadCell>
            <NeTableHeadCell>Username</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
            <NeTableHeadCell>Actions</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="(client, index) in clients" :key="client.interface_name">
              <NeTableCell data-label="#">{{ Number(index) + 1 }}</NeTableCell>
              <NeTableCell data-label="Interface Name">
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ client.interface_name }}</span>
              </NeTableCell>
              <NeTableCell data-label="Server">
                <span class="font-mono text-sm">{{ client.server }}</span>
              </NeTableCell>
              <NeTableCell data-label="Username">{{ client.username }}</NeTableCell>
              <NeTableCell data-label="Status">
                <NeBadge
                  :kind="client.status === 'connected' ? 'success' : client.status === 'disconnect' ? 'error' : 'secondary'"
                  :text="client.status || 'unknown'"
                />
              </NeTableCell>
              <NeTableCell data-label="Actions">
                <div class="flex items-center gap-2">
                  <NeButton size="sm" kind="tertiary" @click="confirmDeleteClient(client.interface_name)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>
  </template>

  <!-- ===================== SERVER TAB ===================== -->
  <template v-if="selectedTab === 'server'">
    <template v-if="serverLoading">
      <NeSkeleton :lines="6" />
    </template>

    <template v-else>
      <NeInlineNotification
        v-if="serverFetchError.title"
        kind="error"
        :title="serverFetchError.title"
        :description="serverFetchError.description"
        class="mb-4"
      />

      <!-- Server Tunnel Table -->
      <div class="mb-6 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div class="mb-4 flex items-center justify-between">
          <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Server Tunnel</h4>
          <NeButton kind="primary" @click="openAddServerDrawer" v-if="!serverConfig?.username && !serverConfig?.ip_start">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
            </template>
            Add Server Tunnel
          </NeButton>
        </div>

        <NeEmptyState
          v-if="!serverConfig?.username && !serverConfig?.ip_start"
          title="No L2TP server tunnel configured"
          description="Add a server tunnel to accept incoming L2TP connections."
          :icon="['fas', 'server']"
          class="py-6"
        />

        <template v-else>
          <NeTable cardBreakpoint="md" ariaLabel="L2TP Server Tunnel Table">
            <NeTableHead>
              <NeTableHeadCell>#</NeTableHeadCell>
              <NeTableHeadCell>IP Start</NeTableHeadCell>
              <NeTableHeadCell>IP End</NeTableHeadCell>
              <NeTableHeadCell>User Name</NeTableHeadCell>
              <NeTableHeadCell>Password</NeTableHeadCell>
              <NeTableHeadCell>Service</NeTableHeadCell>
              <NeTableHeadCell>Actions</NeTableHeadCell>
            </NeTableHead>
            <NeTableBody>
              <NeTableRow>
                <NeTableCell data-label="#">1</NeTableCell>
                <NeTableCell data-label="IP Start">{{ serverConfig?.ip_start || '-' }}</NeTableCell>
                <NeTableCell data-label="IP End">{{ serverConfig?.ip_end || '-' }}</NeTableCell>
                <NeTableCell data-label="User Name">{{ serverConfig?.username || '-' }}</NeTableCell>
                <NeTableCell data-label="Password">••••••••</NeTableCell>
                <NeTableCell data-label="Service">
                  <NeBadge
                    :kind="serverConfig?.service === 'enable' ? 'success' : 'secondary'"
                    :text="serverConfig?.service === 'enable' ? 'Enabled' : 'Disabled'"
                  />
                </NeTableCell>
                <NeTableCell data-label="Actions">
                  <div class="flex items-center gap-2">
                    <NeButton size="sm" kind="tertiary" @click="openEditServerDrawer">
                      <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4 text-primary-600 dark:text-primary-400" aria-hidden="true" />
                      Edit
                    </NeButton>
                    <NeButton size="sm" kind="tertiary" @click="deleteServerConfig">
                      <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                      Delete
                    </NeButton>
                  </div>
                </NeTableCell>
              </NeTableRow>
            </NeTableBody>
          </NeTable>
        </template>
      </div>

      <!-- Client List Table -->
      <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <h4 class="mb-4 text-sm font-semibold text-gray-900 dark:text-gray-100">Client List</h4>

        <NeEmptyState
          v-if="!serverConfig?.client || serverConfig.client.length === 0"
          title="No connected clients"
          description="Clients will appear here when they connect to the L2TP server."
          :icon="['fas', 'users']"
          class="py-6"
        />

        <NeTable v-else cardBreakpoint="md" ariaLabel="L2TP Connected Clients">
          <NeTableHead>
            <NeTableHeadCell>Interface Name</NeTableHeadCell>
            <NeTableHeadCell>IP Address</NeTableHeadCell>
            <NeTableHeadCell>Status</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="c in serverConfig.client" :key="c.ifname">
              <NeTableCell data-label="Interface Name">
                <span class="font-medium text-gray-900 dark:text-gray-100">{{ c.ifname }}</span>
              </NeTableCell>
              <NeTableCell data-label="IP Address">
                <span class="font-mono text-sm">{{ c.ip }}</span>
              </NeTableCell>
              <NeTableCell data-label="Status">
                <NeBadge
                  :kind="c.status === 'connected' ? 'success' : 'error'"
                  :text="c.status"
                />
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </div>
    </template>
  </template>

  <!-- Server Side Drawer -->
  <NeSideDrawer
    :isShown="showServerDrawer"
    :title="serverDrawerMode === 'add' ? 'Add Server L2TP' : 'Edit Server L2TP'"
    :closeAriaLabel="t('common.close')"
    @close="showServerDrawer = false"
  >
    <NeInlineNotification
      v-if="serverError.title"
      kind="error"
      :title="serverError.title"
      :description="serverError.description"
      class="mb-4"
    />

    <div class="space-y-5">
      <NeToggle
        v-model="srvService"
        :label="srvService ? 'Enable' : 'Disable'"
        :topLabel="'Service'"
        :disabled="serverSaving"
      />

      <NeTextInput
        v-model.trim="srvIpStart"
        label="IP Start"
        placeholder="Enter IP Start"
        :invalidMessage="serverErrorBag.ipStart"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>Starting IP address for the L2TP client pool.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvIpEnd"
        label="IP End"
        placeholder="Enter IP End"
        :invalidMessage="serverErrorBag.ipEnd"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>Ending IP address for the L2TP client pool.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvLocalIp"
        label="Local IP"
        placeholder="Enter Local IP"
        :invalidMessage="serverErrorBag.localIp"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>Local IP address for the L2TP server endpoint.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvUsername"
        label="User Name"
        placeholder="Enter User Name"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>PPP username for client authentication.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvPassword"
        label="Password"
        placeholder="Enter Password"
        isPassword
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>PPP password for client authentication.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvMru"
        label="MRU"
        placeholder="Enter MRU (64-65535)"
        :invalidMessage="serverErrorBag.mru"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>Maximum Receive Unit size.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvMtu"
        label="MTU"
        placeholder="Enter MTU (64-65535)"
        :invalidMessage="serverErrorBag.mtu"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>Maximum Transmission Unit size.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvLcpInterval"
        label="LCP Interval"
        placeholder="Enter LCP Interval (0-65535)"
        :invalidMessage="serverErrorBag.lcpInterval"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>LCP echo request interval in seconds.</template></NeTooltip>
        </template>
      </NeTextInput>

      <NeTextInput
        v-model.trim="srvLcpFailure"
        label="LCP Failure"
        placeholder="Enter LCP Failure (0-1440)"
        :invalidMessage="serverErrorBag.lcpFailure"
        :disabled="serverSaving"
      >
        <template #tooltip>
          <NeTooltip><template #content>Number of LCP echo failures before disconnect.</template></NeTooltip>
        </template>
      </NeTextInput>

      <!-- Authentication checkboxes (matching reference UI layout) -->
      <div class="grid grid-cols-2 gap-3">
        <NeToggle v-model="srvChap" label="Chap" :disabled="serverSaving" />
        <NeToggle v-model="srvPap" label="Pap" :disabled="serverSaving" />
        <NeToggle v-model="srvAuth" label="Auth" :disabled="serverSaving" />
        <NeToggle v-model="srvRequireMschapV2" label="Require MSCHAP v2" :disabled="serverSaving" />
        <NeToggle v-model="srvRequireChap" label="Require CHAP" :disabled="serverSaving" />
        <NeToggle v-model="srvRequirePap" label="Require PAP" :disabled="serverSaving" />
        <NeToggle v-model="srvDefailtroute" label="Default Route" :disabled="serverSaving" />
        <NeToggle v-model="srvIpdefault" label="IP Default" :disabled="serverSaving" />
        <NeToggle v-model="srvProxyarp" label="Proxy ARP" :disabled="serverSaving" />
      </div>
    </div>

    <hr class="my-8 border-gray-200 dark:border-gray-700" />
    <div class="flex justify-end gap-3">
      <NeButton kind="tertiary" size="lg" @click.prevent="showServerDrawer = false" :disabled="serverSaving">
        {{ t('common.cancel') }}
      </NeButton>
      <NeButton kind="primary" size="lg" @click.prevent="saveServer" :disabled="serverSaving" :loading="serverSaving">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('common.save') }}
      </NeButton>
    </div>
  </NeSideDrawer>

  <!-- Client Side Drawer -->
  <NeSideDrawer
    :isShown="showClientDrawer"
    title="Add L2TP Client Tunnel"
    :closeAriaLabel="t('common.close')"
    @close="showClientDrawer = false"
  >
    <NeInlineNotification
      v-if="clientDrawerError.title"
      kind="error"
      :title="clientDrawerError.title"
      :description="clientDrawerError.description"
      class="mb-4"
    />

    <div class="space-y-5">
      <NeToggle
        v-model="clientFormService"
        :label="clientFormService ? 'Enabled' : 'Disabled'"
        :topLabel="'Service'"
        :disabled="clientSaving"
      />

      <NeTextInput
        v-model.trim="clientFormInterfaceName"
        label="Interface Name"
        placeholder="e.g. l2tp-wan1"
        :invalidMessage="clientErrorBag.interfaceName"
        :disabled="clientSaving"
      />

      <NeTextInput
        v-model.trim="clientFormServer"
        label="Server IP"
        placeholder="e.g. 203.0.113.1"
        :invalidMessage="clientErrorBag.server"
        :disabled="clientSaving"
      />

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <NeTextInput
          v-model.trim="clientFormUsername"
          label="Username"
          placeholder="Username"
          :invalidMessage="clientErrorBag.username"
          :disabled="clientSaving"
        />
        <NeTextInput
          v-model.trim="clientFormPassword"
          label="Password"
          placeholder="Password"
          isPassword
          :invalidMessage="clientErrorBag.password"
          :disabled="clientSaving"
        />
      </div>
    </div>

    <hr class="my-8 border-gray-200 dark:border-gray-700" />
    <div class="flex justify-end gap-3">
      <NeButton kind="tertiary" size="lg" @click.prevent="showClientDrawer = false" :disabled="clientSaving">
        {{ t('common.cancel') }}
      </NeButton>
      <NeButton kind="primary" size="lg" @click.prevent="saveClient" :disabled="clientSaving" :loading="clientSaving">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('common.save') }}
      </NeButton>
    </div>
  </NeSideDrawer>

  <!-- Client Delete Modal -->
  <DeleteModal
    :visible="showClientDelete"
    title="Delete L2TP Client Tunnel"
    deleteButtonLabel="Delete"
    errorNotificationTitle="Cannot delete L2TP client tunnel"
    :deleteFunction="doDeleteClient"
    @close="showClientDelete = false"
    @reloadData="onClientDeleted"
  >
    Are you sure you want to delete the L2TP client tunnel
    <strong>{{ deletingClientName }}</strong>?
  </DeleteModal>
</template>
