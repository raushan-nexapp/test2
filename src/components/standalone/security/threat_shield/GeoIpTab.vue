<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ubusCall } from '@/lib/standalone/ubus'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import {
  NeSkeleton,
  NeInlineNotification,
  getAxiosErrorMessage,
  NeTextInput,
  NeEmptyState,
  NeToggle,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell
} from '@nethesis/vue-components'
import { onMounted, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

export type Country = {
  code: string
  name: string
  enabled: boolean
}

const { t } = useI18n()
const uciChangesStore = useUciPendingChangesStore()

const error = ref({
  notificationTitle: '',
  notificationDescription: '',
  notificationDetails: ''
})
const fetchError = ref(false)
const loading = ref(true)
const isTogglingCountry = ref(false)
const countries = ref<Country[]>([])
const filter = ref('')

const filteredCountries = computed(() => {
  if (!filter.value) return countries.value
  const q = filter.value.toLowerCase()
  return countries.value.filter(
    (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
  )
})

const enabledCount = computed(() => {
  return countries.value.filter((c) => c.enabled).length
})

function cleanError() {
  error.value = {
    notificationTitle: '',
    notificationDescription: '',
    notificationDetails: ''
  }
}

async function fetchCountries() {
  cleanError()
  fetchError.value = false

  try {
    loading.value = true
    countries.value = (await ubusCall('ns.threatshield', 'list-countries')).data.data
  } catch (err: any) {
    error.value.notificationTitle = 'Cannot retrieve country list'
    error.value.notificationDescription = t(getAxiosErrorMessage(err))
    error.value.notificationDetails = err.toString()
    fetchError.value = true
  } finally {
    loading.value = false
  }
}

async function toggleCountry(country: Country) {
  cleanError()
  try {
    isTogglingCountry.value = true
    await ubusCall('ns.threatshield', 'edit-countries', {
      country: country.code,
      enabled: country.enabled
    })
    await uciChangesStore.getChanges()
  } catch (err: any) {
    await uciChangesStore.getChanges()
    if (uciChangesStore.numChanges === 0) {
      error.value.notificationTitle = country.enabled
        ? 'Cannot enable country blocking'
        : 'Cannot disable country blocking'
      error.value.notificationDescription = t(getAxiosErrorMessage(err))
      error.value.notificationDetails = err.toString()
      country.enabled = !country.enabled
    }
  } finally {
    isTogglingCountry.value = false
  }
}

onMounted(() => {
  fetchCountries()
})
</script>

<template>
  <NeSkeleton v-if="loading" :lines="8" size="lg" />
  <div v-else class="flex flex-col gap-y-6">
    <NeInlineNotification
      v-if="error.notificationTitle"
      kind="error"
      :title="error.notificationTitle"
      :description="error.notificationDescription"
      class="my-2"
    >
      <template v-if="error.notificationDetails" #details>
        {{ error.notificationDetails }}
      </template>
    </NeInlineNotification>
    <template v-if="!fetchError">
      <p class="max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
        Block or allow traffic from specific countries. When enabled, all inbound and outbound
        connections from selected countries will be blocked by the firewall.
      </p>

      <div v-if="enabledCount > 0" class="text-sm text-gray-600 dark:text-gray-400">
        {{ enabledCount }} {{ enabledCount === 1 ? 'country' : 'countries' }} blocked
      </div>

      <NeTextInput
        v-model="filter"
        class="sm:max-w-sm"
        placeholder="Filter countries..."
        is-search
      />

      <NeTable v-if="filteredCountries.length > 0" cardBreakpoint="md" class="mt-2">
        <NeTableHead>
          <NeTableHeadCell>Country</NeTableHeadCell>
          <NeTableHeadCell>Code</NeTableHeadCell>
          <NeTableHeadCell>Blocked</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="country in filteredCountries" :key="country.code">
            <NeTableCell>{{ country.name }}</NeTableCell>
            <NeTableCell>{{ country.code.toUpperCase() }}</NeTableCell>
            <NeTableCell>
              <NeToggle
                :modelValue="country.enabled"
                :disabled="isTogglingCountry"
                @update:model-value="(val: boolean) => { country.enabled = val; toggleCountry(country) }"
              />
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>

      <NeEmptyState
        v-if="filteredCountries.length === 0"
        title="No countries found"
        :icon="['fas', 'globe']"
      />
    </template>
  </div>
</template>
