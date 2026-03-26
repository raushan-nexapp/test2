<script setup lang="ts">
import { ref } from 'vue'
import { NeModal } from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'

const props = defineProps<{
  visible: boolean
  item: any
}>()

const emit = defineEmits(['close', 'deleted'])
const notificationsStore = useNotificationsStore()
const isDeleting = ref(false)

const performDelete = async () => {
  if (!props.item) return
  isDeleting.value = true
  try {
    const res = await ubusCall('ns.secpolicy', 'delete-policy', { id: props.item.id })
    if (res.data?.error) {
      notificationsStore.createNotification({
        title: 'Error',
        description: res.data.message || res.data.error,
        kind: 'error'
      })
    } else {
      notificationsStore.createNotification({
        title: 'Success',
        description: `Policy "${props.item.name || props.item.id}" deleted.`,
        kind: 'success'
      })
      emit('deleted')
      emit('close')
    }
  } catch (err: any) {
    notificationsStore.createNotification({
      title: 'Error',
      description: err?.message || 'Failed to delete policy.',
      kind: 'error'
    })
  } finally {
    isDeleting.value = false
  }
}
</script>

<template>
  <NeModal
    :visible="visible"
    kind="warning"
    title="Delete Policy"
    primaryLabel="Delete"
    :primaryButtonDisabled="isDeleting"
    :primaryButtonLoading="isDeleting"
    @primaryClick="performDelete"
    closeAriaLabel="Close"
    @close="$emit('close')"
  >
    Are you sure you want to delete policy
    <strong>{{ item?.name || item?.id }}</strong>?
    This action cannot be undone.
  </NeModal>
</template>
