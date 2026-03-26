<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useNotificationsStore } from '@/stores/notifications';
import { NeToggle, NeTextInput, NeButton, NeInlineNotification, NeHeading, NeTooltip } from '@nethesis/vue-components';
import axios from 'axios';
import { getSDControllerApiEndpoint } from '@/lib/config';
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { Saved, Success } from '@/lib/tost';

const { t } = useI18n();
const notificationsStore = useNotificationsStore();

const status = ref(false);
const serverAddress = ref('');
const sharedSecret = ref('');
const loading = ref(false);
const saving = ref(false);
const error = ref({ title: '', description: '' });
const errorBag = ref<{ [key: string]: string }>({});

onMounted(() => {
  fetchConfiguration();
});

async function fetchConfiguration() {
  try {
    loading.value = true;
    const response = await axios.post(`${getSDControllerApiEndpoint()}/tacc`, {
      method: 'get-config',
      payload: {}
    });

    if (response.data.code === 200) {
      const config = response.data.data;
      status.value = config.service === 'enable';
      serverAddress.value = config.server;
      sharedSecret.value = config.secret;
    }
  } catch (err) {
    error.value = { title: 'Error', description: 'Failed to fetch TACACS+ configuration.' };
  } finally {
    loading.value = false;
  }
}

function validate(): boolean {
  errorBag.value = {};
  if (!serverAddress.value || serverAddress.value.trim() === '') {
    errorBag.value.server = 'Server address is required';
  }
  if (!sharedSecret.value || sharedSecret.value.trim() === '') {
    errorBag.value.secret = 'Shared secret is required';
  }
  return Object.keys(errorBag.value).length === 0;
}

async function saveSettings() {
  if (status.value && !validate()) return;
  try {
    saving.value = true;
    const response = await axios.post(`${getSDControllerApiEndpoint()}/tacc`, {
      method: 'set-config',
      payload: {
        service: status.value ? 'enable' : 'disable',
        server: serverAddress.value,
        secret: sharedSecret.value
      }
    });

    if (response.data.code === 200) {
      notificationsStore.createNotification({
        title: Success,
        description: Saved,
        kind: 'success'
      });
    } else {
      throw new Error('Failed to save configuration.');
    }
  } catch (err) {
    console.error("Error:", err);
    error.value = { title: 'Error', description: 'Failed to save TACACS+ configuration.' };
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <NeHeading tag="h3" class="mb-2">
    <FontAwesomeIcon :icon="['fas', 'shield-halved']" class="mr-2 h-5 w-5" aria-hidden="true" />
    {{ t('TACACS+ Configuration') }}
  </NeHeading>
  <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
    Enable or disable TACACS+ authentication and configure server connection settings.
  </p>

  <NeInlineNotification v-if="error.title" class="mb-4" kind="error" :title="error.title"
    :description="error.description" />

  <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
    <NeToggle v-model="status" :topLabel="t('Service')" :label="status ? 'Enable' : 'Disable'" />

    <template v-if="status">
      <!-- Server Settings -->
      <div class="mt-5">
        <div class="mb-3 flex items-center gap-2">
          <FontAwesomeIcon :icon="['fas', 'server']" class="h-4 w-4 text-indigo-500" aria-hidden="true" />
          <h5 class="text-sm font-semibold text-gray-900 dark:text-gray-100">Server Settings</h5>
        </div>
        <div
          class="rounded-md border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800/50 flex flex-col gap-y-3">
          <NeTextInput v-model="serverAddress" :label="t('Server Address')"
            :placeholder="t('Enter Server Address')" :invalidMessage="errorBag.server">
            <template #tooltip>
              <NeTooltip>
                <template #content>Enter the IP address or hostname of your TACACS+ server.</template>
              </NeTooltip>
            </template>
          </NeTextInput>

          <NeTextInput type="password" v-model="sharedSecret" :label="t('Shared Secret')"
            :placeholder="t('Enter Shared Secret')" :invalidMessage="errorBag.secret">
            <template #tooltip>
              <NeTooltip>
                <template #content>Enter the shared secret key configured on your TACACS+ server.</template>
              </NeTooltip>
            </template>
          </NeTextInput>
        </div>
      </div>

    </template>

    <NeButton class="mt-5" :disabled="saving" :loading="saving" kind="primary" size="lg"
      @click.prevent="saveSettings()">
      <template #prefix>
        <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" />
      </template>
      {{ t('common.save') }}
    </NeButton>
  </div>
</template>
