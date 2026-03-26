<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { onMounted, ref } from 'vue'
import {
  NeDropdown,
  NeHeading,
  NeInlineNotification,
  NeButton,
  NeSkeleton,
  getAxiosErrorMessage,
  NeEmptyState,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeModal,
  NeTableCell,
  NePaginator,
  useItemPagination,
  NeBadge
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import {
  faCirclePlus,
  faEarthAmerica,
  faLocationDot,
  faCircleCheck,
  faCircleXmark,
  faTrash
} from '@fortawesome/free-solid-svg-icons'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import { ubusCall } from '@/lib/standalone/ubus'
import CreateOrEditRouteDrawer from '@/components/standalone/routes/CreateOrEditRouteDrawer.vue'
import { AxiosError } from 'axios'
import { useNsBonding } from '@/composables/useNsBonding'

const props = defineProps({
  protocol: {
    type: String,
    required: true
  }
})

type Route = {
  id: string
  ns_description?: string
  target: string
  gateway?: string
  metric: string
  interface?: string
  disabled?: string
  readonly?: boolean
}

type ActiveRoute = {
  id: string
  interface: string
  network: string
  gateway?: string
  metric?: string
  protocol?: string
}

const { t } = useI18n()
const uciPendingChangesStore = useUciPendingChangesStore()
const { getRoutingTable } = useNsBonding()

type KernelRoute = {
  destination: string
  gateway: string
  interface: string
  protocol: string
  metric: number
  source: string
  scope: string
  flags: string[]
}

const kernelRoutes = ref<KernelRoute[]>([])
const kernelLoading = ref(true)

const createEditRoute = ref(false)
const routes = ref<Route[]>([])
const table = ref<ActiveRoute[]>([])
const loading = ref(true)
const selectedRoute = ref({})
const deleting = ref(false)
const deleteError = ref<Error>()
const deleteRouteId = ref<string | undefined>(undefined)
const deleteRouteName = ref<string | undefined>(undefined)
const error = ref({
  notificationTitle: '',
  notificationDescription: ''
})

const pageSizeRoutes = ref(10)
const pageSizeTable = ref(10)
const pageSizeKernel = ref(25)
const { currentPage: currentPageRoutes, paginatedItems: paginatedItemsRoutes } = useItemPagination(
  routes,
  {
    itemsPerPage: pageSizeRoutes
  }
)
const { currentPage: currentPageTable, paginatedItems: paginatedItemsTable } = useItemPagination(
  table,
  {
    itemsPerPage: pageSizeTable
  }
)
const { currentPage: currentPageKernel, paginatedItems: paginatedItemsKernel } = useItemPagination(
  kernelRoutes,
  {
    itemsPerPage: pageSizeKernel
  }
)

type BadgeKind = 'warning' | 'info' | 'error' | 'success' | 'primary' | 'secondary'
function protoBadgeKind(proto: string): BadgeKind {
  switch (proto) {
    case 'bgp': return 'success'
    case 'ospf': return 'info'
    case 'static': return 'warning'
    case 'connected': return 'secondary'
    case 'dhcp': return 'primary'
    default: return 'secondary'
  }
}

onMounted(async () => {
  await Promise.all([loadRoutes(), loadMainTable(), loadKernelRoutes()])
  loading.value = false
})

/*
 * get all routes
 */
async function loadRoutes() {
  loading.value = true
  try {
    const res = await ubusCall('ns.routes', 'list-routes', {
      protocol: props.protocol
    })

    const items: any = []
    for (const item in res.data.routes) {
      let obj = {
        id: item
      }
      obj = Object.assign(obj, res.data.routes[item])
      items.push(obj)
    }

    routes.value = items
  } catch (err: any) {
    error.value.notificationTitle = t('error.cannot_load_routes')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
  } finally {
    loading.value = false
  }
}

/*
 * get main table
 */
async function loadMainTable() {
  try {
    const res = await ubusCall('ns.routes', 'main-table', {
      protocol: props.protocol
    })

    if (res.data) {
      table.value = res.data.table
    }
  } catch (err: any) {
    error.value.notificationTitle = t('error.cannot_load_routes')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
  }
}

async function loadKernelRoutes() {
  kernelLoading.value = true
  try {
    const res = await getRoutingTable()
    const data = (res.result || res) as any
    if (data.routes) {
      kernelRoutes.value = data.routes as KernelRoute[]
    }
  } catch {
    // non-critical: kernel table may not be available
  } finally {
    kernelLoading.value = false
  }
}

/**
 * Handler for routeCreatedEdited event.
 */
function routeCreatedEditedHandler() {
  createEditRoute.value = false
  reloadConfig()
}

function reloadConfig() {
  uciPendingChangesStore.getChanges()
  loadRoutes()
  loadMainTable()
}

function openCreateRoute() {
  createEditRoute.value = true
  selectedRoute.value = {}
}

function openEditRoute({ item }: { item: any }) {
  createEditRoute.value = true
  selectedRoute.value = item
}

function deleteRouteHandler() {
  if (deleteRouteId.value) {
    deleting.value = true
    ubusCall('ns.routes', 'delete-route', { id: deleteRouteId.value })
      .then(() => {
        reloadConfig()
      })
      .catch((error: AxiosError) => (deleteError.value = error))
      .finally(() => {
        deleting.value = false
        deleteRouteId.value = undefined
        deleteRouteName.value = undefined
      })
  }
}

function scrollToMainTable() {
  const element = document.getElementById('divMainTable')
  if (element) {
    element.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    })
  }
}
</script>

