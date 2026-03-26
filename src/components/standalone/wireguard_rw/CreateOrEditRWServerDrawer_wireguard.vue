<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch, type Ref } from 'vue'
import {
  MessageBag,
  validateIp4Cidr,
  validateIpAddress,
  validateIpAddressOrFQDN,
  validatePort,
  validateRequired,
  type validationOutput,
  validateIp4Address
} from '@/lib/validation'
import {
  NeInlineNotification,
  NeSideDrawer,
  NeButton,
  NeTooltip,
  NeCombobox,
  NeSkeleton,
  type NeComboboxOption,
  NeFormItemLabel,
  NeRadioSelection,
  NeTextInput,
  getAxiosErrorMessage,
  focusElement
} from '@nethesis/vue-components'
import { NeToggle } from '@nethesis/vue-components'
import { useI18n } from 'vue-i18n'
import type { RWServer } from '@/views/standalone/vpn/WireGuardRoadWarriorView.vue'
import NeMultiTextInput, { type KeyValueItem } from '../NeMultiTextInput.vue'
import { ValidationError, ubusCall } from '@/lib/standalone/ubus'

const props = defineProps<{
  isShown: boolean
  itemToEdit?: RWServer
  instanceName?: string
  server_name?: string
}>()

const { t } = useI18n()

const emit = defineEmits(['close', 'add-edit-server'])

const loading = ref(false)
const isSavingChanges = ref(false)
const error = ref({
  notificationTitle: '',
  notificationDescription: '',
  notificationDetails: ''
})
const validationErrorBag = ref(new MessageBag())
const publicIpOrHostnameValidationErrors = ref<string[]>([])
const pushCustomNetworkRoutesValidationErrors = ref<string[]>([])

const showAdvancedSettings = ref(false)

// form fields
const enabled = ref(true)
const name = ref('')
const nameRef = ref()

const udpPort = ref('')
const mtu = ref('')
const customDNS = ref<string[]>([])

const userDatabase = ref('main')
const userDatabaseRef = ref()
const createAccountForAllUsers = ref(false)
const authMode = ref('username_password')
const mode = ref('routed')
const vpnNetwork = ref('')
const vpnNetworkRef = ref()
const publicIpOrHostname = ref<string[]>([])
const protocol = ref('udp')
const port = ref('')
const portRef = ref()
const routeTrafficThroughVpn = ref(false)
const pushCustomNetworkRoutes = ref<string[]>([])
const clientToClientNetworkTraffic = ref(false)
const compression = ref('disabled')
const digest = ref('auto')
const cipher = ref('auto')
const minimumTLSVersion = ref('auto')
const bridge = ref('')
const bridgeRef = ref()
const rangeIpStart = ref('')
const rangeIpStartRef = ref()
const rangeIpEnd = ref('')
const rangeIpEndRef = ref()
const dynamicRangeIpStart = ref('')
const dynamicRangeIpStartRef = ref()
const dynamicRangeIpEnd = ref('')
const dynamicRangeIpEndRef = ref()

const customOptions = ref<KeyValueItem[]>([])
const digestOptions = ref<NeComboboxOption[]>([])
const cipherOptions = ref<NeComboboxOption[]>([])
const authModeOptions = ref<NeComboboxOption[]>([])
const bridgesOptions = ref<NeComboboxOption[]>([])
const userDatabaseOptions = ref<NeComboboxOption[]>([])
const availableCustomOptions = ref<NeComboboxOption[]>([])

const compressionOptions = [
  {
    id: 'disabled',
    label: t('common.disabled')
  },
  {
    id: 'lzo',
    label: 'LZO'
  },
  {
    id: 'lz4',
    label: 'LZ4'
  }
]

const modeOptions = [
  {
    id: 'routed',
    label: t('standalone.openvpn_rw.routed')
  },
  {
    id: 'bridged',
    label: t('standalone.openvpn_rw.bridged')
  }
]

const protocolOptions = [
  {
    id: 'udp',
    label: t('standalone.openvpn_rw.udp')
  },
  {
    id: 'tcp',
    label: t('standalone.openvpn_rw.tcp')
  }
]

