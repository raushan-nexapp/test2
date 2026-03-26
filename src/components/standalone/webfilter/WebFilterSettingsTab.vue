<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NeButton, NeToggle, NeTextInput, NeCombobox } from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const loading = ref(false)
const enabled = ref(false)
const mode = ref('dns')
const safeSearch = ref(false)
const logLevel = ref('warning')
const redirectIp = ref('')
const blockPage = ref('')

onMounted(async () => {
  try {
    const res = await ubusCall('ns.webfilter', 'get-settings', {})
    const d = res.data
    if (d) {
      enabled.value = d.enabled === '1'
      mode.value = d.mode || 'dns'
      safeSearch.value = d.safe_search === '1'
      logLevel.value = d.log_level || 'warning'
      redirectIp.value = d.redirect_ip || ''
      blockPage.value = d.block_page || ''
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to load settings.', kind: 'error' })
  }
})

const save = async () => {
  loading.value = true
  try {
    const res = await ubusCall('ns.webfilter', 'set-settings', {
      data: {
        enabled: enabled.value,
        mode: mode.value,
        safe_search: safeSearch.value,
        log_level: logLevel.value,
        redirect_ip: redirectIp.value,
        block_page: blockPage.value,
      }
    })
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
    } else {
      notificationsStore.createNotification({ title: 'Success', description: 'Settings saved.', kind: 'success' })
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to save settings.', kind: 'error' })
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="space-y-6 max-w-lg">
    <NeToggle v-model="enabled" :label="enabled ? 'Enabled' : 'Disabled'" topLabel="Web Filter Service" />

    <template v-if="enabled">
      <NeCombobox v-model="mode" :options="[
        { label: 'DNS Sinkhole', id: 'dns' },
        { label: 'Transparent Proxy', id: 'transparent' },
      ]" label="Filtering Mode" :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeToggle v-model="safeSearch" :label="safeSearch ? 'Enabled' : 'Disabled'" topLabel="Safe Search" />

      <NeCombobox v-model="logLevel" :options="[
        { label: 'None', id: 'none' },
        { label: 'Warning', id: 'warning' },
        { label: 'Info', id: 'info' },
        { label: 'Debug', id: 'debug' },
      ]" label="Log Level" :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeTextInput v-model="redirectIp" label="Redirect IP" placeholder="Optional block page IP" />
      <NeTextInput v-model="blockPage" label="Block Page URL" placeholder="Optional custom block page" />
    </template>

    <NeButton kind="primary" size="lg" :loading="loading" @click="save">
      <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="mr-2" />
      Save
    </NeButton>
  </div>
</template>
