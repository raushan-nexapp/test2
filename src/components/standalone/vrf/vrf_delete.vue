<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  VRF delete modal — kept for backward compatibility but VRFView.vue
  now uses the shared DeleteModal component directly.
-->

<script setup lang="ts">
import { ref, toRefs } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useNotificationsStore } from '@/stores/notifications'
import { NeModal, NeInlineNotification } from '@nethesis/vue-components'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const { deleteVrf } = useNsBonding()

const props = defineProps<{
  visible: boolean
  itemToDelete: string | null
}>()

const emit = defineEmits(['close', 'vrf-deleted'])
const { visible, itemToDelete } = toRefs(props)

const isDeleting = ref(false)
const errorMsg = ref('')

async function confirmDelete() {
  if (!itemToDelete.value) return

  isDeleting.value = true
  errorMsg.value = ''
  try {
    await deleteVrf(itemToDelete.value)
    notificationsStore.createNotification({
      title: t('common.success'),
      description: 'VRF deleted successfully.',
      kind: 'success'
    })
    emit('close')
    emit('vrf-deleted')
  } catch {
    errorMsg.value = 'Failed to delete VRF.'
  } finally {
    isDeleting.value = false
  }
}

function close() {
  errorMsg.value = ''
  emit('close')
}
</script>

<template>
  <NeModal
    :visible="visible"
    kind="warning"
    title="Delete VRF"
    :primaryLabel="t('common.delete')"
    :primaryButtonDisabled="isDeleting"
    :primaryButtonLoading="isDeleting"
    :close-aria-label="t('common.close')"
    @primaryClick="confirmDelete"
    @close="close"
  >
    Are you sure you want to delete VRF "{{ itemToDelete }}"?
    This will remove the VRF device and associated BGP configuration.

    <NeInlineNotification
      v-if="errorMsg"
      kind="error"
      title="Error"
      :description="errorMsg"
      class="my-2"
    />
  </NeModal>
</template>