const tlsOptions = [
  {
    id: 'auto',
    label: t('standalone.openvpn_rw.auto')
  },
  {
    id: '1.1',
    label: '1.1'
  },
  {
    id: '1.2',
    label: '1.2'
  }
]

// contains the first invalid field ref
const firstErrorRef = ref()

async function fetchOptions() {
  try {
    loading.value = true
    cipherOptions.value = [
      // Default value for the cipher option (auto)
      {
        id: 'auto',
        label: t('standalone.openvpn_rw.auto'),
        description: `(${t('standalone.openvpn_rw.server_client_negotiation')})`
      },
      // List containing the available ciphers returned from the ns.ovpnrw service, mapped into NeCombobox options
      ...(await ubusCall('ns.ovpnrw', 'list-cipher')).data.ciphers.map(
        (cipher: { name: string; description: string }) => ({
          id: cipher.name,
          label: cipher.name,
          description: '(' + t('standalone.openvpn_rw.' + cipher.description) + ')'
        })
      )
    ]
    digestOptions.value = [
      // Default value for the digest option (auto)
      {
        id: 'auto',
        label: t('standalone.openvpn_rw.auto'),
        description: `(${t('standalone.openvpn_rw.server_client_negotiation')})`
      },
      // List containing the available digests returned from the ns.ovpnrw service, mapped into NeCombobox options
      ...(await ubusCall('ns.ovpnrw', 'list-digest')).data.digests.map(
        (digest: { name: string; description: string }) => ({
          id: digest.name,
          label: digest.name,
          description: '(' + t('standalone.openvpn_rw.' + digest.description) + ')'
        })
      )
    ]
    authModeOptions.value = (await ubusCall('ns.ovpnrw', 'list-auth-modes')).data.options.map(
      (authMode: string) => ({
        id: authMode,
        label: t(`standalone.openvpn_rw.${authMode}`)
      })
    )
    userDatabaseOptions.value = (await ubusCall('ns.users', 'list-databases')).data.databases.map(
      (userDatabase: { name: string; description: string }) => ({
        id: userDatabase.name,
        label:
          userDatabase.name === 'main'
            ? t('standalone.openvpn_rw.local_database')
            : userDatabase.name,
        description: userDatabase.description
      })
    )
    availableCustomOptions.value = (
      await ubusCall('ns.ovpnrw', 'list-dhcp-options')
    ).data.options.map((option: string) => ({
      id: option,
      label: option
    }))
    bridgesOptions.value = (await ubusCall('ns.ovpnrw', 'list-bridges')).data.bridges.map(
      (bridge: string) => ({
        id: bridge,
        label: bridge
      })
    )
    loading.value = false
    focusElement(nameRef)
  } catch (err: any) {
    error.value.notificationTitle = t('error.cannot_retrieve_server_options')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
    error.value.notificationDetails = err.toString()
  }
}

function cleanValidationErrors() {
  validationErrorBag.value.clear()
  publicIpOrHostnameValidationErrors.value = []
  pushCustomNetworkRoutesValidationErrors.value = []
}

function resetForm() {
  const serverData = props.itemToEdit

  if (serverData) {
    // Edit mode - populate all fields from itemToEdit
    enabled.value = serverData.enabled === '1' 
    name.value = serverData.server_name ?? ''
    vpnNetwork.value = serverData.vpn_network ?? ''
    udpPort.value = serverData.udp_port ?? ''
    mtu.value = serverData.mtu ?? ''
    
    // Handle arrays safely
    customDNS.value = Array.isArray(serverData.dns) ? serverData.dns : []
    publicIpOrHostname.value = Array.isArray(serverData.public_endpoints) 
      ? (typeof serverData.public_endpoints === 'string' ? [serverData.public_endpoints] : serverData.public_endpoints)
      : []
    pushCustomNetworkRoutes.value = Array.isArray(serverData.network_routes)
      ? serverData.network_routes
      : []
    
    userDatabase.value = serverData.ns_user_db ?? 'main'
    authMode.value = serverData.ns_auth_mode ?? 'username_password'
    routeTrafficThroughVpn.value = serverData.ns_redirect_gateway === '1'
    createAccountForAllUsers.value = false
  } else {
    // Create mode - reset to default values
    enabled.value = true
    name.value = ''
    vpnNetwork.value = ''
    udpPort.value = ''
    mtu.value = ''
    customDNS.value = []
    publicIpOrHostname.value = []
    pushCustomNetworkRoutes.value = []
    userDatabase.value = 'main'
    authMode.value = 'username_password'
    routeTrafficThroughVpn.value = false
    createAccountForAllUsers.value = false
  }
}

