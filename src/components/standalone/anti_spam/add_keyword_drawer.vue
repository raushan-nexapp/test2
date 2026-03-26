<script setup lang="ts">
import {
    NeSideDrawer,
    NeButton,
    NeTextInput,
    NeToggle,
    NeCombobox,
} from '@nethesis/vue-components'
import { ref, watch } from 'vue'
import { useNotificationsStore } from '../../../stores/notifications'
import { ubusCall } from '@/lib/standalone/ubus'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'
import NeMultiTextInput from '@/components/standalone/NeMultiTextInput.vue'
const { t } = useI18n()

const notificationsStore = useNotificationsStore()

const props = defineProps({
    isShown: { type: Boolean, default: false }
})

const emit = defineEmits(['close', 'save', 'tunnel-added'])

const saving = ref(false)

// Form fields
const service = ref(true)
const name = ref('')
const listName = ref('forbidden')
const score = ref('')
const words = ref<string[]>([''])

// Validation error messages
const errorBag = ref<{ [key: string]: string }>({})

// Reset form when drawer opens
watch(() => props.isShown, (val) => {
  if (val) {
    service.value = true
    name.value = ''
    listName.value = 'forbidden'
    score.value = ''
    words.value = ['']
    errorBag.value = {}
  }
})

const validate = () => {
    errorBag.value = {}
    if (!name.value.trim()) {
        errorBag.value.name = 'Rule name is required.'
    }
    if (!score.value.trim()) {
        errorBag.value.score = 'Score is required.'
    }
    const filteredWords = words.value.filter(w => w.trim())
    if (filteredWords.length === 0) {
        errorBag.value.words = 'At least one keyword is required.'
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
            score: score.value,
            words: words.value.filter(w => w.trim()).map((w: string) => ({ word: w }))
        }

        const res = await ubusCall('ns.antispam', 'add-keyword', payload)
        if (res.data?.message === 'success') {
            notificationsStore.createNotification({
                title: 'Success',
                description: 'Keyword rule added successfully.',
                kind: 'success'
            })
            name.value = ''
            score.value = ''
            words.value = ['']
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
        notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to save keyword rule.', kind: 'error' })
    } finally {
        saving.value = false
    }
}

const closeDrawer = () => {
    emit('close')
}
</script>

<template>
    <NeSideDrawer :isShown="isShown" title="Add Keyword" closeAriaLabel="Close" @close="closeDrawer">
        <form @submit.prevent="saveRule">
            <div class="space-y-6">
                <NeToggle v-model="service" :label="service ? 'Enable' : 'Disable'" :topLabel="'Service'" />

                <template v-if="service">
                    <NeTextInput v-model.trim="name" :label="t('Name')" :placeholder="t('Enter Name')"
                        :invalidMessage="errorBag.name" />

                    <div>
                        <NeCombobox v-model="listName" :options="[
                            { label: 'Forbidden', id: 'forbidden' },
                            { label: 'Suspicious', id: 'suspicious' },
                            { label: 'Sensitive', id: 'sensitive' },
                        ]" :label="t('List Name')" class="grow" :noResultsLabel="t('ne_combobox.no_results')"
                            :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                            :noOptionsLabel="t('ne_combobox.no_options_label')"
                            :selected-label="t('ne_combobox.selected')"
                            :user-input-label="t('ne_combobox.user_input_label')"
                            :optionalLabel="t('common.optional')" />
                    </div>

                    <NeTextInput v-model.trim="score" :label="t('Score')" :placeholder="t('Enter score')"
                        :invalidMessage="errorBag.score" />

                    <div>
                        <NeMultiTextInput v-model="words" :add-item-label="t('Add words')" :title="t('Words')" />
                    </div>
                </template>
            </div>

            <div class="flex justify-end mt-6">
                <NeButton kind="tertiary" @click.prevent="closeDrawer" class="mr-3">
                    Cancel
                </NeButton>
                <NeButton :disabled="saving" :loading="saving" kind="primary"
                    size="lg" @click.prevent="saveRule()">
                    <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" class="mr-2" />
                    {{ t('Add Keyword') }}
                </NeButton>
            </div>
        </form>
    </NeSideDrawer>
</template>
