<script setup lang="ts">
import {
    NeSideDrawer,
    NeButton,
    NeTextInput,
    NeToggle,
    NeCombobox
} from '@nethesis/vue-components'
import { ref, watch } from 'vue'
import { useNotificationsStore } from '../../../stores/notifications'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'
const { t } = useI18n()

const notificationsStore = useNotificationsStore()

const props = defineProps({
    isShown: { type: Boolean, default: false }
})

const emit = defineEmits(['close', 'save', 'tunnel-added'])

const saving = ref(false)
const service = ref(true)
const name = ref('')
const listName = ref('trusted_domains')
const domain = ref('')

const errorBag = ref<{ [key: string]: string }>({})

// Reset form when drawer opens
watch(() => props.isShown, (val) => {
  if (val) {
    service.value = true
    name.value = ''
    listName.value = 'trusted_domains'
    domain.value = ''
    errorBag.value = {}
  }
})

const validate = () => {
    errorBag.value = {}
    if (!name.value.trim()) {
        errorBag.value.name = 'Rule name is required.'
    }
    if (!domain.value.trim()) {
        errorBag.value.domain = 'Domain is required.'
    }
    return Object.keys(errorBag.value).length === 0
}

const saveRule = async () => {
    if (!validate()) return
    saving.value = true
    try {
        const payload = {
            service: service.value ? 'enable' : 'disable',
            rule_name: name.value,
            listname: listName.value,
            domain: domain.value
        }

        const res = await ubusCall('ns.antispam', 'add-domain', payload)
        if (res.data?.message === 'success') {
            notificationsStore.createNotification({
                title: 'Success',
                description: 'Domain rule added successfully.',
                kind: 'success'
            })
            name.value = ''
            domain.value = ''
            emit('tunnel-added')
            emit('close')
        } else if (res.data?.error) {
            notificationsStore.createNotification({
                title: 'Error',
                description: res.data.message || res.data.error,
                kind: 'error'
            })
        }
    } catch (err: any) {
        notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to save rule.', kind: 'error' })
    } finally {
        saving.value = false
    }
}

const closeDrawer = () => {
    emit('close')
}
</script>

<template>
    <NeSideDrawer :isShown="isShown" title="Add Domain Rule" closeAriaLabel="Close" @close="closeDrawer">
        <form @submit.prevent="saveRule">
            <div class="space-y-6">
                <NeToggle v-model="service" :label="service ? 'Enable' : 'Disable'" :topLabel="'Service'" />

                <template v-if="service">
                    <NeTextInput v-model.trim="name" :label="t('Rule Name')" :placeholder="t('Enter Name')"
                        :invalidMessage="errorBag.name" />

                    <div>
                        <NeCombobox v-model="listName" :options="[
                            { label: 'Trusted domains', id: 'trusted_domains' },
                            { label: 'Blocked domains', id: 'blocked_domains' },
                        ]" :label="t('List Name')" class="grow" :noResultsLabel="t('ne_combobox.no_results')"
                            :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                            :noOptionsLabel="t('ne_combobox.no_options_label')"
                            :selected-label="t('ne_combobox.selected')"
                            :user-input-label="t('ne_combobox.user_input_label')"
                            :optionalLabel="t('common.optional')" />
                    </div>

                    <NeTextInput v-model.trim="domain" :label="t('Domain')" :placeholder="t('example.com')"
                        :invalidMessage="errorBag.domain" />
                </template>
            </div>

            <div class="flex justify-end mt-6">
                <NeButton kind="tertiary" @click.prevent="closeDrawer" class="mr-3">
                    Cancel
                </NeButton>
                <NeButton :disabled="saving" :loading="saving" kind="primary"
                    size="lg" @click.prevent="saveRule()">
                    <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" class="mr-2" />
                    {{ t('Add Rule') }}
                </NeButton>
            </div>
        </form>
    </NeSideDrawer>
</template>