function runFieldValidators(
  validators: validationOutput[],
  fieldName: string,
  fieldRef: Ref<any>
): boolean {
  for (const validator of validators) {
    if (!validator.valid) {
      validationErrorBag.value.set(fieldName, [validator.errMessage as string])

      // remember the first field with error for focus management
      if (!firstErrorRef.value) {
        firstErrorRef.value = fieldRef
      }
    }
  }

  return validators.every((validator) => validator.valid)
}

function validateMultiTextFields(
  validators: ((value: string) => validationOutput)[],
  values: string[]
) {
  const validationErrorMessages: string[] = []
  values.forEach(() => {
    validationErrorMessages.push('')
  })

  for (const [index, value] of values.entries()) {
    for (const validator of validators) {
      const validationResult = validator(value)
      if (!validationResult.valid) {
        validationErrorMessages[index] = t(validationResult.errMessage as string)
        break
      }
    }
  }

  return validationErrorMessages
}

function validate() {
  cleanValidationErrors()

  let validPublicIpOrHostname = true
  let validPushCustomNetworkRoutes = true

  // Validate public IP or hostname
  if (publicIpOrHostname.value.length == 0) {
    validationErrorBag.value.set('public_endpoints', ['required'])
    validPublicIpOrHostname = false
  } else {
    publicIpOrHostnameValidationErrors.value = validateMultiTextFields(
      [validateRequired, validateIpAddressOrFQDN],
      publicIpOrHostname.value
    )
    validPublicIpOrHostname = publicIpOrHostnameValidationErrors.value.every((x) => x === '')
  }

  // Validate custom network routes (optional field, but if provided must be valid)
  if (pushCustomNetworkRoutes.value.length > 0) {
    pushCustomNetworkRoutesValidationErrors.value = validateMultiTextFields(
      [validateRequired, validateIp4Cidr],
      pushCustomNetworkRoutes.value
    )
    validPushCustomNetworkRoutes = pushCustomNetworkRoutesValidationErrors.value.every(
      (x) => x === ''
    )
  }

  // Required field validators
  const validators: [validationOutput[], string, Ref<any>][] = [
    [[validateRequired(name.value)], 'server_name', nameRef],
    [[validateRequired(userDatabase.value)], 'ns_user_db', userDatabaseRef],
    [[validateRequired(vpnNetwork.value), validateIp4Cidr(vpnNetwork.value)], 'vpn_network', vpnNetworkRef],
    [[validateRequired(udpPort.value), validatePort(udpPort.value)], 'udp_port', portRef]
  ]

  // reset firstErrorRef for focus management
  firstErrorRef.value = undefined

  const isValidationOk =
    validators
      .map(([validators, fieldName, fieldRef]) =>
        runFieldValidators(validators, fieldName, fieldRef)
      )
      .every((result) => result) &&
    validPublicIpOrHostname &&
    validPushCustomNetworkRoutes

  if (firstErrorRef.value) {
    focusElement(firstErrorRef.value)
  }
  return isValidationOk
}

// async function createOrEditServer() {
//   error.value.notificationTitle = ''
//   error.value.notificationDescription = ''
//   error.value.notificationDetails = ''
//   const isEditing = Boolean(props.itemToEdit?.ns_description)

//   // if (!validate()) {
//   //   return
//   // }

//   isSavingChanges.value = true

//   // set new configuration for openvpn rw instance

//   try {
//     await ubusCall('ns.wgrw', 'create-server', {

