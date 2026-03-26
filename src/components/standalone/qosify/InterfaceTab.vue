<!--
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NeButton,
  NeInlineNotification,
  NeSkeleton,
  NeEmptyState,
  NeDropdown,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { faCircleCheck, faCircleXmark, faTrash } from '@fortawesome/free-solid-svg-icons'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import { useNotificationsStore } from '@/stores/notifications'
import { useQosify } from '@/composables/useQosify'
import { Success, Saved, Delete as DeleteMsg } from '@/lib/tost'
import type { QosifyInterface } from '@/types/qosify'
import type { Zone } from '@/stores/standalone/firewall'
import {
  getZoneIcon,
  getZoneIconForegroundStyle,
  getZoneIconBackgroundStyle
} from '@/lib/standalone/network'
import InterfaceDrawer from './InterfaceDrawer.vue'
import DeleteModal from '@/components/DeleteModal.vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const props = defineProps<{
  firewallZones: Zone[]
}>()

const { t } = useI18n()
const uciChangesStore = useUciPendingChangesStore()
const notificationsStore = useNotificationsStore()
const { listInterfaces, setInterfaceStatus, deleteInterface } = useQosify()

const loading = ref(false)
const interfaces = ref<QosifyInterface[]>([])
const error = ref({ title: '', description: '', details: '' })
const fetchError = ref(false)

const showDrawer = ref(false)
const selectedItem = ref<QosifyInterface>()
const showDeleteModal = ref(false)
const itemToDelete = ref<QosifyInterface>()

async function fetchInterfaces() {
  error.value = { title: '', description: '', details: '' }
  try {
    loading.value = true
    const data = await listInterfaces() as any
    if (data && !data.error) {
      interfaces.value = data.rules ?? []
    }
  } catch (err: any) {
    error.value.title = t('error.cannot_retrieve_qos_interfaces')
    error.value.description = t(getAxiosErrorMessage(err))
    error.value.details = err.toString()
    fetchError.value = true
  } finally {
    loading.value = false
  }
}

function openDrawer(item?: QosifyInterface) {
  selectedItem.value = item
  showDrawer.value = true
}

function openDeleteModal(item: QosifyInterface) {
  itemToDelete.value = item
  showDeleteModal.value = true
}

async function doDeleteInterface() {
  if (itemToDelete.value) {
    await deleteInterface(itemToDelete.value.interface)
  }
}

function onDeleted() {
  notificationsStore.createNotification({
    title: Success,
    description: DeleteMsg,
    kind: 'success'
  })
  refresh()
}

async function toggleStatus(item: QosifyInterface) {
  try {
    await setInterfaceStatus(item.interface, !item.disabled)
    notificationsStore.createNotification({
      title: Success,
      description: Saved,
      kind: 'success'
    })
    await refresh()
  } catch (err: any) {
    error.value.title = item.disabled
      ? t('error.cannot_enable_qos_interface')
      : t('error.cannot_disable_qos_interface')
    error.value.description = t(getAxiosErrorMessage(err))
    error.value.details = err.toString()
  }
}

async function refresh() {
  await uciChangesStore.getChanges()
  fetchInterfaces()
}

function getDropdownItems(item: QosifyInterface) {
  return [
    {
      id: 'toggle',
      label: item.disabled ? t('common.enable') : t('common.disable'),
      icon: item.disabled ? faCircleCheck : faCircleXmark,
      action: () => toggleStatus(item)
    },
    {
      id: 'delete',
      label: t('common.delete'),
      icon: faTrash,
      danger: true,
      action: () => openDeleteModal(item)
    }
  ]
}

function getZoneForInterface(item: QosifyInterface): string {
  return props.firewallZones.find((zone) => zone.interfaces.includes(item.interface))?.name ?? ''
}

function getCellClasses(item: QosifyInterface): string[] {
  return item.disabled ? ['opacity-50'] : []
}

onMounted(() => fetchInterfaces())
</script>

