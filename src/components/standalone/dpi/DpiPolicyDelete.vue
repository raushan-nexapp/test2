<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeModal, NeInlineNotification } from '@nethesis/vue-components'

interface Rule {
    rule_name: string
}

interface Props {
    visible: boolean
    selectedRule?: Rule
    itemToDelete?: Rule
    isDeleting?: boolean
}

const props = defineProps<Props>()

const emit = defineEmits(['close', 'confirmDelete'])

const { t } = useI18n()

const error = ref({
    notificationTitle: '',
    notificationDescription: '',
    notificationDetails: ''
})

watch(
    () => props.visible,
    () => {
        if (props.visible) {
            error.value.notificationTitle = ''
            error.value.notificationDescription = ''
            error.value.notificationDetails = ''
        }
    }
)

async function deleteRule() {
    try {
        emit('confirmDelete')
        emit('close')
    } catch (err: any) {
        error.value.notificationTitle = t('error.cannot_delete_rule')
        error.value.notificationDescription = err?.message || ''
        error.value.notificationDetails = err?.toString?.() || ''
    }
}
</script>

<template>
    <NeModal :visible="visible" title="Delete Rule" kind="warning" :primary-label="t('Delete')"
        :cancel-label="t('common.cancel')" primary-button-kind="danger" :primary-button-disabled="props.isDeleting"
        :primary-button-loading="props.isDeleting" :close-aria-label="t('common.close')" @close="emit('close')"
        @primary-click="deleteRule">
        <div class="p-4">
            <p>
                Are you sure you want to delete rule
                <b>{{ selectedRule?.rule_name || itemToDelete?.rule_name }}</b>?
            </p>
        </div>

        <NeInlineNotification v-if="error.notificationTitle" kind="error" :title="error.notificationTitle"
            :description="error.notificationDescription" class="mt-4">
            <template v-if="error.notificationDetails" #details>
                {{ error.notificationDetails }}
            </template>
        </NeInlineNotification>
    </NeModal>
</template>