//       enabled: enabled.value ? true : false,
//       "server_name": name.value,
//       "vpn_network": vpnNetwork.value,
//       "udp_port": udpPort.value,
//       "public_endpoints": publicIpOrHostname.value,
//       "mtu": mtu.value,
//       "dns": customDNS.value,
//       "ns_user_db": userDatabase.value,
//       "ns_auth_mode": authMode.value,
//       "create_account_for_all_users": createAccountForAllUsers.value,
//       "route_all_traffic": true,
//       "network_routes": routeTrafficThroughVpn.value,
//       "idle_timeout": 301,
//       "auth_timeout": 28801,
//       "login_timeout": 31

//       // instance: props.instanceName,
//       // ns_description: name.value,
//       // enabled: enabled.value ? '1' : '0',
//       // ns_user_db: userDatabase.value,
//       // ns_auth_mode: authMode.value,
//       // dev_type: mode.value === 'routed' ? 'tun' : 'tap',
//       // server: mode.value === 'routed' ? vpnNetwork.value : '',
//       // ns_bridge: mode.value === 'bridged' ? bridge.value : '',
//       // ns_pool_start: mode.value === 'bridged' ? rangeIpStart.value : '',
//       // ns_pool_end: mode.value === 'bridged' ? rangeIpEnd.value : '',
//       // proto: protocol.value,
//       // ifconfig_pool:
//       //   mode.value === 'routed' ? [dynamicRangeIpStart.value, dynamicRangeIpEnd.value] : [],
//       // ns_public_ip: publicIpOrHostname.value,
//       // port: port.value,
//       // ns_local: pushCustomNetworkRoutes.value,
//       // ns_redirect_gateway: routeTrafficThroughVpn.value ? '1' : '0',
//       // client_to_client: clientToClientNetworkTraffic.value ? '1' : '0',
//       // compress: compression.value === 'disabled' ? '' : compression.value,
//       // cipher: cipher.value === 'auto' ? '' : cipher.value,
//       // auth: digest.value === 'auto' ? '' : digest.value,
//       // tls_version_min: minimumTLSVersion.value === 'auto' ? '' : minimumTLSVersion.value,
//       // ns_dhcp_options: customOptions.value
//       //   .filter((option) => option.key)
//       //   .map((option) => ({
//       //     option: option.key,
//       //     value: option.value
//       //   }))
//     })
//   } catch (err: any) {
//     if (err instanceof ValidationError) {
//       validationErrorBag.value = err.errorBag
//     } else {
//       error.value.notificationTitle = isEditing
//         ? t('error.cannot_edit_server')
//         : t('error.cannot_create_server')

//       error.value.notificationDescription = t(getAxiosErrorMessage(err))
//       error.value.notificationDetails = err.toString()
//     }
//     isSavingChanges.value = false
//     return
//   }

//   // import all users for new instance if specified by user
//   try {
//     if (!props.itemToEdit?.ns_description && createAccountForAllUsers.value) {
//       await ubusCall('ns.ovpnrw', 'import-users', { instance: props.instanceName })
//     }
//   } catch (err: any) {
//     error.value.notificationTitle = t('error.cannot_import_users')
//     error.value.notificationDescription = t(getAxiosErrorMessage(err))
//     error.value.notificationDetails = err.toString()
//     return
//   } finally {
//     isSavingChanges.value = false
//   }

//   emit('add-edit-server')
//   close()
// }

