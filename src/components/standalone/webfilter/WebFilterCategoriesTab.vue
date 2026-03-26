<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  NeButton, NeToggle, NeSkeleton, NeBadge,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const notificationsStore = useNotificationsStore()
const loading = ref(true)
const updating = ref(false)
const categories = ref<any[]>([])
const updateStatus = ref<any>({})

const fetchData = async () => {
  try {
    loading.value = true
    const [catRes, statusRes] = await Promise.all([
      ubusCall('ns.webfilter', 'list-categories', {}),
      ubusCall('ns.webfilter', 'get-update-status', {}),
    ])
    categories.value = catRes.data?.categories || []
    updateStatus.value = statusRes.data || {}
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to load categories.', kind: 'error' })
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)

const toggleCategory = async (cat: any) => {
  try {
    const res = await ubusCall('ns.webfilter', 'set-category', {
      id: cat.id,
      enabled: cat.enabled !== '1',
    })
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
      return
    }
    await fetchData()
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to toggle category.', kind: 'error' })
  }
}

const updateLists = async () => {
  try {
    updating.value = true
    const res = await ubusCall('ns.webfilter', 'update-lists', {})
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
      return
    }
    notificationsStore.createNotification({ title: 'Info', description: 'Blocklist update started in background. Refresh to check progress.', kind: 'info' })
    await fetchData()
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to update blocklists.', kind: 'error' })
  } finally {
    updating.value = false
  }
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-4">
      <div class="text-sm text-gray-500">
        Total domains: {{ updateStatus.total_domains || 0 }} |
        Last update: {{ updateStatus.last_update && updateStatus.last_update !== '0'
          ? new Date(Number(updateStatus.last_update) * 1000).toLocaleString()
          : 'Never' }}
      </div>
      <NeButton kind="secondary" :loading="updating" @click="updateLists">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'download']" class="h-4 w-4" />
        </template>
        Update Blocklists
      </NeButton>
    </div>

    <NeSkeleton v-if="loading" :lines="6" size="lg" />

    <NeTable v-else cardBreakpoint="md">
      <NeTableHead>
        <NeTableHeadCell>Category</NeTableHeadCell>
        <NeTableHeadCell>Description</NeTableHeadCell>
        <NeTableHeadCell>Domains</NeTableHeadCell>
        <NeTableHeadCell>Status</NeTableHeadCell>
      </NeTableHead>
      <NeTableBody>
        <NeTableRow v-for="cat in categories" :key="cat.id">
          <NeTableCell>{{ cat.name || cat.id }}</NeTableCell>
          <NeTableCell>{{ cat.description || '-' }}</NeTableCell>
          <NeTableCell>
            <NeBadge :text="String(cat.domains_count || 0)" kind="info" />
          </NeTableCell>
          <NeTableCell>
            <NeToggle
              :modelValue="cat.enabled === '1'"
              @update:modelValue="toggleCategory(cat)"
              :label="cat.enabled === '1' ? 'Blocking' : 'Disabled'" />
          </NeTableCell>
        </NeTableRow>
      </NeTableBody>
    </NeTable>
  </div>
</template>
