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
}>()

const emit = defineEmits(['close', 'saved'])

const saving = ref(false)
const name = ref('')
const srcZone = ref('lan')
const dstZone = ref('wan')
const srcIp = ref('')
const dstIp = ref('')
const addressGroup = ref('')
const action = ref('accept')
const profileGroup = ref('')
const log = ref(true)
const enabled = ref(true)
const priority = ref('100')

const zones = ref<any[]>([])
const profileGroups = ref<any[]>([])
const addressGroups = ref<any[]>([])

const fetchOptions = async () => {
  try {
    const fwRes = await ubusCall('ns.secpolicy', 'get-zones', {})
    const fwZones = fwRes.data?.zones || []
    zones.value = [
      { label: 'Any', id: 'any' },
      ...fwZones.map((z: any) => ({ label: z.label || z.name, id: z.name }))
    ]
  } catch {
    zones.value = [
      { label: 'Any', id: 'any' },
      { label: 'LAN', id: 'lan' },
      { label: 'WAN', id: 'wan' },
      { label: 'Guest', id: 'guest' },
    ]
  }
  try {
    const pgRes = await ubusCall('ns.secprofile', 'list-profiles', {})
    const groups = pgRes.data?.groups || []
    profileGroups.value = [
      { label: 'None', id: '' },
      ...groups.map((g: any) => ({ label: g.name || g.id, id: g.id }))
    ]
  } catch {
    profileGroups.value = [{ label: 'None', id: '' }]
  }
  // #41: Fetch address groups
  try {
    const agRes = await ubusCall('ns.secpolicy', 'list-address-groups', {})
    const grps = agRes.data?.groups || []
    addressGroups.value = [
      { label: 'None', id: '' },
      ...grps.map((g: any) => ({ label: `${g.name} (${g.members?.length || 0} members)`, id: g.id }))
    ]
  } catch {
    addressGroups.value = [{ label: 'None', id: '' }]
  }
}

watch(() => props.isShown, (val) => {
  if (val) {
    fetchOptions()
    if (props.editing) {
      name.value = props.editing.name || ''
      srcZone.value = props.editing.src_zone || 'lan'
      dstZone.value = props.editing.dst_zone || 'wan'
      srcIp.value = props.editing.src_ip || ''
      dstIp.value = props.editing.dst_ip || ''
      addressGroup.value = props.editing.address_group || ''
      action.value = props.editing.action || 'accept'
      profileGroup.value = props.editing.profile_group || ''
      log.value = props.editing.log === '1'
      enabled.value = props.editing.enabled === '1'
      priority.value = props.editing.priority || '100'
    } else {
      name.value = ''
      srcZone.value = 'lan'
      dstZone.value = 'wan'
      srcIp.value = ''
      dstIp.value = ''
      addressGroup.value = ''
      action.value = 'accept'
      profileGroup.value = ''
      log.value = true
      enabled.value = true
      priority.value = '100'
    }
  }
})

const save = async () => {
  if (!name.value.trim()) {
    notificationsStore.createNotification({ title: 'Validation', description: 'Policy name is required.', kind: 'error' })
    return
  }
  saving.value = true
  try {
    const method = props.editing ? 'edit-policy' : 'add-policy'
    const autoId = 'pol_' + name.value.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 28)
    const payload: any = {
      id: props.editing ? props.editing.id : autoId,
      data: {
        name: name.value,
        src_zone: srcZone.value,
        dst_zone: dstZone.value,
        src_ip: srcIp.value,
        dst_ip: dstIp.value,
        address_group: addressGroup.value,
        action: action.value,
        profile_group: profileGroup.value,
        log: log.value ? '1' : '0',
        enabled: enabled.value ? '1' : '0',
        priority: priority.value,
      }
    }
    const res = await ubusCall('ns.secpolicy', method, payload)
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
    } else {
      notificationsStore.createNotification({ title: 'Success', description: 'Policy saved.', kind: 'success' })
      emit('saved')
      emit('close')
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to save policy.', kind: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <NeSideDrawer :isShown="isShown" :title="editing ? 'Edit Security Policy' : 'Add Security Policy'" closeAriaLabel="Close" @close="$emit('close')">
    <div class="space-y-4">
      <NeTextInput v-model="name" label="Policy Name" placeholder="e.g. LAN to WAN" />

      <NeCombobox v-model="srcZone" :options="zones" label="Source Zone"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="dstZone" :options="zones" label="Destination Zone"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <!-- #40: Source/Destination IP filtering -->
      <NeTextInput v-model="srcIp" label="Source IP/CIDR" placeholder="e.g. 192.168.1.0/24 (optional)" />
      <NeTextInput v-model="dstIp" label="Destination IP/CIDR" placeholder="e.g. 10.0.0.0/8 (optional)" />

      <!-- #41: Address group -->
      <NeCombobox v-model="addressGroup" :options="addressGroups" label="Address Group"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="action" :options="[
        { label: 'Accept', id: 'accept' },
        { label: 'Deny', id: 'deny' },
        { label: 'Monitor', id: 'monitor' },
      ]" label="Action"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeCombobox v-model="profileGroup" :options="profileGroups" label="Profile Group"
        :noResultsLabel="t('ne_combobox.no_results')"
        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
        :noOptionsLabel="t('ne_combobox.no_options_label')"
        :selected-label="t('ne_combobox.selected')"
        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />

      <NeTextInput v-model="priority" label="Priority" placeholder="100" />

      <NeToggle v-model="log" :label="log ? 'Enabled' : 'Disabled'" topLabel="Logging" />
      <NeToggle v-model="enabled" :label="enabled ? 'Enabled' : 'Disabled'" topLabel="Status" />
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
