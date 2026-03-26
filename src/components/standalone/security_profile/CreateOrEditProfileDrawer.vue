<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  NeSideDrawer, NeButton, NeTextInput, NeToggle, NeCombobox
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const props = defineProps<{
  isShown: boolean
  editing: any
  profileTypes: any[]
}>()

const emit = defineEmits(['close', 'saved'])

const saving = ref(false)
const id = ref('')
const name = ref('')
const type = ref('antivirus')
const enabled = ref(true)

// Type-specific fields
const policy = ref('balanced')
const action = ref('block')
const scanHttp = ref(true)
const maxFilesize = ref('25')
const sslMode = ref('certificate')
// Webfilter
const wfMode = ref('blacklist')
const safeSearch = ref(false)
const blockedCategories = ref('')
// Appcontrol
const defaultAction = ref('allow')
const blockedApps = ref('')
// Antispam
const rejectScore = ref('15')
const greylistScore = ref('4')
const spamTimeout = ref('120')

watch(() => props.isShown, (val) => {
  if (val && props.editing) {
    id.value = props.editing.id || ''
    name.value = props.editing.name || ''
    type.value = props.editing.type || 'antivirus'
    enabled.value = props.editing.enabled === '1'
    policy.value = props.editing.policy || 'balanced'
    action.value = props.editing.action || 'block'
    scanHttp.value = props.editing.scan_http === '1'
    maxFilesize.value = props.editing.max_filesize || '25'
    sslMode.value = props.editing.mode || 'certificate'
    // Webfilter
    wfMode.value = props.editing.mode || 'blacklist'
    safeSearch.value = props.editing.safe_search === '1'
    blockedCategories.value = (props.editing.blocked_categories || []).join(', ')
    // Appcontrol
    defaultAction.value = props.editing.default_action || 'allow'
    blockedApps.value = (props.editing.blocked_apps || []).join(', ')
    // Antispam
    rejectScore.value = props.editing.reject_score || '15'
    greylistScore.value = props.editing.greylist_score || '4'
    spamTimeout.value = props.editing.timeout || '120'
  } else if (val) {
    id.value = ''
    name.value = ''
    type.value = 'antivirus'
    enabled.value = true
    policy.value = 'balanced'
    action.value = 'block'
    scanHttp.value = true
    maxFilesize.value = '25'
    sslMode.value = 'certificate'
    wfMode.value = 'blacklist'
    safeSearch.value = false
    blockedCategories.value = ''
    defaultAction.value = 'allow'
    blockedApps.value = ''
    rejectScore.value = '15'
    greylistScore.value = '4'
    spamTimeout.value = '120'
  }
})

