<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import {
  NeHeading,
  NeButton,
  NeTextInput,
  NeToggle,
  getAxiosErrorMessage,
  NeTooltip
} from '@nethesis/vue-components'
import { onMounted, ref } from 'vue'
import { useNotificationsStore } from '@/stores/notifications'
import { getSDControllerApiEndpoint } from '@/lib/config'
import axios from 'axios'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'
import { Saved, Success } from '@/lib/tost';

const notificationsStore = useNotificationsStore()
const { t } = useI18n();

const emit = defineEmits(['close', 'save'])

const saving = ref(false);

// Form fields
const service = ref(false)
const acsUrl = ref("")
const acsUsername = ref("")
const acsPassword = ref("")
const cpeUsername = ref("")
const cpePassword = ref("")
const enableInterval = ref(false)
const interval = ref("")

// Validation error messages
const errorBag = ref<{ [key: string]: string }>({})

const allowPasswordChars = (event: Event) => {
  const input = event.target as HTMLInputElement;
  input.value = input.value.replace(/[^a-zA-Z0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/g, '');
};

const onlyNumbers = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^0-9]/g, '')
}

const onlyValidUrlCharacters = (event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[^a-zA-Z0-9:\/\.\-\_]/g, '')
}

const validate = () => {
  errorBag.value = {}

  if (service.value) {
    if (!acsUrl.value.trim() || acsUrl.value.length > 64) {
      errorBag.value.acsUrl = "ACS URL is required and must be max 64 characters."
    }
    if (!acsUsername.value.trim() || acsUsername.value.length > 32) {
      errorBag.value.acsUsername = "ACS username is required and must be max 32 characters."
    }
    if (!acsPassword.value.trim() || acsPassword.value.length > 32) {
      errorBag.value.acsPassword = "ACS password is required and must be max 32 characters."
    }
  }

  return Object.keys(errorBag.value).length === 0
}

const saveRule = async () => {
  if (!validate()) return
  saving.value = true

  try {
    const payload = {
      service: service.value ? "enable" : "disable",
      acs_url: acsUrl.value,
      acs_username: acsUsername.value,
      acs_password: acsPassword.value,
      cpe_username: cpeUsername.value,
      cpe_password: cpePassword.value,
      enable_interval: enableInterval.value ? "enable" : "disable",
      interval: interval.value
    }

    const response = await axios.post(`${getSDControllerApiEndpoint()}/tr069`, {
      method: "set-config",
      payload,
    });

    if (response.data.code === 200) {
      notificationsStore.createNotification({
        title: Success,
        description: Saved,
        kind: 'success'
      })
      emit('save', payload)
    }
  } catch (err) {
    console.error("Error saving rule:", getAxiosErrorMessage(err))
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  getLists()
})

const getLists = async () => {
  try {
    const response = await axios.post(`${getSDControllerApiEndpoint()}/tr069`, {
      method: 'get-config',
      payload: {}
    });

    if (response.data.code === 200) {
      const dataNew = response.data.data
      service.value = dataNew.service === 'enable';
      acsUrl.value = dataNew.acs_url || '';
      acsUsername.value = dataNew.acs_username || '';
      acsPassword.value = dataNew.acs_password || '';
      cpeUsername.value = dataNew.cpe_username || '';
      cpePassword.value = dataNew.cpe_password || '';
      enableInterval.value = dataNew.enable_interval === 'enable';
      interval.value = dataNew.interval || '';
    }
  } catch (err) {
    console.error('Error fetching TR069 config:', err)
  }
};
</script>

