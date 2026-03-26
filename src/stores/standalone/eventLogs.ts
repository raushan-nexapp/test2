//  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'
import type { EventFilters } from '@/composables/useEventLogs'

function getDefaultFilters(): EventFilters {
  return {
    category: '',
    severity: '',
    action: '',
    search: '',
    source_ip: '',
    destination_ip: '',
    protocol: '',
    username: '',
    interface: '',
    time_from: null,
    time_to: null
  }
}

export const useEventLogsStore = defineStore('eventLogs', () => {
  // State
  const activeServices = ref<string[]>([])
  const activeCategories = ref<string[]>([])
  const selectedCategory = ref<string>('all')
  const filters = ref<EventFilters>(getDefaultFilters())
  const currentPage = ref<number>(1)
  const pageSize = ref<number>(50)
  const isLoaded = ref<boolean>(false)

  // Actions

  /**
   * Fetch active services and categories from ns.events get-active-services API.
   */
  async function fetchActiveServices() {
    try {
      const result = await ubusCall('ns.events', 'get-active-services', {})
      const data = result.data as { services: string[]; categories: string[] }
      activeServices.value = data.services
      activeCategories.value = data.categories
    } catch (err: any) {
      console.error('eventLogs store: failed to fetch active services', err)
    }
  }

  /**
   * Set the selected category tab, sync filter, and reset pagination.
   */
  function setCategory(category: string) {
    selectedCategory.value = category
    const filterCat = category === 'all' ? '' : category
    filters.value = { ...filters.value, category: filterCat }
    currentPage.value = 1
  }

  /**
   * Merge partial filter values and reset pagination.
   */
  function setFilters(partialFilters: Partial<EventFilters>) {
    filters.value = { ...filters.value, ...partialFilters }
    currentPage.value = 1
  }

  /**
   * Reset all filters to defaults, keeping selectedCategory unchanged.
   */
  function resetFilters() {
    filters.value = getDefaultFilters()
    currentPage.value = 1
  }

  /**
   * Set the current page number.
   */
  function setPage(page: number) {
    currentPage.value = page
  }

  /**
   * Set the page size and reset to first page.
   */
  function setPageSize(size: number) {
    pageSize.value = size
    currentPage.value = 1
  }

  /**
   * Set the loaded flag via action (avoid direct mutation from outside).
   */
  function setLoaded(val: boolean) {
    isLoaded.value = val
  }

  return {
    // State
    activeServices,
    activeCategories,
    selectedCategory,
    filters,
    currentPage,
    pageSize,
    isLoaded,
    // Actions
    fetchActiveServices,
    setCategory,
    setFilters,
    resetFilters,
    setPage,
    setPageSize,
    setLoaded
  }
})
