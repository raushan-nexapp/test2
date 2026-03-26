<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  SMTP Relay Configuration — msmtp wrapper via ns.smtp RPCD
-->

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import {
  NeButton,
  NeTextInput,
  NeToggle,
  NeCombobox,
  NeInlineNotification,
  NeSkeleton
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const notificationsStore = useNotificationsStore()

// ---- State ----

const loading = ref(true)
const saving = ref(false)
const testing = ref(false)
const fetchError = ref({ title: '', description: '' })

// Form fields
const formHost = ref('')
const formPort = ref('587')
const formFrom = ref('')
const formAuth = ref(false)
const formUser = ref('')
const formPassword = ref('')
const formTls = ref(true)
const formTlsStarttls = ref(true)

// Test email
const testTo = ref('')
const testResult = ref<{ success: boolean; message: string } | null>(null)

// ---- Port options ----

const portOptions = [
  { label: '25 (SMTP)', id: '25' },
  { label: '465 (SMTPS)', id: '465' },
  { label: '587 (Submission)', id: '587' },
  { label: '2525 (Alternate)', id: '2525' }
]

// ---- Computed ----

const tlsLabel = computed(() => {
  if (!formTls.value) return 'None (plaintext)'
  if (formTlsStarttls.value) return 'STARTTLS'
  return 'TLS/SSL'
})

// ---- Data Fetching ----

async function fetchConfig() {
  loading.value = true
  fetchError.value = { title: '', description: '' }
  try {
    const res = await ubusCall('ns.smtp', 'get')
    if (res.data) {
      const d = res.data
      formHost.value = d.host || ''
      formPort.value = d.port || '587'
      formFrom.value = d.from || ''
      formAuth.value = d.auth === 'on'
      formUser.value = d.user || ''
      formPassword.value = d.password || ''
      formTls.value = d.tls === 'on'
      formTlsStarttls.value = d.tls_starttls === 'on'
    }
  } catch (err: any) {
    fetchError.value = { title: 'Error', description: err?.message || 'Failed to load SMTP configuration.' }
  } finally {
    loading.value = false
  }
}

// ---- Save ----

async function saveConfig() {
  saving.value = true
  try {
    const payload: Record<string, string> = {
      account: 'default',
      host: formHost.value.trim(),
      port: formPort.value,
      from: formFrom.value.trim(),
      tls: formTls.value ? 'on' : 'off',
      tls_starttls: formTlsStarttls.value ? 'on' : 'off',
      syslog: 'LOG_MAIL'
    }

    if (formAuth.value) {
      payload.auth = 'on'
      payload.user = formUser.value.trim()
      payload.password = formPassword.value
    } else {
      payload.auth = 'off'
    }

    const res = await ubusCall('ns.smtp', 'set', payload)

    if (res.data?.success) {
      notificationsStore.createNotification({
        title: 'Success',
        description: 'SMTP configuration saved.',
        kind: 'success'
      })
    } else {
      notificationsStore.createNotification({
        title: 'Error',
        description: 'Failed to save SMTP configuration.',
        kind: 'error'
      })
    }
  } catch (err: any) {
    notificationsStore.createNotification({
      title: 'Error',
      description: err?.message || 'Failed to save SMTP configuration.',
      kind: 'error'
    })
  } finally {
    saving.value = false
  }
}

// ---- Test Email ----

async function sendTestEmail() {
  if (!testTo.value.trim()) {
    notificationsStore.createNotification({
      title: 'Warning',
      description: 'Please enter a recipient email address.',
      kind: 'warning'
    })
    return
  }

  testing.value = true
  testResult.value = null

  try {
    const res = await ubusCall('ns.smtp', 'test', { to: testTo.value.trim() })

    if (res.data?.success) {
      testResult.value = {
        success: true,
        message: `Test email sent to ${testTo.value.trim()}`
      }
    } else {
      testResult.value = {
        success: false,
        message: 'Failed to send test email. Check your SMTP settings.'
      }
    }
  } catch {
    testResult.value = {
      success: false,
      message: 'Failed to send test email. Check your SMTP settings.'
    }
  } finally {
    testing.value = false
  }
}

// ---- Lifecycle ----

onMounted(() => {
  fetchConfig()
})
</script>

<template>
  <!-- Loading -->
  <template v-if="loading">
    <NeSkeleton :lines="8" />
  </template>

  <template v-else>
    <!-- Fetch error -->
    <NeInlineNotification
      v-if="fetchError.title"
      kind="error"
      :title="fetchError.title"
      :description="fetchError.description"
      class="mb-4"
    />

    <!-- SMTP Configuration Card -->
    <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <!-- Header -->
      <h4 class="mb-1 text-sm font-semibold text-gray-900 dark:text-gray-100">
        <FontAwesomeIcon :icon="['fas', 'envelope']" class="mr-2 h-4 w-4 text-indigo-500" aria-hidden="true" />
        SMTP Configuration
      </h4>
      <p class="mb-5 text-xs text-gray-500 dark:text-gray-400">
        Configure the SMTP client (msmtp) for sending email notifications from this device.
      </p>

      <div class="space-y-5">
        <!-- SMTP Server + Port -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="sm:col-span-2">
            <NeTextInput
              v-model.trim="formHost"
              label="SMTP Host"
              placeholder="e.g. smtp.gmail.com"
              :disabled="saving"
            />
          </div>
          <NeCombobox
            v-model="formPort"
            :options="portOptions"
            label="Port"
            :noResultsLabel="'No results'"
            :limitedOptionsLabel="'More'"
            :noOptionsLabel="'None'"
            :selected-label="'Selected'"
            :user-input-label="'Custom'"
            :optionalLabel="''"
            :disabled="saving"
          />
        </div>

        <!-- Sender Address -->
        <NeTextInput
          v-model.trim="formFrom"
          label="Sender Address"
          placeholder="e.g. no-reply@example.com"
          :disabled="saving"
        />

        <!-- TLS Settings -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NeToggle
            v-model="formTls"
            :label="formTls ? 'TLS Enabled' : 'TLS Disabled'"
            topLabel="Encryption"
            :disabled="saving"
          />
          <NeToggle
            v-if="formTls"
            v-model="formTlsStarttls"
            :label="formTlsStarttls ? 'STARTTLS' : 'Implicit TLS/SSL'"
            topLabel="TLS Mode"
            :disabled="saving"
          />
        </div>

        <!-- Authentication Toggle -->
        <NeToggle
          v-model="formAuth"
          :label="formAuth ? 'Authentication Enabled' : 'No Authentication'"
          topLabel="Authentication"
          :disabled="saving"
        />

        <!-- Credentials (shown when auth enabled) -->
        <div v-if="formAuth" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <NeTextInput
            v-model.trim="formUser"
            label="Username"
            placeholder="e.g. user@example.com"
            :disabled="saving"
          />
          <NeTextInput
            v-model="formPassword"
            label="Password"
            placeholder="Enter password"
            type="password"
            :disabled="saving"
          />
        </div>
      </div>

      <!-- Save Button -->
      <div class="mt-6">
        <NeButton kind="primary" @click="saveConfig" :loading="saving" :disabled="saving">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Save
        </NeButton>
      </div>
    </div>

    <!-- Test Email Card -->
    <div class="mt-5 rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <h4 class="mb-1 text-sm font-semibold text-gray-900 dark:text-gray-100">
        <FontAwesomeIcon :icon="['fas', 'paper-plane']" class="mr-2 h-4 w-4 text-teal-500" aria-hidden="true" />
        Send Test Email
      </h4>
      <p class="mb-4 text-xs text-gray-500 dark:text-gray-400">
        Send a test email to verify your SMTP configuration is working correctly.
      </p>

      <div class="flex items-end gap-3">
        <div class="flex-1">
          <NeTextInput
            v-model.trim="testTo"
            label="Recipient"
            placeholder="e.g. admin@example.com"
            :disabled="testing"
          />
        </div>
        <NeButton kind="primary" @click="sendTestEmail" :loading="testing" :disabled="testing || !formHost">
          <template #prefix>
            <FontAwesomeIcon :icon="['fas', 'paper-plane']" class="h-4 w-4" aria-hidden="true" />
          </template>
          Send Test
        </NeButton>
      </div>

      <!-- Test Result -->
      <div v-if="testResult" class="mt-4">
        <NeInlineNotification
          :kind="testResult.success ? 'success' : 'error'"
          :title="testResult.success ? 'Test Email Sent' : 'Test Failed'"
          :description="testResult.message"
        />
      </div>
    </div>
  </template>
</template>