async function createOrEditServer() {
  error.value.notificationTitle = ''
  error.value.notificationDescription = ''
  error.value.notificationDetails = ''

  const isEditing = Boolean(props.itemToEdit?.server_name)

  if (!validate()) {
    return
  }

  isSavingChanges.value = true

  // Build payload with all required fields
  const payload: any = {
    enabled: enabled.value,
    server_name: name.value,
    vpn_network: vpnNetwork.value,
    udp_port: udpPort.value ? Number(udpPort.value) : 51820,
    public_endpoints: publicIpOrHostname.value,
    mtu: mtu.value ? Number(mtu.value) : 1420,
    dns: customDNS.value,
    ns_user_db: userDatabase.value,
    ns_auth_mode: authMode.value,
    create_account_for_all_users: createAccountForAllUsers.value,
    route_all_traffic: routeTrafficThroughVpn.value,
    network_routes: pushCustomNetworkRoutes.value,
    idle_timeout: 300,
    auth_timeout: 28800,
    login_timeout: 30
  }

  try {
    if (isEditing) {
      // EDIT SERVER - call edit-server API with instance
      await ubusCall('ns.wgrw', 'edit-server', {
        instance: props.instanceName,
        ...payload
      })
    } else {
      // CREATE SERVER - call create-server API
      await ubusCall('ns.wgrw', 'create-server', payload)
    }
  } catch (err: any) {
    if (err instanceof ValidationError) {
      validationErrorBag.value = err.errorBag
    } else {
      error.value.notificationTitle = isEditing
        ? t('error.cannot_edit_server')
        : t('error.cannot_create_server')
      error.value.notificationDescription = t(getAxiosErrorMessage(err))
      error.value.notificationDetails = err.toString()
    }
    isSavingChanges.value = false
    return
  }

  // Import users ONLY when creating a new server
  try {
    if (!isEditing && createAccountForAllUsers.value) {
      await ubusCall('ns.wgrw', 'import-users', {
        instance: props.instanceName
      })
    }
  } catch (err: any) {
    error.value.notificationTitle = t('error.cannot_import_users')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
    error.value.notificationDetails = err.toString()
    return
  } finally {
    isSavingChanges.value = false
  }

  emit('add-edit-server')
  close()
}



function close() {
  if (!isSavingChanges.value) {
    cleanValidationErrors()
    error.value.notificationTitle = ''
    error.value.notificationDescription = ''
    error.value.notificationDetails = ''
    emit('close')
  }
}

watch(
  () => props.isShown,
  () => {
    if (props.isShown) {
      showAdvancedSettings.value = false
      fetchOptions().then(() => {
        resetForm()
      })
    }
  }
)
</script>

