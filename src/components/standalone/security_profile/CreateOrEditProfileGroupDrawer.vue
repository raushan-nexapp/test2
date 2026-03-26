<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import {
  NeSideDrawer, NeButton, NeTextInput, NeCombobox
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
  profiles: any[]
}>()

const emit = defineEmits(['close', 'saved'])

const saving = ref(false)
const name = ref('')
const description = ref('')
const avProfile = ref('')
const ipsProfile = ref('')
const webfilterProfile = ref('')
const appcontrolProfile = ref('')
const antispamProfile = ref('')
const sslProfile = ref('')

const profileOptionsByType = (type: string) => {
  const items = props.profiles
    .filter((p: any) => p.type === type && p.section_type !== 'profile_group')
    .map((p: any) => ({ label: p.name || p.id, id: p.id }))
  return [{ label: 'None', id: '' }, ...items]
}

const avOptions = computed(() => profileOptionsByType('antivirus'))
const ipsOptions = computed(() => profileOptionsByType('ips'))
const wfOptions = computed(() => profileOptionsByType('webfilter'))
const appOptions = computed(() => profileOptionsByType('appcontrol'))
const spamOptions = computed(() => profileOptionsByType('antispam'))
const sslOptions = computed(() => profileOptionsByType('ssl_inspection'))

watch(() => props.isShown, (val) => {
  if (val && props.editing) {
    name.value = props.editing.name || ''
    description.value = props.editing.description || ''
    avProfile.value = props.editing.av_profile || ''
    ipsProfile.value = props.editing.ips_profile || ''
    webfilterProfile.value = props.editing.webfilter_profile || ''
    appcontrolProfile.value = props.editing.appcontrol_profile || ''
    antispamProfile.value = props.editing.antispam_profile || ''
    sslProfile.value = props.editing.ssl_profile || ''
  } else if (val) {
    name.value = ''
    description.value = ''
    avProfile.value = ''
    ipsProfile.value = ''
    webfilterProfile.value = ''
    appcontrolProfile.value = ''
    antispamProfile.value = ''
    sslProfile.value = ''
  }
})

const save = async () => {
  if (!name.value.trim()) {
    notificationsStore.createNotification({ title: 'Validation', description: 'Group name is required.', kind: 'error' })
    return
  }
  saving.value = true
  try {
    const method = props.editing ? 'edit-profile' : 'add-profile'
    const autoId = 'grp_' + name.value.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 28)
    const payload: any = {
      id: props.editing ? props.editing.id : autoId,
      data: {
        name: name.value,
        section_type: 'profile_group',
        description: description.value,
        av_profile: avProfile.value,
        ips_profile: ipsProfile.value,
        webfilter_profile: webfilterProfile.value,
        appcontrol_profile: appcontrolProfile.value,
        antispam_profile: antispamProfile.value,
        ssl_profile: sslProfile.value,
      }
    }
    const res = await ubusCall('ns.secprofile', method, payload)
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
    } else {
      notificationsStore.createNotification({ title: 'Success', description: 'Profile group saved.', kind: 'success' })
      emit('saved')
      emit('close')
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to save profile group.', kind: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <NeSideDrawer :isShown="isShown" :title="editing ? 'Edit Profile Group' : 'Add Profile Group'" closeAriaLabel="Close" @close="$emit('close')">
    <div class="space-y-4">
      <NeTextInput v-model="name" label="Group Name" placeholder="Enter name" />
      <NeTextInput v-model="description" label="Description" placeholder="Optional description" />

      <NeCombobox v-model="avProfile" :options="avOptions" label="Antivirus Profile"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="ipsProfile" :options="ipsOptions" label="IPS Profile"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="webfilterProfile" :options="wfOptions" label="Web Filter Profile"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="appcontrolProfile" :options="appOptions" label="App Control Profile"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="antispamProfile" :options="spamOptions" label="Anti-Spam Profile"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="sslProfile" :options="sslOptions" label="SSL Inspection Profile"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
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
