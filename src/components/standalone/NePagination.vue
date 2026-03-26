<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<template>
  <div class="pagination-controls">
    <div class="pagination-info">
      <span v-if="totalItems > 0">
        {{ t('Showing') }} {{ startItem }} - {{ endItem }} {{ t('of') }} {{ totalItems }}
      </span>
      <span v-else>
        {{ emptyMessage }}
      </span>
    </div>

    <div v-if="totalPages > 1" class="pagination-buttons">
      <!-- First / Previous -->
      <NeButton
        kind="tertiary"
        size="sm"
        :disabled="currentPage === 1"
        @click="goToPage(1)"
        :title="t('First page')"
      >
        <FontAwesomeIcon :icon="faAngleDoubleLeft" />
      </NeButton>

      <NeButton
        kind="tertiary"
        size="sm"
        :disabled="currentPage === 1"
        @click="goToPage(currentPage - 1)"
        :title="t('Previous page')"
      >
        <FontAwesomeIcon :icon="faChevronLeft" />
      </NeButton>

      <!-- Page numbers -->
      <template v-for="page in visiblePages" :key="page">
        <NeButton
          v-if="page !== '...'"
          :kind="page === currentPage ? 'primary' : 'tertiary'"
          size="sm"
          @click="goToPage(Number(page))"
        >
          {{ page }}
        </NeButton>
        <span v-else class="ellipsis">...</span>
      </template>

      <!-- Next / Last -->
      <NeButton
        kind="tertiary"
        size="sm"
        :disabled="currentPage === totalPages"
        @click="goToPage(currentPage + 1)"
        :title="t('Next page')"
      >
        <FontAwesomeIcon :icon="faChevronRight" />
      </NeButton>

      <NeButton
        kind="tertiary"
        size="sm"
        :disabled="currentPage === totalPages"
        @click="goToPage(totalPages)"
        :title="t('Last page')"
      >
        <FontAwesomeIcon :icon="faAngleDoubleRight" />
      </NeButton>
    </div>

    <!-- Items per page selector -->
    <div v-if="showPageSize" class="page-size-selector">
      <label>{{ t('Per page') }}:</label>
      <select
        v-model="pageSizeModel"
        class="appearance-none rounded-md border border-gray-300 bg-white bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2020%2020%22%20fill%3D%22%236b7280%22%3E%3Cpath%20fill-rule%3D%22evenodd%22%20d%3D%22M5.23%207.21a.75.75%200%20011.06.02L10%2011.168l3.71-3.938a.75.75%200%20111.08%201.04l-4.25%204.5a.75.75%200%2001-1.08%200l-4.25-4.5a.75.75%200%2001.02-1.06z%22%20clip-rule%3D%22evenodd%22%2F%3E%3C%2Fsvg%3E')] bg-[length:1.25rem_1.25rem] bg-[right_0.25rem_center] bg-no-repeat py-1 pl-2.5 pr-7 text-sm text-gray-700 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300"
        @change="handlePageSizeChange"
      >
        <option v-for="opt in pageSizeOptions" :key="opt.id" :value="String(opt.value)">
          {{ opt.label }}
        </option>
      </select>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NeButton } from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import {
  faAngleDoubleLeft,
  faAngleDoubleRight,
  faChevronLeft,
  faChevronRight
} from '@fortawesome/free-solid-svg-icons'

const props = withDefaults(defineProps<{
  currentPage?: number
  pageSize?: number
  totalItems?: number
  maxVisiblePages?: number
  showPageSize?: boolean
  pageSizeOptions?: { id: string; label: string; value: number }[]
  emptyMessage?: string
}>(), {
  currentPage: 1,
  pageSize: 10,
  totalItems: 0,
  maxVisiblePages: 5,
  showPageSize: true,
  pageSizeOptions: () => [
    { id: '10', label: '10', value: 10 },
    { id: '25', label: '25', value: 25 },
    { id: '50', label: '50', value: 50 },
    { id: '100', label: '100', value: 100 }
  ],
  emptyMessage: 'No items'
})

const emit = defineEmits<{
  (e: 'update:currentPage', page: number): void
  (e: 'update:pageSize', size: number): void
  (e: 'pageChange', page: number): void
}>()

const { t } = useI18n()

const currentPage = ref(props.currentPage)
const pageSizeModel = ref(String(props.pageSize))

const totalPages = computed(() => {
  if (props.totalItems <= 0) return 0
  return Math.ceil(props.totalItems / props.pageSize)
})

const startItem = computed(() => {
  if (props.totalItems === 0) return 0
  return (currentPage.value - 1) * props.pageSize + 1
})

const endItem = computed(() => {
  return Math.min(currentPage.value * props.pageSize, props.totalItems)
})

const visiblePages = computed(() => {
  const pages: (number | string)[] = []
  const total = totalPages.value
  const current = currentPage.value
  const maxVisible = props.maxVisiblePages

  if (total <= maxVisible + 2) {
    // Show all pages
    for (let i = 1; i <= total; i++) {
      pages.push(i)
    }
  } else {
    // Always show first page
    pages.push(1)

    if (current > 3) {
      pages.push('...')
    }

    // Show pages around current
    const start = Math.max(2, current - 1)
    const end = Math.min(total - 1, current + 1)

    for (let i = start; i <= end; i++) {
      pages.push(i)
    }

    if (current < total - 2) {
      pages.push('...')
    }

    // Always show last page
    pages.push(total)
  }

  return pages
})

function goToPage(page: number) {
  if (page < 1 || page > totalPages.value || page === currentPage.value) {
    return
  }
  currentPage.value = page
  emit('update:currentPage', page)
  emit('pageChange', page)
}

function handlePageSizeChange() {
  const newSize = parseInt(pageSizeModel.value, 10) || 10
  emit('update:pageSize', newSize)
  emit('pageChange', 1)
  currentPage.value = 1
}

watch(() => props.currentPage, (newVal) => {
  currentPage.value = newVal
})

watch(() => props.pageSize, (newVal) => {
  pageSizeModel.value = String(newVal)
})
</script>

<style scoped>
@reference "@/assets/main.css";

.pagination-controls {
  @apply flex flex-wrap items-center justify-between gap-4 py-4;
}

.pagination-info {
  @apply text-sm text-gray-600 dark:text-gray-400;
}

.pagination-buttons {
  @apply flex items-center gap-1;
}

.ellipsis {
  @apply px-2 text-gray-500;
}

.page-size-selector {
  @apply flex items-center gap-2 text-sm;
}

.page-size-selector label {
  @apply text-gray-600 dark:text-gray-400;
}
</style>