<template>
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'sliders']" class="mr-2 h-5 w-5" aria-hidden="true" />
    {{ t('TR069') }}
  </NeHeading>
  <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Configure TR069 service settings, including ACS credentials and connection intervals for remote device management.
  </p>

  <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
    <NeToggle v-model="service" :label="service ? 'Enable' : 'Disable'" :topLabel="'Service'" />

    <template v-if="service">
      <!-- ACS Server Settings -->
      <div class="mt-5">
        <div class="mb-3 flex items-center gap-2">
          <FontAwesomeIcon :icon="['fas', 'cloud']" class="h-4 w-4 text-indigo-500" aria-hidden="true" />
          <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">ACS Server</h5>
        </div>
        <div
          class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50 flex flex-col gap-y-3">
          <NeTextInput @input="onlyValidUrlCharacters" v-model="acsUrl" :invalidMessage="errorBag.acsUrl"
            :label="t('ACS URL')" :placeholder="t('Enter ACS URL')">
            <template #tooltip>
              <NeTooltip>
                <template #content>Enter the URL of auto configuration server.</template>
              </NeTooltip>
            </template>
          </NeTextInput>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NeTextInput @input="allowPasswordChars" v-model="acsUsername" :invalidMessage="errorBag.acsUsername"
              :label="t('ACS Username')" :placeholder="t('Enter ACS Username')">
              <template #tooltip>
                <NeTooltip>
                  <template #content>Enter the username provided by your ACS server or ISP for authentication.
                  </template>
                </NeTooltip>
              </template>
            </NeTextInput>

            <NeTextInput type="password" @input="allowPasswordChars" v-model="acsPassword"
              :invalidMessage="errorBag.acsPassword" :label="t('ACS Password')"
              :placeholder="t('Enter ACS Password')">
              <template #tooltip>
                <NeTooltip>
                  <template #content>Enter the password for ACS username.</template>
                </NeTooltip>
              </template>
            </NeTextInput>
          </div>
        </div>
      </div>

      <!-- CPE Credentials -->
      <div class="mt-5">
        <div class="mb-3 flex items-center gap-2">
          <FontAwesomeIcon :icon="['fas', 'user-shield']" class="h-4 w-4 text-emerald-500" aria-hidden="true" />
          <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">CPE Credentials</h5>
        </div>
        <div
          class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50 flex flex-col gap-y-3">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NeTextInput @input="allowPasswordChars" v-model="cpeUsername" :invalidMessage="errorBag.cpeUsername"
              :label="t('CPE Username')" :placeholder="t('Enter CPE Username')">
              <template #tooltip>
                <NeTooltip>
                  <template #content>This is the username the ACS will use to authenticate.</template>
                </NeTooltip>
              </template>
            </NeTextInput>

            <NeTextInput type="password" @input="allowPasswordChars" v-model="cpePassword"
              :invalidMessage="errorBag.cpePassword" :label="t('CPE Password')"
              :placeholder="t('Enter CPE Password')">
              <template #tooltip>
                <NeTooltip>
                  <template #content>Enter the password for CPE username.</template>
                </NeTooltip>
              </template>
            </NeTextInput>
          </div>
        </div>
      </div>

      <!-- Connection Interval -->
      <div class="mt-5">
        <div class="mb-3 flex items-center gap-2">
          <FontAwesomeIcon :icon="['fas', 'clock']" class="h-4 w-4 text-amber-500" aria-hidden="true" />
          <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Connection Interval</h5>
        </div>
        <div
          class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50 flex flex-col gap-y-3">
          <NeToggle v-model="enableInterval" :label="enableInterval ? 'Enabled' : 'Disabled'"
            :topLabel="'Periodic Inform'" />

          <NeTextInput v-if="enableInterval" @input="onlyNumbers" v-model="interval"
            :invalidMessage="errorBag.interval" :label="t('Interval (seconds)')"
            :placeholder="t('Enter Interval')" class="max-w-xs">
            <template #tooltip>
              <NeTooltip>
                <template #content>How often the CPE will connect to ACS.</template>
              </NeTooltip>
            </template>
          </NeTextInput>
        </div>
      </div>

      <NeButton class="mt-5" :disabled="saving" :loading="saving" kind="primary" size="lg"
        @click.prevent="saveRule()">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" />
        </template>
        {{ t('common.save') }}
      </NeButton>
    </template>
  </div>
</template>