<template>
  <NeSideDrawer :is-shown="isShown" :close-aria-label="t('common.shell.close_side_drawer')" :title="itemToEdit?.server_name
    ? t('standalone.openvpn_rw.edit_server')
    : t('standalone.openvpn_rw.create_server')
    " @close="close()">
    <NeInlineNotification v-if="error.notificationTitle" :title="error.notificationTitle"
      :description="error.notificationDescription" class="mb-6" kind="error"><template v-if="error.notificationDetails"
        #details>
        {{ error.notificationDetails }}
      </template></NeInlineNotification>
    <NeSkeleton v-if="loading" :lines="20" />
    <div v-else class="flex flex-col gap-y-6">
      <div>
        <NeFormItemLabel>{{ t('standalone.openvpn_rw.status') }}</NeFormItemLabel>
        <NeToggle v-model="enabled" :label="enabled ? t('common.enabled') : t('common.disabled')" />
      </div>
      <NeTextInput ref="nameRef" v-model="name" :label="t('standalone.openvpn_rw.server_name')"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('server_name'))" />
      <NeCombobox ref="userDatabaseRef" v-model="userDatabase" :label="t('standalone.openvpn_rw.user_database')"
        :disabled="itemToEdit?.server_name != '' || false" :options="userDatabaseOptions"
        :no-options-label="t('ne_combobox.no_options_label')" :no-results-label="t('ne_combobox.no_results')"
        :optional-label="t('common.optional')" :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('ns_user_db'))"
        :selected-label="t('ne_combobox.selected')" :limited-options-label="t('ne_combobox.limited_options_label')"
        :user-input-label="t('ne_combobox.user_input_label')" />
      <NeCombobox v-model="authMode" :label="t('standalone.openvpn_rw.authentication_mode')" :options="authModeOptions"
        :no-options-label="t('ne_combobox.no_options_label')" :no-results-label="t('ne_combobox.no_results')"
        :optional-label="t('common.optional')" :selected-label="t('ne_combobox.selected')"
        :limited-options-label="t('ne_combobox.limited_options_label')"
        :user-input-label="t('ne_combobox.user_input_label')" />
      <div v-if="!itemToEdit?.server_name">
        <NeFormItemLabel>{{ t('standalone.openvpn_rw.create_accounts_for_all_users') }}
          <NeTooltip><template #content>
              {{ t('standalone.openvpn_rw.create_accounts_for_all_users_tooltip') }}</template></NeTooltip>
        </NeFormItemLabel>
        <NeToggle v-model="createAccountForAllUsers"
          :label="createAccountForAllUsers ? t('common.enabled') : t('common.disabled')" />
      </div>
      <NeTextInput ref="vpnNetworkRef" v-model="vpnNetwork" :label="t('standalone.openvpn_rw.vpn_network')"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('vpn_network'))"><template #tooltip>
          <NeTooltip><template #content>{{
            t('standalone.openvpn_rw.vpn_network_tooltip')
              }}</template></NeTooltip>
        </template></NeTextInput>
      <NeMultiTextInput v-model="publicIpOrHostname" :add-item-label="t('standalone.openvpn_rw.add_public_ip_host')"
        :title="t('standalone.openvpn_rw.public_ip_hostname_unit')"
        :invalid-messages="publicIpOrHostnameValidationErrors"
        :general-invalid-message="t(validationErrorBag.getFirstI18nKeyFor('public_endpoints'))" />
      <NeTextInput ref="portRef" v-model="udpPort" :label="t('UDP Port')" 
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('udp_port'))" />

      <!-- <NeRadioSelection
        v-model="mode"
        :label="t('standalone.openvpn_rw.mode')"
        :options="modeOptions"
      /> -->
      <template v-if="mode === 'bridged'">
        <NeCombobox ref="bridgeRef" v-model="bridge" :label="t('standalone.openvpn_rw.bridge')"
          :options="bridgesOptions" :no-options-label="t('ne_combobox.no_options_label')"
          :no-results-label="t('ne_combobox.no_results')" :optional-label="t('common.optional')"
          :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('ns_bridge'))"
          :selected-label="t('ne_combobox.selected')" :limited-options-label="t('ne_combobox.limited_options_label')"
          :user-input-label="t('ne_combobox.user_input_label')" />
        <NeTextInput ref="rangeIpStartRef" v-model="rangeIpStart" :label="t('standalone.openvpn_rw.range_ip_start')"
          :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('ns_pool_start'))" />
        <NeTextInput ref="rangeIpEndRef" v-model="rangeIpEnd" :label="t('standalone.openvpn_rw.range_ip_end')"
          :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('ns_pool_end'))" />
      </template>
      <template v-else>
        <!-- routed mode - no additional fields needed for WireGuard -->
      </template>
      <div>
        <NeButton kind="tertiary" @click="showAdvancedSettings = !showAdvancedSettings">
          {{ t('common.advanced_settings') }}
          <template #suffix>
            <font-awesome-icon :icon="['fas', showAdvancedSettings ? 'chevron-up' : 'chevron-down']" class="h-4 w-4"
              aria-hidden="true" />
          </template>
        </NeButton>
      </div>
      <template v-if="showAdvancedSettings">
        <div>
          <NeFormItemLabel>{{
            t('standalone.openvpn_rw.route_all_client_traffic_through_vpn')
          }}</NeFormItemLabel>
          <NeToggle v-model="routeTrafficThroughVpn"
            :label="routeTrafficThroughVpn ? t('common.enabled') : t('common.disabled')" />
        </div>
        <NeMultiTextInput v-model="pushCustomNetworkRoutes" :add-item-label="t('standalone.openvpn_rw.add_network')"
          :title="t('Network Routes')" :invalid-messages="pushCustomNetworkRoutesValidationErrors" />
        <NeTextInput ref="mtuRef" v-model="mtu" :label="t('MTU')" />
        <NeMultiTextInput v-model="customDNS" :add-item-label="t('DNS')" :title="t('DNS')" />
      </template>
      <hr />
      <div class="flex justify-end">
        <NeButton kind="tertiary" class="mr-4" @click="close()">{{ t('common.cancel') }}</NeButton>
        <NeButton kind="primary" :disabled="isSavingChanges" :loading="isSavingChanges" @click="createOrEditServer()">{{
          itemToEdit?.server_name ? t('common.save') : t('standalone.openvpn_rw.create')
          }}</NeButton>
      </div>
    </div>
  </NeSideDrawer>
</template>