<template>
  <NeSkeleton v-if="loading && kernelLoading" :lines="8" size="lg" />

  <NeInlineNotification
    v-if="error.notificationTitle"
    class="my-4"
    kind="error"
    :title="error.notificationTitle"
    :description="error.notificationDescription"
  />

  <!-- Kernel Routing Table (always visible) -->
  <div v-if="!kernelLoading" class="mb-8">
    <div class="mb-4 flex items-center justify-between">
      <div>
        <NeHeading tag="h5">Active Routing Table</NeHeading>
        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          All routes currently installed in the kernel forwarding plane.
        </p>
      </div>
      <NeButton size="sm" kind="tertiary" :loading="kernelLoading" @click="loadKernelRoutes">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="h-3.5 w-3.5" aria-hidden="true" />
        </template>
        Refresh
      </NeButton>
    </div>
    <NeTable
      aria-label="Kernel Routing Table"
      card-breakpoint="xl"
      :loading="kernelLoading"
      :skeleton-columns="6"
      :skeleton-rows="5"
    >
      <NeTableHead>
        <NeTableHeadCell>Destination</NeTableHeadCell>
        <NeTableHeadCell>Gateway</NeTableHeadCell>
        <NeTableHeadCell>Interface</NeTableHeadCell>
        <NeTableHeadCell>Protocol</NeTableHeadCell>
        <NeTableHeadCell>Metric</NeTableHeadCell>
        <NeTableHeadCell>Source</NeTableHeadCell>
      </NeTableHead>
      <NeTableBody>
        <NeTableRow v-if="!paginatedItemsKernel.length">
          <NeTableCell colspan="6">
            <NeEmptyState
              title="No routes in kernel table"
              :icon="['fas', 'table']"
              class="bg-white dark:bg-gray-950"
            />
          </NeTableCell>
        </NeTableRow>
        <NeTableRow v-for="(item, index) in paginatedItemsKernel" v-else :key="'k-'+index">
          <NeTableCell data-label="Destination">
            <span class="font-medium">{{ item.destination }}</span>
          </NeTableCell>
          <NeTableCell data-label="Gateway">
            {{ item.gateway }}
          </NeTableCell>
          <NeTableCell data-label="Interface">
            {{ item.interface }}
          </NeTableCell>
          <NeTableCell data-label="Protocol">
            <NeBadge :kind="protoBadgeKind(item.protocol)" :text="item.protocol" size="xs" />
          </NeTableCell>
          <NeTableCell data-label="Metric">
            {{ item.metric || '-' }}
          </NeTableCell>
          <NeTableCell data-label="Source">
            {{ item.source || '-' }}
          </NeTableCell>
        </NeTableRow>
      </NeTableBody>
      <template #paginator>
        <NePaginator
          :current-page="currentPageKernel"
          :total-rows="kernelRoutes.length"
          :page-size="pageSizeKernel"
          :nav-pagination-label="t('ne_table.pagination')"
          :next-label="t('ne_table.go_to_next_page')"
          :previous-label="t('ne_table.go_to_previous_page')"
          :range-of-total-label="t('ne_table.of')"
          :page-size-label="t('ne_table.show')"
          @select-page="(page: number) => { currentPageKernel = page }"
          @select-page-size="(size: number) => { pageSizeKernel = size }"
        />
      </template>
    </NeTable>
  </div>

  <!-- Static Routes Section -->
  <div v-if="!loading" class="mb-8">
    <div class="mb-4 flex items-center justify-between">
      <div>
        <NeHeading tag="h5">Static Routes</NeHeading>
        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Manually configured routes. These are persisted across reboots.
        </p>
      </div>
      <NeButton kind="primary" @click="openCreateRoute()">
        <template #prefix>
          <FontAwesomeIcon :icon="faCirclePlus" />
        </template>
        {{ t('standalone.routes.create_route') }}
      </NeButton>
    </div>
    <NeTable
      v-if="routes.length > 0"
      :aria-label="t('standalone.routes.title')"
      card-breakpoint="xl"
      :loading="loading"
      :skeleton-columns="7"
      :skeleton-rows="5"
    >
      <NeTableHead>
        <NeTableHeadCell>{{ t('standalone.routes.route_name') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('standalone.routes.route_interface') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('standalone.routes.route_network_address') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('standalone.routes.route_gateway') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('standalone.routes.route_metric') }}</NeTableHeadCell>
        <NeTableHeadCell>{{ t('standalone.routes.route_status_table') }}</NeTableHeadCell>
        <NeTableHeadCell>
          <!-- no header for actions -->
        </NeTableHeadCell>
      </NeTableHead>
      <NeTableBody>
        <NeTableRow v-for="item in paginatedItemsRoutes" :key="item.id">
          <NeTableCell :data-label="t('standalone.routes.route_name')">
            <div :class="{ 'opacity-30': item.disabled !== '0' }">
              <span v-if="item.ns_description">{{ item.ns_description }}</span>
              <span v-else>-</span>
            </div>
          </NeTableCell>
          <NeTableCell :data-label="t('standalone.routes.route_interface')">
            <div :class="{ 'opacity-30': item.disabled !== '0' }">
              <span>
                <FontAwesomeIcon
                  v-if="item.interface && item.interface === 'wan'"
                  :icon="faEarthAmerica"
                />
                <FontAwesomeIcon
                  v-if="
                    item.interface &&
                    (item.interface === 'lan' || item.interface === 'loopback')
                  "
                  :icon="faLocationDot"
                />
                {{ item.interface ? item.interface : t('common.any') }}
              </span>
            </div>
          </NeTableCell>
          <NeTableCell :data-label="t('standalone.routes.route_network_address')">
            <div :class="{ 'opacity-30': item.disabled !== '0' }">
              {{ item.target }}
            </div>
          </NeTableCell>
          <NeTableCell :data-label="t('standalone.routes.route_gateway')">
            <div :class="{ 'opacity-30': item.disabled !== '0' }">
              {{ item.gateway || '-' }}
            </div>
          </NeTableCell>
          <NeTableCell :data-label="t('standalone.routes.route_metric')">
            <div :class="{ 'opacity-30': item.disabled !== '0' }">
              {{ item.metric }}
            </div>
          </NeTableCell>
          <NeTableCell :data-label="t('standalone.routes.route_status_table')">
            <div :class="{ 'opacity-30': item.disabled !== '0' }">
              <span v-if="item.disabled === '0'">
                <FontAwesomeIcon :icon="faCircleCheck" />
                {{ t('standalone.routes.route_status_enabled') }}
              </span>
              <span v-else>
                <FontAwesomeIcon :icon="faCircleXmark" />
                {{ t('standalone.routes.route_status_disabled') }}
              </span>
            </div>
          </NeTableCell>
          <NeTableCell :data-label="t('common.actions')">
            <div class="-ml-2.5 flex gap-2 xl:ml-0 xl:justify-end">
              <NeButton
                kind="tertiary"
                size="lg"
                :disabled="item.readonly"
                @click="openEditRoute({ item: { item: item } })"
              >
                <template #prefix>
                  <font-awesome-icon
                    :icon="['fas', 'pen-to-square']"
                    class="h-4 w-4"
                    aria-hidden="true"
                  />
                </template>
                {{ t('common.edit') }}
              </NeButton>
              <NeDropdown
                :items="[
                  {
                    id: 'delete',
                    danger: true,
                    label: t('common.delete'),
                    disabled: item.readonly,
                    icon: faTrash,
                    action: () => {
                      deleteRouteId = item.id
                      deleteRouteName = item.ns_description || item.target
                    }
                  }
                ]"
                align-to-right
              />
            </div>
          </NeTableCell>
        </NeTableRow>
      </NeTableBody>
      <template #paginator>
        <NePaginator
          :current-page="currentPageRoutes"
          :total-rows="routes.length"
          :page-size="pageSizeRoutes"
          :nav-pagination-label="t('ne_table.pagination')"
          :next-label="t('ne_table.go_to_next_page')"
          :previous-label="t('ne_table.go_to_previous_page')"
          :range-of-total-label="t('ne_table.of')"
          :page-size-label="t('ne_table.show')"
          @select-page="(page: number) => { currentPageRoutes = page }"
          @select-page-size="(size: number) => { pageSizeRoutes = size }"
        />
      </template>
    </NeTable>
    <NeEmptyState
      v-else
      :title="t('standalone.routes.no_route_found')"
      :icon="['fas', 'circle-info']"
    >
      <NeButton kind="primary" size="lg" @click="openCreateRoute()">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'circle-plus']" aria-hidden="true" />
        </template>
        {{ t('standalone.routes.create_route') }}
      </NeButton>
    </NeEmptyState>
  </div>

  <CreateOrEditRouteDrawer
    :protocol="props.protocol"
    :create-default="routes.length < 1"
    :is-shown="createEditRoute"
    :edit-route="selectedRoute"
    @abort-creation="createEditRoute = false"
    @route-created="routeCreatedEditedHandler()"
    @route-edited="routeCreatedEditedHandler()"
  />
  <!-- delete route modal -->
  <NeModal
    :primary-button-disabled="deleting"
    :primary-button-loading="deleting"
    :primary-label="t('common.delete')"
    :cancel-label="t('common.cancel')"
    :title="t('standalone.routes.delete_route')"
    :visible="deleteRouteId !== undefined"
    kind="warning"
    primary-button-kind="danger"
    :close-aria-label="t('common.close')"
    @close="deleteRouteId = undefined"
    @primary-click="deleteRouteHandler()"
  >
    <div>
      {{ t('standalone.routes.delete_route_name', { name: deleteRouteName }) }}
    </div>
    <NeInlineNotification
      v-if="deleteError"
      :title="t(getAxiosErrorMessage(deleteError.message))"
      kind="error"
    />
  </NeModal>
</template>
