<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationsStore } from '@/stores/notifications'
import {
  NeToggle,
  NeTextInput,
  NeButton,
  NeInlineNotification,
  NeHeading,
  NeTooltip,
  NeCombobox,
  NeBadge,
  NeSkeleton,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const status = ref(false)
const service = ref(false)
const state = ref('MASTER')
const interfaceName = ref('')
const interfaceOptions = ref<Array<{ label: string; id: string }>>([])
const virtualID = ref('')
const virtualPriority = ref('')
const virtualIP = ref('')
const password = ref('')

const loading = ref(false)
const saving = ref(false)
const error = ref({ title: '', description: '' })
const errorBag = ref<{ [key: string]: string }>({})

onMounted(() => {
  fetchConfiguration()
})

async function fetchConfiguration() {
  try {
    loading.value = true
    error.value = { title: '', description: '' }

    // Fetch interfaces for dropdown
    const ifaceResponse = await ubusCall('ns.ha', 'list-interfaces', {})
    const interfaces = ifaceResponse.data?.interfaces ?? []
    interfaceOptions.value = interfaces.map((item: any) => ({
      label: `${item.name} (${item.device})`,
      id: item.name
    }))

    // Read keepalived VRRP config from UCI
    const uciResponse = await ubusCall('uci', 'get', { config: 'keepalived' })
    const values = uciResponse.data?.values ?? {}

    // Find vrrp_instance and vrrp_sync_group sections
    let vrrpInstance: Record<string, any> | null = null
    for (const key of Object.keys(values)) {
      if (values[key]['.type'] === 'vrrp_instance') {
        vrrpInstance = values[key]
        break
      }
    }

    if (vrrpInstance) {
      service.value = true
      state.value = vrrpInstance.state || 'MASTER'
      interfaceName.value = vrrpInstance.interface || ''
      virtualID.value = vrrpInstance.virtual_router_id || ''
      virtualPriority.value = vrrpInstance.priority || ''
      virtualIP.value = vrrpInstance.virtual_ipaddress || ''
      password.value = vrrpInstance.auth_pass || ''
    } else {
      service.value = false
    }

    // Get HA status for connection state
    const statusResponse = await ubusCall('ns.ha', 'status', {})
    const haStatus = statusResponse.data ?? {}
    status.value = haStatus.status === 'enabled'
  } catch (err: any) {
    error.value = {
      title: t('Error'),
      description: getAxiosErrorMessage(err)
    }
  } finally {
    loading.value = false
  }
}

const onlyNumbers = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^0-9]/g, '')
}

const validateIp = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^0-9./]/g, '')
  virtualIP.value = input.value
}

const validate = () => {
  errorBag.value = {}

  if (service.value) {
    if (!state.value.trim()) {
      errorBag.value.state = 'State is required'
    }
    if (!virtualID.value.trim() || Number(virtualID.value) > 255 || Number(virtualID.value) < 1) {
      errorBag.value.virtualID = 'Virtual ID is required (1-255).'
    }
    if (
      !virtualPriority.value.trim() ||
      Number(virtualPriority.value) > 254 ||
      Number(virtualPriority.value) < 1
    ) {
      errorBag.value.virtualPriority = 'Priority is required (1-254).'
    }
    if (!password.value.trim() || password.value.length > 16) {
      errorBag.value.password = 'Password is required (max 16 characters).'
    }
    if (!virtualIP.value.trim()) {
      errorBag.value.virtualIP = 'Virtual IP is required (e.g. 192.168.1.100/24).'
    }
    if (!interfaceName.value) {
      errorBag.value.interfaceName = 'Interface is required.'
    }
  }

  return Object.keys(errorBag.value).length === 0
}