<template>
  <div class="flex flex-col gap-y-6">
    <div class="flex flex-row items-center justify-between">
      <p class="max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
        {{ t('standalone.qosify.interfaces_description') }}
      </p>
      <NeButton
        v-if="interfaces.length > 0"
        kind="secondary"
        @click="openDrawer()"
      >
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('standalone.qosify.add_interface') }}
      </NeButton>
    </div>

    <NeInlineNotification
      v-if="error.description"
      :title="error.title"
      :description="error.description"
      class="mb-6"
      kind="error"
    >
      <template v-if="error.details" #details>{{ error.details }}</template>
    </NeInlineNotification>

    <NeSkeleton v-if="loading" :lines="10" />

    <template v-else-if="!fetchError">
      <NeEmptyState
        v-if="interfaces.length === 0"
        :title="t('standalone.qosify.no_interfaces')"
        :description="t('standalone.qosify.no_interfaces_description')"
        :icon="['fas', 'chart-simple']"
      >
        <NeButton kind="secondary" @click="openDrawer()">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('standalone.qosify.add_interface') }}
        </NeButton>
      </NeEmptyState>

      <NeTable v-else cardBreakpoint="md" ariaLabel="QoS Interfaces Table">
        <NeTableHead>
          <NeTableHeadCell>{{ t('standalone.qosify.interface') }}</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.qosify.download_speed') }} (Mbps)</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.qosify.upload_speed') }} (Mbps)</NeTableHeadCell>
          <NeTableHeadCell>{{ t('standalone.qos.status') }}</NeTableHeadCell>
          <NeTableHeadCell></NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="item in interfaces" :key="item.interface">
            <NeTableCell :data-label="t('standalone.qosify.interface')">
              <div class="flex flex-row items-center gap-x-4">
                <div
                  :class="`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${getZoneIconBackgroundStyle(getZoneForInterface(item))}`"
                >
                  <FontAwesomeIcon
                    :icon="['fas', getZoneIcon(getZoneForInterface(item))]"
                    aria-hidden="true"
                    :class="`h-5 w-5 ${getZoneIconForegroundStyle(getZoneForInterface(item))}`"
                  />
                </div>
                <p :class="[...getCellClasses(item)]">
                  {{ item.interface }} ({{ item.device }})
                </p>
              </div>
            </NeTableCell>
            <NeTableCell :data-label="t('standalone.qosify.download_speed') + ' (Mbps)'">
              <p :class="[...getCellClasses(item)]">{{ item.download }}</p>
            </NeTableCell>
            <NeTableCell :data-label="t('standalone.qosify.upload_speed') + ' (Mbps)'">
              <p :class="[...getCellClasses(item)]">{{ item.upload }}</p>
            </NeTableCell>
            <NeTableCell :data-label="t('standalone.qos.status')">
              <div :class="['flex', 'flex-row', 'items-center', ...getCellClasses(item)]">
                <FontAwesomeIcon
                  :icon="['fas', !item.disabled ? 'circle-check' : 'circle-xmark']"
                  :class="[
                    'mr-2',
                    'h-5',
                    'w-5',
                    !item.disabled ? 'text-green-600 dark:text-green-400' : ''
                  ]"
                  aria-hidden="true"
                />
                {{ !item.disabled ? t('common.enabled') : t('common.disabled') }}
              </div>
            </NeTableCell>
            <NeTableCell :data-label="''">
              <div class="flex items-center justify-end">
                <NeButton kind="tertiary" @click="openDrawer(item)">
                  <template #prefix>
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
                  </template>
                  {{ t('common.edit') }}
                </NeButton>
                <NeDropdown :items="getDropdownItems(item)" :align-to-right="true" />
              </div>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
    </template>
  </div>

  <InterfaceDrawer
    :is-shown="showDrawer"
    :item-to-edit="selectedItem"
    :configured-interfaces="interfaces.map((x) => x.interface)"
    @close="showDrawer = false"
    @saved="refresh"
  />
  <DeleteModal
    :visible="showDeleteModal"
    :title="t('standalone.qos.delete_qos_interface')"
    :delete-button-label="t('common.delete')"
    :error-notification-title="t('error.cannot_delete_qos_interface')"
    :delete-function="doDeleteInterface"
    @close="showDeleteModal = false"
    @reload-data="onDeleted"
  />
</template>
