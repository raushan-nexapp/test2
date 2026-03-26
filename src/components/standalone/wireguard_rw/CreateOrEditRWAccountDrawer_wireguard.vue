<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  MessageBag,
  validateIpAddress,
  validatePositiveInteger,
  validateRequired,
  type validationOutput
} from '@/lib/validation'
import {
  NeInlineNotification,
  NeSideDrawer,
  NeButton,
  NeCombobox,
  NeSkeleton,
  type NeComboboxOption,
  NeFormItemLabel,
  NeTextInput,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { NeToggle } from '@nethesis/vue-components'
import { useI18n } from 'vue-i18n'
import { ValidationError, ubusCall } from '@/lib/standalone/ubus'
import type { RWServer, RWAccount } from '@/views/standalone/vpn/WireGuardRoadWarriorView.vue'
import type { User } from '../users_database/UsersDatabaseManager.vue'
import NeMultiTextInput, { type KeyValueItem } from '../NeMultiTextInput.vue'

const props = defineProps<{
  isShown: boolean
  itemToEdit?: RWAccount
  instanceData: RWServer
  instanceName: string
}>()

const { t } = useI18n()

const emit = defineEmits(['close', 'add-account', 'edit-account'])

const loading = ref(false)
const isSavingChanges = ref(false)
const error = ref({
  notificationTitle: '',
  notificationDescription: '',
  notificationDetails: ''
})
const validationErrorBag = ref(new MessageBag())

// form fields
const enabled = ref(true)
const username = ref('')
const reservedIp = ref('')
const description = ref('')
const certificateExpiration = ref('3650')
const routeTrafficThroughVpn = ref(false)
const routeAllClientTrafficThroughVpn = ref(false)
const pushCustomNetworkRoutes = ref<string[]>([])


const showAdvancedSettings = ref(false)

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
// const usernameOptions = ref<NeComboboxOption[]>([])

const usernameOptions = ref<NeComboboxOption[]>([
  { id: 'test', label: 'test' },
  { id: 'john', label: 'john' }
])


async function fetchOptions() {
  try {
    loading.value = true
    usernameOptions.value = (
      await ubusCall('ns.users', 'list-users', {
        database: props.instanceData.ns_user_db
      })
    ).data.users.map((user: User) => ({
      id: user.name,
      label: user.name,
      description: user.description
    }))
  } catch (err: any) {
    error.value.notificationTitle = t('error.cannot_retrieve_users')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
    error.value.notificationDetails = err.toString()
  } finally {
    loading.value = false
  }
}


console.log('usernameOptions====', usernameOptions)

// async function resetForm() {
//   enabled.value = props.itemToEdit ? props.itemToEdit.openvpn_enabled === '1' : true
//   username.value = props.itemToEdit?.name ?? usernameOptions.value?.[0]?.id ?? ''
//   reservedIp.value = props.itemToEdit?.openvpn_ipaddr ?? ''
//   certificateExpiration.value = props.itemToEdit ? '' : '3650'
// }

console.log('itemToEdit====', props.itemToEdit)

async function resetForm() {
  // enabled flag
  enabled.value = props.itemToEdit?.enabled ?? true

  // username
  username.value =
    props.itemToEdit?.username ??
    usernameOptions.value?.[0]?.id ??
    ''

  // reserved IP
  reservedIp.value = props.itemToEdit?.reserved_ip ?? ''

  // description
  description.value = props.itemToEdit?.description ?? ''

  // route all traffic
  routeAllClientTrafficThroughVpn.value =
    props.itemToEdit?.route_all_traffic ?? false

  // local / custom routes
  pushCustomNetworkRoutes.value =
    props.itemToEdit?.local_networks ?? []

  // advanced toggles (safe defaults)
  routeTrafficThroughVpn.value =
    props.itemToEdit?.additional_preshared_key_enabled ?? false
}



function runValidators(validators: validationOutput[], label: string): boolean {
  for (const validator of validators) {
    if (!validator.valid) {
      validationErrorBag.value.set(label, [validator.errMessage as string])
    }
  }

  return validators.every((validator) => validator.valid)
}

function validate() {
  validationErrorBag.value.clear()

  // validators used only when creating an account
  const createAccountValidators: [validationOutput[], string][] = [
    [
      [
        validateRequired(certificateExpiration.value),
        validatePositiveInteger(certificateExpiration.value)
      ],
      'expiration'
    ]
  ]

  // applied only if reserved ip field is filled in
  const reservedIpValidator: [validationOutput[], string] = [
    [validateIpAddress(reservedIp.value)],
    'ipaddr'
  ]

  const validators: [validationOutput[], string][] = [
    [[validateRequired(username.value)], 'username'],
    ...(!reservedIp.value ? [] : [reservedIpValidator]),
    ...(props.itemToEdit ? [] : createAccountValidators)
  ]

  return validators
    .map(([validator, label]) => runValidators(validator, label))
    .every((result) => result)
}

// async function createOrEditAccount() {
//   error.value.notificationTitle = ''
//   error.value.notificationDescription = ''
//   error.value.notificationDetails = ''
//   const isEditing = Boolean(props.itemToEdit)

//   const requestType = isEditing ? 'edit-user' : 'add-user'

//   // if (!validate()) {
//   //   return
//   // }

//   isSavingChanges.value = true
//   try {
//     await ubusCall('ns.ovpnrw', requestType, {
//       instance: props.instanceName,
//       username: "test",
//       enabled: enabled.value ? '1' : '0',
//       ipaddr: reservedIp.value,
//       // include certificate expiration if user is being added
//       ...(isEditing ? {} : { expiration: certificateExpiration.value })
//     })
//     isSavingChanges.value = false

//     if (isEditing) {
//       emit('edit-account')
//     } else {
//       emit('add-account')
//     }

//     close()
//   } catch (err: any) {
//     if (err instanceof ValidationError) {
//       validationErrorBag.value = err.errorBag
//     } else {
//       error.value.notificationTitle = isEditing
//         ? t('error.cannot_edit_account')
//         : t('error.cannot_create_account')

//       error.value.notificationDescription = t(getAxiosErrorMessage(err))
//       error.value.notificationDetails = err.toString()
//     }
//     isSavingChanges.value = false
//     return
//   }
// }

async function createOrEditAccount() {
  error.value.notificationTitle = ''
  error.value.notificationDescription = ''
  error.value.notificationDetails = ''

  const isEditing = Boolean(props.itemToEdit)

  isSavingChanges.value = true

  try {
    if (!isEditing) {
      // ✅ ADD USER (WireGuard)
      await ubusCall('ns.wgrw', 'add-user', {
        instance: props.instanceName,
        username: username.value,
        description: description.value || 'RW user',
        reserved_ip: reservedIp.value,
        route_all_traffic: routeAllClientTrafficThroughVpn.value,
        local_networks: pushCustomNetworkRoutes.value,
        remote_networks: []
      })

      emit('add-account')
    } else {
      // ✅ EDIT USER (WireGuard)
      await ubusCall('ns.wgrw', 'edit-user', {
        instance: props.instanceName,
        username: username.value,
        reserved_ip: reservedIp.value,
        description: description.value || 'RW user',
        route_all_traffic: routeAllClientTrafficThroughVpn.value,
        local_networks: pushCustomNetworkRoutes.value,
        remote_networks: []
      })

      emit('edit-account')
    }
    emit('close')
    close()
  } catch (err: any) {
    if (err instanceof ValidationError) {
      validationErrorBag.value = err.errorBag
    } else {
      error.value.notificationTitle = isEditing
        ? t('error.cannot_edit_account')
        : t('error.cannot_create_account')

      error.value.notificationDescription = t(getAxiosErrorMessage(err))
      error.value.notificationDetails = err.toString()
    }
  } finally {
    isSavingChanges.value = false
  }
}


function close() {
  if (!isSavingChanges.value) {
    validationErrorBag.value.clear()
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
      fetchOptions().then(() => {
        resetForm()
      })
    }
  }
)
</script>