async function saveSettings() {
  if (!validate()) return
  try {
    saving.value = true
    error.value = { title: '', description: '' }

    if (service.value) {
      // First check if vrrp_instance section exists
      const uciResponse = await ubusCall('uci', 'get', { config: 'keepalived' })
      const values = uciResponse.data?.values ?? {}

      let sectionName = ''
      for (const key of Object.keys(values)) {
        if (values[key]['.type'] === 'vrrp_instance') {
          sectionName = key
          break
        }
      }

      if (!sectionName) {
        // Add new vrrp_instance section
        const addRes = await ubusCall('uci', 'add', {
          config: 'keepalived',
          type: 'vrrp_instance',
          name: 'VI_1'
        })
        sectionName = addRes.data?.name || 'VI_1'
      }

      // Set all VRRP values
      await ubusCall('uci', 'set', {
        config: 'keepalived',
        section: sectionName,
        values: {
          state: state.value,
          interface: interfaceName.value,
          virtual_router_id: virtualID.value,
          priority: virtualPriority.value,
          virtual_ipaddress: virtualIP.value,
          auth_pass: password.value,
          auth_type: 'PASS'
        }
      })

      // Commit and restart keepalived
      await ubusCall('uci', 'commit', { config: 'keepalived' })
      await ubusCall('uci', 'apply', { rollback: false })
    } else {
      // Disable: remove all vrrp_instance sections
      const uciResponse = await ubusCall('uci', 'get', { config: 'keepalived' })
      const values = uciResponse.data?.values ?? {}

      for (const key of Object.keys(values)) {
        if (values[key]['.type'] === 'vrrp_instance') {
          await ubusCall('uci', 'delete', {
            config: 'keepalived',
            section: key
          })
        }
      }

      await ubusCall('uci', 'commit', { config: 'keepalived' })
      await ubusCall('uci', 'apply', { rollback: false })
    }

    notificationsStore.createNotification({
      title: 'Success',
      description: 'VRRP configuration saved successfully.',
      kind: 'success'
    })
    await fetchConfiguration()
  } catch (err: any) {
    error.value = {
      title: t('Error'),
      description: getAxiosErrorMessage(err)
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="mr-2 h-5 w-5" aria-hidden="true" />
    VRRP
  </NeHeading>
  <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Enable or disable VRRP configuration and adjust its settings for high-availability failover.
  </p>

  <NeInlineNotification
    v-if="error.title"
    class="mb-4"
    kind="error"
    :title="error.title"
    :description="error.description"
  />

  <NeSkeleton v-if="loading" :lines="6" />

  <div
    v-else
    class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900"
  >
    <NeToggle
      v-model="service"
      :topLabel="t('Service')"
      :label="service ? 'Enable' : 'Disable'"
    />

    <template v-if="service">
      <!-- Status Info Bar -->
      <div
        class="mt-5 flex items-center gap-4 rounded-md border px-4 py-3"
        :class="
          status
            ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20'
            : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20'
        "
      >
        <div class="flex items-center gap-2">
          <FontAwesomeIcon
            :icon="['fas', status ? 'circle-check' : 'circle-xmark']"
            :class="status ? 'text-green-500' : 'text-red-500'"
            class="h-4 w-4"
            aria-hidden="true"
          />
          <span class="text-sm font-medium text-gray-700 dark:text-gray-300">Status:</span>
          <NeBadge
            :kind="status ? 'success' : 'error'"
            :text="status ? 'Connected' : 'Disconnected'"
          />
        </div>
      </div>

      <!-- Role & Interface -->
      <div class="mt-5">
        <div class="mb-3 flex items-center gap-2">
          <FontAwesomeIcon
            :icon="['fas', 'server']"
            class="h-4 w-4 text-indigo-500"
            aria-hidden="true"
          />
          <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Role & Interface</h5>
        </div>
        <div
          class="flex flex-col gap-y-3 rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50"
        >
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <NeCombobox
                v-model="state"
                :options="[
                  { label: 'MASTER', id: 'MASTER' },
                  { label: 'BACKUP', id: 'BACKUP' }
                ]"
                :label="t('State')"
                :noResultsLabel="t('ne_combobox.no_results')"
                :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                :noOptionsLabel="t('ne_combobox.no_options_label')"
                :selected-label="t('ne_combobox.selected')"
                :user-input-label="t('ne_combobox.user_input_label')"
                :optionalLabel="t('common.optional')"
              />
              <p v-if="errorBag.state" class="mt-1 text-sm text-rose-700 dark:text-rose-400">
                {{ errorBag.state }}
              </p>
            </div>

            <div>
              <NeCombobox
                v-model="interfaceName"
                :options="interfaceOptions"
                :label="t('Interface Name')"
                :noResultsLabel="t('ne_combobox.no_results')"
                :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                :noOptionsLabel="t('ne_combobox.no_options_label')"
                :selected-label="t('ne_combobox.selected')"
                :user-input-label="t('ne_combobox.user_input_label')"
                :optionalLabel="t('common.optional')"
              />
              <p
                v-if="errorBag.interfaceName"
                class="mt-1 text-sm text-rose-700 dark:text-rose-400"
              >
                {{ errorBag.interfaceName }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- Virtual Router Settings -->
      <div class="mt-5">
        <div class="mb-3 flex items-center gap-2">
          <FontAwesomeIcon
            :icon="['fas', 'network-wired']"
            class="h-4 w-4 text-emerald-500"
            aria-hidden="true"
          />
          <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Virtual Router</h5>
        </div>
        <div
          class="flex flex-col gap-y-3 rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50"
        >
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <NeTextInput
              v-model="virtualID"
              :invalidMessage="errorBag.virtualID"
              :label="t('Virtual ID')"
              :placeholder="t('Enter Virtual ID')"
              @input="onlyNumbers"
            >
              <template #tooltip>
                <NeTooltip>
                  <template #content>Enter the numeric virtual router ID (1-255).</template>
                </NeTooltip>
              </template>
            </NeTextInput>

            <NeTextInput
              v-model="virtualPriority"
              :invalidMessage="errorBag.virtualPriority"
              :label="t('Priority')"
              :placeholder="t('Enter Priority')"
              @input="onlyNumbers"
            >
              <template #tooltip>
                <NeTooltip>
                  <template #content
                    >Enter the virtual priority value (1-254, higher = preferred
                    master).</template
                  >
                </NeTooltip>
              </template>
            </NeTextInput>

            <NeTextInput
              v-model="virtualIP"
              :invalidMessage="errorBag.virtualIP"
              :label="t('Virtual IP')"
              :placeholder="t('e.g. 192.168.1.100/24')"
              @input="validateIp"
            >
              <template #tooltip>
                <NeTooltip>
                  <template #content>Enter the virtual IP with CIDR notation.</template>
                </NeTooltip>
              </template>
            </NeTextInput>
          </div>
        </div>
      </div>

      <!-- Authentication -->
      <div class="mt-5">
        <div class="mb-3 flex items-center gap-2">
          <FontAwesomeIcon
            :icon="['fas', 'lock']"
            class="h-4 w-4 text-amber-500"
            aria-hidden="true"
          />
          <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Authentication</h5>
        </div>
        <div
          class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50"
        >
          <NeTextInput
            v-model="password"
            :invalidMessage="errorBag.password"
            :label="t('Password')"
            :placeholder="t('Enter Password')"
            class="max-w-sm"
            isPassword
          >
            <template #tooltip>
              <NeTooltip>
                <template #content
                  >Enter the shared authentication password for VRRP peers (max 16
                  chars).</template
                >
              </NeTooltip>
            </template>
          </NeTextInput>
        </div>
      </div>

      <NeButton class="mt-5" kind="primary" :loading="saving" size="lg" @click.prevent="saveSettings()">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" />
        </template>
        {{ t('Save') }}
      </NeButton>
    </template>
  </div>
</template>
