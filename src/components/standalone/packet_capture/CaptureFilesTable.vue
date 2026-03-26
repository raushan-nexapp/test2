<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import NeTable from '@/components/standalone/NeTable.vue'
import {
  NeDropdown,
  NeModal,
  NeBadge,
  NeInlineNotification,
  NeEmptyState
} from '@nethesis/vue-components'
import { downloadFile, deleteFile } from '@/lib/standalone/fileUpload'
import {
  downloadCapture,
  deleteCaptures,
  formatBytes,
  type CaptureFile
} from '@/composables/usePacketCapture'
import { usePacketCaptureStore } from '@/stores/standalone/packetCapture'
import {
  faCircleArrowDown,
  faTrash,
  faTerminal
} from '@fortawesome/free-solid-svg-icons'

const { t } = useI18n()
const store = usePacketCaptureStore()

const isLoading = ref(false)
const downloadError = ref('')
const deleteError = ref('')
const showDeleteModal = ref(false)
const captureToDelete = ref<CaptureFile | null>(null)
const isDeleting = ref(false)
const scpCopiedId = ref('')

const headers = [
  { label: t('standalone.packet_capture.files.capture_id'), key: 'capture_id' },
  { label: t('standalone.packet_capture.files.stage'), key: 'stage' },
  { label: t('standalone.packet_capture.files.interface'), key: 'interface' },
  { label: t('standalone.packet_capture.files.size'), key: 'size_bytes' },
  { label: t('standalone.packet_capture.files.packets'), key: 'packets' },
  { label: t('standalone.packet_capture.files.start_time'), key: 'start_time' },
  { label: t('standalone.packet_capture.files.status'), key: 'status' },
  { label: '', key: 'menu' }
]

onMounted(async () => {
  isLoading.value = true
  await store.fetchCaptureFiles()
  isLoading.value = false
})

type BadgeKind = 'success' | 'info' | 'error' | 'warning' | 'primary' | 'secondary' | 'tertiary' | 'custom'

function getStatusBadgeKind(status: string): BadgeKind {
  switch (status) {
    case 'completed':
      return 'success'
    case 'running':
    case 'starting':
      return 'info'
    case 'failed':
      return 'error'
    default:
      return 'secondary'
  }
}

function formatStage(stage: string): string {
  return stage.charAt(0).toUpperCase() + stage.slice(1)
}

function formatStartTime(timestamp: number | null): string {
  if (!timestamp) return '--'
  return new Date(timestamp * 1000).toLocaleString()
}

function getDropdownItems(capture: CaptureFile) {
  return [
    {
      id: 'download',
      label: t('common.download'),
      icon: faCircleArrowDown,
      action: () => handleDownload(capture),
      disabled: !capture.file_exists || capture.status === 'running'
    },
    {
      id: 'copy-scp',
      label: t('standalone.packet_capture.files.copy_scp'),
      icon: faTerminal,
      action: () => copyScp(capture)
    },
    {
      id: 'delete',
      label: t('common.delete'),
      icon: faTrash,
      danger: true,
      action: () => showDeleteConfirm(capture)
    }
  ]
}

async function handleDownload(capture: CaptureFile) {
  downloadError.value = ''
  try {
    // Step 1: Prepare download symlink on server
    const result = await downloadCapture(capture.capture_id)
    // Step 2: Fetch binary via Go API proxy
    const blob = await downloadFile(result.download_path)
    // Step 3: Trigger browser download
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = result.filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    // Step 4: Clean up server symlink
    await deleteFile(result.download_path)
  } catch (err: any) {
    downloadError.value =
      err?.message || t('standalone.packet_capture.files.download_error')
  }
}

function copyScp(capture: CaptureFile) {
  const hostname = window.location.hostname
  const scpCmd = `scp root@${hostname}:${capture.scp_hint} .`
  navigator.clipboard.writeText(scpCmd)
  scpCopiedId.value = capture.capture_id
  setTimeout(() => {
    scpCopiedId.value = ''
  }, 2000)
}

function showDeleteConfirm(capture: CaptureFile) {
  captureToDelete.value = capture
  showDeleteModal.value = true
}

