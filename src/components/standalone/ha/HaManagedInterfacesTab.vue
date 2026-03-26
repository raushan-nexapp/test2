<!-- Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved. -->

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { ubusCall } from '@/lib/standalone/ubus'
import {
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeButton,
  NeTextInput,
  NeSideDrawer,
  NeInlineNotification,
  NeBadge,
  NeDropdown,
  NeCombobox,
  NeEmptyState,
  NeSkeleton,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faPenToSquare, faTrash, faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons'
import { useNotificationsStore } from '@/stores/notifications'
import DeleteModal from '@/components/DeleteModal.vue'

interface ManagedInterface {
  name: string
  device: string
  primary_ip: string
  secondary_ip: string
  virtual_ip: string
  aliases: string[]
}

interface Props {
  role: string // 'primary' | 'backup'
}

const props = defineProps<Props>()
const emit = defineEmits<{ reload: [] }>()

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

// State
const loading = ref(false)
const interfaces = ref<ManagedInterface[]>([])
const availableInterfaces = ref<string[]>([])
const filterText = ref('')
const showUnmanaged = ref(false)
const error = ref({ title: '', description: '', details: '' })
const fetchError = ref(false)

// Drawer state
const showDrawer = ref(false)
const isEditing = ref(false)
const drawerSaving = ref(false)
const drawerError = ref({ title: '', description: '', details: '' })

// Drawer form
const formInterface = ref('')
const formPrimaryIp = ref('')
const formSecondaryIp = ref('')
const formVirtualIp = ref('')
const formAliases = ref<string[]>([])
const newAlias = ref('')

// Delete state
const showDeleteModal = ref(false)
const itemToDelete = ref<ManagedInterface | null>(null)

const filteredInterfaces = computed(() => {
  if (!filterText.value) {
    return interfaces.value
  }
  const query = filterText.value.toLowerCase()
  return interfaces.value.filter(
    (iface) =>
      iface.name.toLowerCase().includes(query) ||
      iface.device.toLowerCase().includes(query)
  )
})

const unusedInterfaces = computed(() => {
  const usedNames = new Set(interfaces.value.map((i) => i.name))
  return availableInterfaces.value.filter((name) => !usedNames.has(name))
})

const interfaceOptions = computed(() =>
  unusedInterfaces.value.map((name) => ({ id: name, label: name }))
)

async function fetchData() {
  error.value = { title: '', description: '', details: '' }
  fetchError.value = false
  try {
    loading.value = true
    const [ifacesRes, aliasesRes] = await Promise.all([
      ubusCall('ns.ha', 'list-interfaces', {}),
      ubusCall('ns.ha', 'list-aliases', {})
    ])
    const ifacesData = ifacesRes.data ?? {}
    const aliasesData = aliasesRes.data ?? {}

    const managed: ManagedInterface[] = []
    const allNames: string[] = []

    for (const iface of ifacesData.interfaces ?? []) {
      allNames.push(iface.name)
      if (iface.managed) {
        const ifaceAliases = (aliasesData.aliases ?? [])
          .filter((a: any) => a.interface === iface.name)
          .map((a: any) => a.virtual_ip)

        managed.push({
          name: iface.name,
          device: iface.device ?? iface.name,
          primary_ip: iface.primary_ip ?? '',
          secondary_ip: iface.secondary_ip ?? '',
          virtual_ip: iface.virtual_ip ?? '',
          aliases: ifaceAliases
        })
      }
    }

    interfaces.value = managed
    availableInterfaces.value = allNames
  } catch (err: any) {
    error.value.title = t('standalone.ha.cannot_retrieve_interfaces')
    error.value.description = t(getAxiosErrorMessage(err))
    error.value.details = err.toString()
    fetchError.value = true
  } finally {
    loading.value = false
  }
}

function resetDrawerForm() {
  formInterface.value = ''
  formPrimaryIp.value = ''
  formSecondaryIp.value = ''
  formVirtualIp.value = ''
  formAliases.value = []
  newAlias.value = ''
  drawerError.value = { title: '', description: '', details: '' }
}

function openAddDrawer() {
  isEditing.value = false
  resetDrawerForm()
  showDrawer.value = true
}

function openEditDrawer(item: ManagedInterface) {
  isEditing.value = true
  resetDrawerForm()
  formInterface.value = item.name
  formPrimaryIp.value = item.primary_ip
  formSecondaryIp.value = item.secondary_ip
  formVirtualIp.value = item.virtual_ip
  formAliases.value = [...item.aliases]
  showDrawer.value = true
}

function addAlias() {
  const alias = newAlias.value.trim()
  if (alias && !formAliases.value.includes(alias)) {
    formAliases.value = [...formAliases.value, alias]
  }
  newAlias.value = ''
}

function removeAlias(index: number) {
  formAliases.value = formAliases.value.filter((_, i) => i !== index)
}

async function saveDrawer() {
  drawerError.value = { title: '', description: '', details: '' }
  try {
    drawerSaving.value = true

    await ubusCall('ns.ha', 'add-lan-interface', {
      role: props.role,
      interface: formInterface.value,
      primary_node_ip: formPrimaryIp.value,
      backup_node_ip: formSecondaryIp.value,
      virtual_ip: formVirtualIp.value
    })

    // Sync aliases: add new ones
    const existingItem = interfaces.value.find((i) => i.name === formInterface.value)
    const existingAliases = existingItem?.aliases ?? []

    const toAdd = formAliases.value.filter((a) => !existingAliases.includes(a))
    const toRemove = existingAliases.filter((a) => !formAliases.value.includes(a))

    for (const alias of toRemove) {
      await ubusCall('ns.ha', 'remove-alias', {
        role: props.role,
        interface: formInterface.value,
        virtual_ip: alias
      })
    }

    for (const alias of toAdd) {
      await ubusCall('ns.ha', 'add-alias', {
        role: props.role,
        interface: formInterface.value,
        virtual_ip: alias,
        gateway: ''
      })
    }

    notificationsStore.createNotification({
      title: t('common.success'),
      description: isEditing.value
        ? t('standalone.ha.interface_updated')
        : t('standalone.ha.interface_added'),
      kind: 'success'
    })

    showDrawer.value = false
    emit('reload')
    await fetchData()
  } catch (err: any) {
    drawerError.value.title = isEditing.value
      ? t('standalone.ha.cannot_update_interface')
      : t('standalone.ha.cannot_add_interface')
    drawerError.value.description = t(getAxiosErrorMessage(err))
    drawerError.value.details = err.toString()
  } finally {
    drawerSaving.value = false
  }
}

function openDeleteModal(item: ManagedInterface) {
  itemToDelete.value = item
  showDeleteModal.value = true
}

async function doDelete() {
  if (!itemToDelete.value) return
  await ubusCall('ns.ha', 'remove-interface', {
    role: props.role,
    interface: itemToDelete.value.name
  })
}

function onDeleted() {
  notificationsStore.createNotification({
    title: t('common.success'),
    description: t('standalone.ha.interface_removed'),
    kind: 'success'
  })
  emit('reload')
  fetchData()
}

function getDropdownItems(item: ManagedInterface) {
  return [
    {
      id: 'edit',
      label: t('common.edit'),
      icon: faPenToSquare,
      action: () => openEditDrawer(item)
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

onMounted(() => fetchData())
</script>

<template>
  <div class="flex flex-col gap-y-6">
    <!-- Description -->
    <p class="max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
      {{
        t(
          'standalone.ha.managed_interfaces_description',
          'Manage interfaces and related interfaces controlled by the high availability cluster. Each interface requires a primary IP, secondary IP, and virtual IP to enable failover between nodes.'
        )
      }}
    </p>

    <!-- Search + Add button -->
    <div class="flex flex-row items-center justify-between gap-4">
      <NeTextInput
        v-model="filterText"
        is-search
        :placeholder="t('common.filter', 'Filter')"
        class="max-w-xs"
      />
      <NeButton kind="primary" @click="openAddDrawer()">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
        </template>
        {{ t('standalone.ha.add_to_managed', '+ Add to managed') }}
      </NeButton>
    </div>

    <!-- Error notification -->
    <NeInlineNotification
      v-if="error.description"
      :title="error.title"
      :description="error.description"
      class="mb-4"
      kind="error"
    >
      <template v-if="error.details" #details>{{ error.details }}</template>
    </NeInlineNotification>

    <!-- Loading skeleton -->
    <NeSkeleton v-if="loading" :lines="10" />

    <!-- Content -->
    <template v-else-if="!fetchError">
      <NeEmptyState
        v-if="interfaces.length === 0"
        :title="t('standalone.ha.no_managed_interfaces', 'No managed interfaces')"
        :description="
          t(
            'standalone.ha.no_managed_interfaces_description',
            'Add interfaces to the HA cluster to enable failover.'
          )
        "
        :icon="['fas', 'network-wired']"
      >
        <NeButton kind="primary" @click="openAddDrawer()">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
          {{ t('standalone.ha.add_to_managed', '+ Add to managed') }}
        </NeButton>
      </NeEmptyState>

      <template v-else>
        <NeTable cardBreakpoint="md" :ariaLabel="t('standalone.ha.managed_interfaces_table', 'Managed Interfaces')">
          <NeTableHead>
            <NeTableHeadCell>{{ t('standalone.ha.name', 'Name') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ha.vif', 'VIF') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ha.primary_ip', 'Primary IP') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ha.secondary_ip', 'Secondary IP') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.ha.aliases', 'Aliases') }}</NeTableHeadCell>
            <NeTableHeadCell></NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="item in filteredInterfaces" :key="item.name">
              <NeTableCell :data-label="t('standalone.ha.name', 'Name')">
                <div class="flex items-center gap-2">
                  <span class="inline-block h-3 w-3 shrink-0 rounded-full bg-green-500 dark:bg-green-400" />
                  <div>
                    <p class="font-medium text-gray-900 dark:text-gray-100">{{ item.name }}</p>
                    <p class="text-xs text-gray-500 dark:text-gray-400">{{ item.device }}</p>
                  </div>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ha.vif', 'VIF')">
                {{ item.virtual_ip || '-' }}
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ha.primary_ip', 'Primary IP')">
                {{ item.primary_ip }}
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ha.secondary_ip', 'Secondary IP')">
                {{ item.secondary_ip }}
              </NeTableCell>
              <NeTableCell :data-label="t('standalone.ha.aliases', 'Aliases')">
                <div class="flex flex-wrap gap-1">
                  <NeBadge
                    v-for="alias in item.aliases"
                    :key="alias"
                    :text="alias"
                    kind="secondary"
                    size="sm"
                  />
                  <span v-if="item.aliases.length === 0" class="text-gray-400 dark:text-gray-500">-</span>
                </div>
              </NeTableCell>
              <NeTableCell :data-label="''">
                <div class="flex items-center justify-end gap-1">
                  <NeDropdown :items="getDropdownItems(item)" :align-to-right="true" />
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>

        <!-- Show unmanaged toggle -->
        <div class="mt-3">
          <button
            class="flex items-center gap-1.5 text-sm text-primary-700 hover:text-primary-800 dark:text-primary-500 dark:hover:text-primary-400"
            @click="showUnmanaged = !showUnmanaged"
          >
            <FontAwesomeIcon :icon="showUnmanaged ? faChevronUp : faChevronDown" class="h-3 w-3" />
            {{
              showUnmanaged
                ? t('standalone.ha.hide_unmanaged', 'Hide unmanaged')
                : t('standalone.ha.show_unmanaged', 'Show unmanaged')
            }}
          </button>

          <!-- Unmanaged interfaces as table rows -->
          <div v-if="showUnmanaged" class="mt-3">
            <NeTable v-if="unusedInterfaces.length > 0" cardBreakpoint="md" :ariaLabel="'Unmanaged interfaces'">
              <NeTableBody>
                <NeTableRow v-for="name in unusedInterfaces" :key="name">
                  <NeTableCell>
                    <div class="flex items-center gap-2">
                      <span class="inline-block h-3 w-3 shrink-0 rounded-full bg-orange-500 dark:bg-orange-400" />
                      <div>
                        <p class="font-medium text-gray-900 dark:text-gray-100">{{ name }}</p>
                      </div>
                    </div>
                  </NeTableCell>
                  <NeTableCell>
                    <span class="text-xs text-gray-500 dark:text-gray-400">IP address: —</span>
                  </NeTableCell>
                  <NeTableCell>
                    <div class="flex justify-end">
                      <NeButton kind="tertiary" size="sm" @click="formInterface = name; openAddDrawer()">
                        <template #prefix>
                          <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-3.5 w-3.5" />
                        </template>
                        Add to managed
                      </NeButton>
                    </div>
                  </NeTableCell>
                </NeTableRow>
              </NeTableBody>
            </NeTable>
            <p v-else class="mt-2 text-sm text-gray-500 dark:text-gray-400">
              {{ t('standalone.ha.all_interfaces_managed', 'All interfaces are managed.') }}
            </p>
          </div>
        </div>
      </template>
    </template>
  </div>

  <!-- Add / Edit Drawer -->
  <NeSideDrawer
    :is-shown="showDrawer"
    :title="
      isEditing
        ? t('standalone.ha.edit_interface', 'Edit interface')
        : t('standalone.ha.add_to_managed', 'Add to managed')
    "
    @close="showDrawer = false"
  >
    <div class="flex flex-col gap-y-6">
      <NeInlineNotification
        v-if="drawerError.description"
        :title="drawerError.title"
        :description="drawerError.description"
        kind="error"
      >
        <template v-if="drawerError.details" #details>{{ drawerError.details }}</template>
      </NeInlineNotification>

      <!-- Interface selector -->
      <NeCombobox
        v-if="!isEditing"
        v-model="formInterface"
        :options="interfaceOptions"
        :label="t('standalone.ha.interface', 'Interface')"
        :placeholder="t('standalone.ha.select_interface', 'Select an interface')"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optionalLabel="t('common.optional')"
      />
      <NeTextInput
        v-else
        v-model="formInterface"
        :label="t('standalone.ha.interface', 'Interface')"
        :disabled="true"
      />

      <NeTextInput
        v-model="formPrimaryIp"
        :label="t('standalone.ha.primary_ip', 'Primary IP')"
        :placeholder="'192.168.1.1'"
      />

      <NeTextInput
        v-model="formSecondaryIp"
        :label="t('standalone.ha.secondary_ip', 'Secondary IP')"
        :placeholder="'192.168.1.2'"
      />

      <NeTextInput
        v-model="formVirtualIp"
        :label="t('standalone.ha.virtual_ip', 'Virtual IP')"
        :placeholder="'192.168.1.254/24'"
      />

      <!-- Aliases section -->
      <div>
        <label class="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-200">
          {{ t('standalone.ha.aliases', 'Aliases') }}
        </label>
        <div class="flex flex-col gap-y-2">
          <div
            v-for="(alias, index) in formAliases"
            :key="index"
            class="flex items-center gap-x-2"
          >
            <span class="text-sm text-gray-700 dark:text-gray-300">{{ alias }}</span>
            <NeButton kind="tertiary" size="sm" @click="removeAlias(index)">
              <FontAwesomeIcon :icon="['fas', 'xmark']" class="h-3 w-3" aria-hidden="true" />
            </NeButton>
          </div>
          <div class="flex items-center gap-x-2">
            <NeTextInput
              v-model="newAlias"
              :placeholder="t('standalone.ha.alias_placeholder', '10.0.0.1/24')"
              size="sm"
              @keyup.enter="addAlias"
            />
            <NeButton kind="secondary" size="sm" @click="addAlias">
              {{ t('common.add', 'Add') }}
            </NeButton>
          </div>
        </div>
      </div>

      <!-- Actions -->
      <div class="flex justify-end gap-x-4">
        <NeButton kind="tertiary" @click="showDrawer = false">
          {{ t('common.cancel') }}
        </NeButton>
        <NeButton kind="primary" :loading="drawerSaving" :disabled="drawerSaving" @click="saveDrawer">
          {{ t('common.save') }}
        </NeButton>
      </div>
    </div>
  </NeSideDrawer>

  <!-- Delete confirmation modal -->
  <DeleteModal
    :visible="showDeleteModal"
    :title="t('standalone.ha.delete_interface', 'Delete managed interface')"
    :delete-button-label="t('common.delete')"
    :error-notification-title="t('standalone.ha.cannot_remove_interface', 'Cannot remove interface')"
    :delete-function="doDelete"
    @close="showDeleteModal = false"
    @reload-data="onDeleted"
  />
</template>
