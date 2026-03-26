<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { NeInlineNotification } from '@nethesis/vue-components'
import { NeModal } from '@nethesis/vue-components'
import { ref, toRefs } from 'vue'
import { useI18n } from 'vue-i18n'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '../../../stores/notifications'

const notificationsStore = useNotificationsStore()
const { t } = useI18n()

const props = defineProps<{
    visible: boolean;
    itemToDelete: any;
}>()

const emit = defineEmits(['close', 'tunnel-deleted'])

const { visible, itemToDelete } = toRefs(props)

const error = ref({
    notificationDescription: '',
    notificationDetails: ''
})
const isDeleting = ref(false)

async function deleteTunnel() {
    if (itemToDelete.value) {
        try {
            isDeleting.value = true
            const res = await ubusCall('ns.antispam', 'delete-keyword', {
                rule_name: itemToDelete.value.rule_name,
            })
            if (res.data?.message === 'success') {
                notificationsStore.createNotification({
                    title: 'Success',
                    description: 'Keyword rule deleted successfully.',
                    kind: 'success'
                })
                close()
                emit('tunnel-deleted')
            } else {
                error.value.notificationDescription = res.data?.message || 'Failed to delete keyword rule.'
            }
        } catch (err: any) {
            error.value.notificationDescription = err?.message || 'Failed to delete keyword rule.'
        } finally {
            isDeleting.value = false
        }
    }
}

function close() {
    error.value = {
        notificationDescription: '',
        notificationDetails: ''
    }
    emit('close')
}
</script>

<template>
    <NeModal :visible="visible" kind="warning" title="Delete Keyword Rule"
        :primaryLabel="t('common.delete')" :primaryButtonDisabled="isDeleting" :primaryButtonLoading="isDeleting"
        :close-aria-label="t('common.close')" @primaryClick="deleteTunnel()" @close="close()">
        Are you sure you want to delete this keyword rule?
        <NeInlineNotification v-if="error.notificationDescription" kind="error" title="Delete Failed"
            :description="error.notificationDescription" class="my-2"><template v-if="error.notificationDetails">
                {{ error.notificationDetails }}
            </template></NeInlineNotification>
    </NeModal>
</template>