async function handleDelete() {
  if (!captureToDelete.value) return
  deleteError.value = ''
  isDeleting.value = true
  try {
    await deleteCaptures([captureToDelete.value.capture_id])
    showDeleteModal.value = false
    captureToDelete.value = null
    await store.fetchCaptureFiles()
  } catch (err: any) {
    deleteError.value =
      err?.message || t('standalone.packet_capture.files.delete_error')
  } finally {
    isDeleting.value = false
  }
}
</script>

<template>
  <div>
    <!-- Error notifications -->
    <NeInlineNotification
      v-if="downloadError"
      kind="error"
      :title="t('standalone.packet_capture.files.download_error')"
      :description="downloadError"
      class="mb-4"
      @close="downloadError = ''"
    />
    <NeInlineNotification
      v-if="deleteError && !showDeleteModal"
      kind="error"
      :title="t('standalone.packet_capture.files.delete_error')"
      :description="deleteError"
      class="mb-4"
      @close="deleteError = ''"
    />

    <!-- Storage summary bar -->
    <div
      v-if="store.captureFiles.length > 0"
      class="mb-4 flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400"
    >
      <span class="font-medium">{{ t('standalone.packet_capture.files.total_storage') }}:</span>
      <span>{{ formatBytes(store.totalSizeBytes) }}</span>
      <span class="text-gray-400 dark:text-gray-600">&middot;</span>
      <span>{{ store.fileCount }} {{ t('standalone.packet_capture.files.file_count') }}</span>
    </div>

    <!-- Empty state -->
    <NeEmptyState
      v-if="!store.captureFiles.length && !isLoading"
      :title="t('standalone.packet_capture.files.no_files')"
      :icon="['fas', 'circle-info']"
      class="mt-4"
    />

    <!-- Files table -->
    <NeTable
      v-if="store.captureFiles.length > 0 || isLoading"
      :headers="headers"
      :data="store.captureFiles"
      :loading="isLoading"
    >
      <template #capture_id="{ item }: { item: CaptureFile }">
        <span
          class="font-mono text-sm"
          :title="item.capture_id"
        >
          ...{{ item.capture_id.slice(-6) }}
        </span>
      </template>
      <template #stage="{ item }: { item: CaptureFile }">
        {{ formatStage(item.stage) }}
      </template>
      <template #size_bytes="{ item }: { item: CaptureFile }">
        {{ formatBytes(item.size_bytes) }}
      </template>
      <template #start_time="{ item }: { item: CaptureFile }">
        {{ formatStartTime(item.start_time) }}
      </template>
      <template #status="{ item }: { item: CaptureFile }">
        <NeBadge
          :kind="getStatusBadgeKind(item.status)"
          :text="formatStage(item.status)"
        />
      </template>
      <template #menu="{ item }: { item: CaptureFile }">
        <div class="flex items-center justify-end gap-2">
          <span
            v-if="scpCopiedId === item.capture_id"
            class="text-xs text-green-600 dark:text-green-400"
          >
            {{ t('standalone.packet_capture.files.scp_copied') }}
          </span>
          <NeDropdown :items="getDropdownItems(item)" :align-to-right="true" />
        </div>
      </template>
    </NeTable>

    <!-- Delete confirmation modal -->
    <NeModal
      :visible="showDeleteModal"
      kind="warning"
      :title="t('standalone.packet_capture.files.delete_confirm_title')"
      :primary-label="t('common.delete')"
      primary-button-kind="danger"
      :primary-button-disabled="isDeleting"
      :primary-button-loading="isDeleting"
      :cancel-label="t('common.cancel')"
      :close-aria-label="t('common.close')"
      @close="showDeleteModal = false"
      @primary-click="handleDelete"
    >
      <p>
        {{
          t('standalone.packet_capture.files.delete_confirm_description', {
            id: captureToDelete?.capture_id
          })
        }}
      </p>
      <NeInlineNotification
        v-if="deleteError"
        kind="error"
        :title="t('standalone.packet_capture.files.delete_error')"
        :description="deleteError"
        class="mt-4"
      />
    </NeModal>
  </div>
</template>

<style scoped>
@reference "@/assets/main.css";
</style>