const save = async () => {
  if (!name.value.trim()) {
    notificationsStore.createNotification({ title: 'Validation', description: 'Profile name is required.', kind: 'error' })
    return
  }
  saving.value = true
  try {
    const method = props.editing ? 'edit-profile' : 'add-profile'
    const autoId = 'prof_' + name.value.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 28)
    const payload: any = {
      id: props.editing ? props.editing.id : autoId,
      data: {
        name: name.value,
        type: type.value,
        enabled: enabled.value ? '1' : '0',
      }
    }

    // Type-specific fields
    if (type.value === 'ips') {
      payload.data.policy = policy.value
    } else if (type.value === 'antivirus') {
      payload.data.action = action.value
      payload.data.scan_http = scanHttp.value ? '1' : '0'
      payload.data.max_filesize = maxFilesize.value
    } else if (type.value === 'ssl_inspection') {
      payload.data.mode = sslMode.value
    } else if (type.value === 'webfilter') {
      payload.data.mode = wfMode.value
      payload.data.safe_search = safeSearch.value ? '1' : '0'
      payload.data.blocked_categories = blockedCategories.value
        .split(',').map((s: string) => s.trim()).filter(Boolean)
    } else if (type.value === 'appcontrol') {
      payload.data.default_action = defaultAction.value
      payload.data.blocked_apps = blockedApps.value
        .split(',').map((s: string) => s.trim()).filter(Boolean)
    } else if (type.value === 'antispam') {
      payload.data.reject_score = rejectScore.value
      payload.data.greylist_score = greylistScore.value
      payload.data.timeout = spamTimeout.value
    }

    const res = await ubusCall('ns.secprofile', method, payload)
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
    } else {
      notificationsStore.createNotification({ title: 'Success', description: 'Profile saved.', kind: 'success' })
      emit('saved')
      emit('close')
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to save profile.', kind: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <NeSideDrawer :isShown="isShown" :title="editing ? 'Edit Profile' : 'Add Security Profile'" closeAriaLabel="Close" @close="$emit('close')">
    <div class="space-y-4">
      <NeTextInput v-model="name" label="Profile Name" placeholder="Enter name" />

      <NeCombobox v-if="!editing" v-model="type" :options="[
        { label: 'Antivirus', id: 'antivirus' },
        { label: 'IPS', id: 'ips' },
        { label: 'Web Filter', id: 'webfilter' },
        { label: 'App Control', id: 'appcontrol' },
        { label: 'Anti-Spam', id: 'antispam' },
        { label: 'SSL Inspection', id: 'ssl_inspection' },
      ]" label="Profile Type" :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeToggle v-model="enabled" :label="enabled ? 'Enabled' : 'Disabled'" topLabel="Status" />

      <!-- IPS specific -->
      <template v-if="type === 'ips'">
        <NeCombobox v-model="policy" :options="[
          { label: 'Connectivity', id: 'connectivity' },
          { label: 'Balanced', id: 'balanced' },
          { label: 'Security', id: 'security' },
        ]" label="IPS Policy" :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
      </template>

      <!-- AV specific -->
      <template v-if="type === 'antivirus'">
        <NeToggle v-model="scanHttp" :label="scanHttp ? 'Yes' : 'No'" topLabel="Scan HTTP Traffic" />
        <NeTextInput v-model="maxFilesize" label="Max File Size (MB)" />
        <NeCombobox v-model="action" :options="[
          { label: 'Block', id: 'block' },
          { label: 'Alert', id: 'alert' },
        ]" label="Action" :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
      </template>

      <!-- SSL specific -->
      <template v-if="type === 'ssl_inspection'">
        <NeCombobox v-model="sslMode" :options="[
          { label: 'None', id: 'none' },
          { label: 'Certificate Inspection', id: 'certificate' },
          { label: 'Deep Inspection', id: 'deep' },
        ]" label="SSL Mode" :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
      </template>

      <!-- Web Filter specific -->
      <template v-if="type === 'webfilter'">
        <NeCombobox v-model="wfMode" :options="[
          { label: 'Blacklist', id: 'blacklist' },
          { label: 'Whitelist', id: 'whitelist' },
        ]" label="Filter Mode" :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
        <NeToggle v-model="safeSearch" :label="safeSearch ? 'Enabled' : 'Disabled'" topLabel="Safe Search" />
        <NeTextInput v-model="blockedCategories" label="Blocked Categories" placeholder="adult, gambling, malware (comma-separated)" />
      </template>

      <!-- App Control specific -->
      <template v-if="type === 'appcontrol'">
        <NeCombobox v-model="defaultAction" :options="[
          { label: 'Allow', id: 'allow' },
          { label: 'Block', id: 'block' },
        ]" label="Default Action" :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
        <NeTextInput v-model="blockedApps" label="Blocked Apps" placeholder="netify.facebook, netify.instagram (comma-separated)" />
      </template>

      <!-- Anti-Spam specific -->
      <template v-if="type === 'antispam'">
        <NeTextInput v-model="rejectScore" label="Reject Score" placeholder="15" />
        <NeTextInput v-model="greylistScore" label="Greylist Score" placeholder="4" />
        <NeTextInput v-model="spamTimeout" label="Timeout (seconds)" placeholder="120" />
      </template>
    </div>

    <div class="flex justify-end mt-6 gap-3">
      <NeButton kind="tertiary" @click="$emit('close')">Cancel</NeButton>
      <NeButton kind="primary" :loading="saving" @click="save">
        <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="mr-2" />
        {{ editing ? 'Update' : 'Create' }}
      </NeButton>
    </div>
  </NeSideDrawer>
</template>