<template>
  <NeSideDrawer :is-shown="isShown" :close-aria-label="t('common.shell.close_side_drawer')" :title="itemToEdit
    ? t('standalone.openvpn_rw.edit_vpn_account')
    : t('standalone.openvpn_rw.add_vpn_account')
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
      <NeCombobox v-model="username" :label="t('standalone.openvpn_rw.user')" :disabled="Boolean(itemToEdit)"
        :options="usernameOptions" :no-options-label="t('ne_combobox.no_options_label')"
        :no-results-label="t('ne_combobox.no_results')" :optional-label="t('common.optional')"
        :placeholder="t('standalone.openvpn_rw.choose_user_from_database')" :selected-label="t('ne_combobox.selected')"
        :limited-options-label="t('ne_combobox.limited_options_label')"
        :user-input-label="t('ne_combobox.user_input_label')" />
      <NeInlineNotification v-if="itemToEdit?.expired" kind="warning"
        :title="t('standalone.openvpn_rw.certificate_expired')"
        :description="t('standalone.openvpn_rw.certificate_expired_message')" />
      <NeTextInput v-model="reservedIp" :label="t('standalone.openvpn_rw.reserved_ip')" :helper-text="t('standalone.openvpn_rw.reserved_ip_helper', {
        range: instanceData.ifconfig_pool
          ? `${instanceData.ifconfig_pool[0]}-${instanceData.ifconfig_pool[1]}`
          : ''
      })
        " :optional="true" :optional-label="t('common.optional')" />
      <NeTextInput v-model="description" :label="t('Description')" />
      <!-- <NeTextInput
        v-if="!itemToEdit"
        v-model="certificateExpiration"
        type="number"
        :label="t('standalone.openvpn_rw.certificate_expiration_days')"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('expiration'))"
      /> -->
      <div>
        <NeFormItemLabel>{{
          t('Additional Preshared Key')
          }}</NeFormItemLabel>
        <NeToggle v-model="routeTrafficThroughVpn"
          :label="routeTrafficThroughVpn ? t('common.enabled') : t('common.disabled')" />
      </div>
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
          <NeToggle v-model="routeAllClientTrafficThroughVpn"
            :label="routeAllClientTrafficThroughVpn ? t('common.enabled') : t('common.disabled')" />
        </div>

        <NeMultiTextInput v-model="pushCustomNetworkRoutes" :add-item-label="t('Add Network')"
          :title="t('Network Routes')"
          :general-invalid-message="t(validationErrorBag.getFirstI18nKeyFor('ns_public_ip'))" />

      </template>
      <hr />
      <div class="flex justify-end">
        <NeButton kind="tertiary" class="mr-4" @click="close()">{{ t('common.cancel') }}</NeButton>
        <NeButton kind="primary" :disabled="isSavingChanges" :loading="isSavingChanges" @click="createOrEditAccount()">
          {{
            Boolean(itemToEdit)
              ? t('standalone.openvpn_rw.edit_account')
              : t('standalone.openvpn_rw.add_account')
          }}</NeButton>
      </div>
    </div>
  </NeSideDrawer>
</template>
