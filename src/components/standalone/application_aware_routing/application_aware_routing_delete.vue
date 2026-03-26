<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { NeInlineNotification, NeModal } from '@nethesis/vue-components'
import { ref, toRefs } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationsStore } from '@/stores/notifications'
import { useNsBonding } from '@/composables/useNsBonding'
import { Success, Delete } from '@/lib/tost'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { deleteSteeringPolicy } = useNsBonding()

const props = defineProps<{
  visible: boolean
  itemToDelete: string | null
}>()

const emit = defineEmits(['close', 'policy-deleted'])

const { visible, itemToDelete } = toRefs(props)

const error = ref({
  notificationDescription: '',
  notificationDetails: ''
})
const isDeleting = ref(false)

async function deletePolicy() {
  if (!itemToDelete.value) return

  isDeleting.value = true
  error.value = { notificationDescription: '', notificationDetails: '' }

  try {
    const res = await deleteSteeringPolicy(itemToDelete.value)

    if (res?.error) {
      const errMsg =
        typeof res.error === 'string'
          ? res.error
          : (res.error as any)?.message
            ? (res.error as any).message
            : 'Failed to delete steering policy.'

      error.value = {
        notificationDescription: errMsg,
        notificationDetails:
          (res.error as any)?.references?.join(', ') || ''
      }
      return
    }

    notificationsStore.createNotification({
      title: Success,
      description: Delete,
      kind: 'success'
    })

    close()
    emit('policy-deleted')
  } catch (err: any) {
    error.value = {
      notificationDescription: err?.message || 'Failed to delete steering policy.',
      notificationDetails: ''
    }
  } finally {
    isDeleting.value = false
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
  <NeModal
    :visible="visible"
    kind="warning"
    title="Delete Steering Policy"
    :primaryLabel="t('common.delete')"
    :primaryButtonDisabled="isDeleting"
    :primaryButtonLoading="isDeleting"
    :close-aria-label="t('common.close')"
    @primaryClick="deletePolicy()"
    @close="close()"
  >
    Are you sure you want to delete the steering policy
    <strong v-if="itemToDelete">"{{ itemToDelete }}"</strong>?
    This action cannot be undone.

    <NeInlineNotification
      v-if="error.notificationDescription"
      kind="error"
      title="Error"
      :description="error.notificationDescription"
      class="my-2"
    >
      <template v-if="error.notificationDetails">
        {{ error.notificationDetails }}
      </template>
    </NeInlineNotification>
  </NeModal>
</template>
