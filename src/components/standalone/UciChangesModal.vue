<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import { NeInlineNotification, getAxiosErrorMessage } from '@nethesis/vue-components'
import { NeModal } from '@nethesis/vue-components'
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close'])

const { t } = useI18n()
const uciChangesStore = useUciPendingChangesStore()

const loading = ref({
  isApplyingChanges: false,
  isRevertingChanges: false
})

const error = ref({
  notificationTitle: '',
  notificationDescription: ''
})

watch(
  () => props.visible,
  () => {
    if (props.visible) {
      // clear errors
      error.value.notificationTitle = ''
      error.value.notificationDescription = ''
    }
  }
)

function onClose() {
  emit('close')
}

async function applyChanges() {
  loading.value.isApplyingChanges = true

  try {
    await uciChangesStore.commitChanges()
  } catch (err: any) {
    console.error(err)
    error.value.notificationTitle = t('error.cannot_apply_configuration_changes')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
  } finally {
    loading.value.isApplyingChanges = false
    await uciChangesStore.getChanges()
  }
}

async function revertChanges() {
  loading.value.isRevertingChanges = true

  try {
    await uciChangesStore.revertChanges()
  } catch (err: any) {
    console.error(err)
    error.value.notificationTitle = t('error.cannot_revert_configuration_changes')
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
  } finally {
    loading.value.isRevertingChanges = false
    await uciChangesStore.getChanges()
  }
}
</script>

<template>
  <NeModal
    :visible="visible"
    size="lg"
    :title="t('standalone.uci_changes.configuration_changes')"
    :primary-label="t('standalone.uci_changes.apply')"
    :secondary-label="t('standalone.uci_changes.revert')"
    :cancel-label="t('common.close')"
    :primary-button-disabled="loading.isApplyingChanges || loading.isRevertingChanges"
    :primary-button-loading="loading.isApplyingChanges"
    secondary-button-kind="danger"
    :secondary-button-disabled="loading.isApplyingChanges || loading.isRevertingChanges"
    :secondary-button-loading="loading.isRevertingChanges"
    :close-aria-label="t('common.close')"
    @close="onClose"
    @primary-click="applyChanges"
    @secondary-click="revertChanges"
  >
    <div class="space-y-2">
      <p class="text-gray-600 dark:text-gray-300">
        {{ t('standalone.uci_changes.pending_changes_description') }}
      </p>
      <NeInlineNotification
        v-if="error.notificationTitle"
        kind="error"
        :title="error.notificationTitle"
        :description="error.notificationDescription"
      />
    </div>
  </NeModal>
</template>
