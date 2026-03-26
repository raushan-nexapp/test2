<!-- Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved. -->

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { NeModal } from '@nethesis/vue-components'

interface Props {
  showForceSyncModal: boolean
  showStopModal: boolean
  showResetModal: boolean
  loading: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'close-force-sync': []
  'close-stop': []
  'close-reset': []
  'confirm-force-sync': []
  'confirm-stop': []
  'confirm-reset': []
}>()

const { t } = useI18n()
</script>

<template>
  <!-- Force Sync Modal -->
  <NeModal
    :visible="props.showForceSyncModal"
    title="Force synchronization"
    primary-label="Force sync"
    :cancel-label="t('common.cancel')"
    primary-button-kind="primary"
    :primary-button-disabled="props.loading"
    :primary-button-loading="props.loading"
    :close-aria-label="t('common.close')"
    @close="emit('close-force-sync')"
    @primary-click="emit('confirm-force-sync')"
  >
    <p>
      This will force a full synchronization of the configuration to the secondary node.
    </p>
  </NeModal>

  <!-- Stop HA Service Modal -->
  <NeModal
    :visible="props.showStopModal"
    title="Stop HA service"
    kind="warning"
    primary-label="Stop service"
    :cancel-label="t('common.cancel')"
    primary-button-kind="danger"
    :primary-button-disabled="props.loading"
    :primary-button-loading="props.loading"
    :close-aria-label="t('common.close')"
    @close="emit('close-stop')"
    @primary-click="emit('confirm-stop')"
  >
    <p>
      Are you sure you want to stop the high availability service? This will disable failover
      protection.
    </p>
  </NeModal>

  <!-- Reset Configuration Modal -->
  <NeModal
    :visible="props.showResetModal"
    title="Reset configuration"
    kind="warning"
    primary-label="Reset configuration"
    :cancel-label="t('common.cancel')"
    primary-button-kind="danger"
    :primary-button-disabled="props.loading"
    :primary-button-loading="props.loading"
    :close-aria-label="t('common.close')"
    @close="emit('close-reset')"
    @primary-click="emit('confirm-reset')"
  >
    <p>
      This will completely reset the high availability configuration on both nodes. All HA settings
      will be lost.
    </p>
  </NeModal>
</template>
