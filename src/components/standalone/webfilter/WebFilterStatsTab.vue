<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { NeSkeleton, NeBadge, NeButton, NeCard } from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const notificationsStore = useNotificationsStore()
const loading = ref(true)
const stats = ref<any>({})

const fetchStats = async () => {
  try {
    loading.value = true
    const res = await ubusCall('ns.webfilter', 'get-stats', {})
    stats.value = res.data || {}
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to load stats.', kind: 'error' })
  } finally {
    loading.value = false
  }
}

onMounted(fetchStats)
</script>

<template>
  <div>
    <div class="flex justify-end mb-4">
      <NeButton kind="secondary" :disabled="loading" @click="fetchStats">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'arrows-rotate']" class="h-4 w-4" />
        </template>
        Refresh
      </NeButton>
    </div>

    <NeSkeleton v-if="loading" :lines="4" size="lg" />

    <template v-else>
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">Total Blocked</div>
          <div class="text-2xl font-bold text-red-600">{{ stats.total_blocked || 0 }}</div>
        </NeCard>
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">Total Allowed</div>
          <div class="text-2xl font-bold text-green-600">{{ stats.total_allowed || 0 }}</div>
        </NeCard>
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">Last Hour</div>
          <div class="text-2xl font-bold">{{ stats.last_hour || 0 }}</div>
        </NeCard>
        <NeCard class="p-4">
          <div class="text-sm text-gray-500">Categories</div>
          <div class="text-2xl font-bold">{{ Object.keys(stats.by_category || {}).length }}</div>
        </NeCard>
      </div>

      <div v-if="stats.by_category && Object.keys(stats.by_category).length > 0">
        <h4 class="font-semibold mb-2">Blocks by Category</h4>
        <div class="flex flex-wrap gap-2">
          <NeBadge v-for="(count, cat) in stats.by_category" :key="String(cat)"
            :text="`${cat}: ${count}`" kind="error" />
        </div>
      </div>
    </template>
  </div>
</template>
