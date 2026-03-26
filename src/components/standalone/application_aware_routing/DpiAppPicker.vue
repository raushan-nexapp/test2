<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

  DPI Application Picker — searchable combobox that queries getDpiApps()
  from the ns-bonding composable with debounced input.
-->

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { NeCombobox } from '@nethesis/vue-components'
import { useI18n } from 'vue-i18n'
import { useNsBonding } from '@/composables/useNsBonding'
import { useDebounceFn } from '@vueuse/core'

const { t } = useI18n()
const { getDpiApps } = useNsBonding()

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: 'DPI Application' }
})

const emit = defineEmits(['update:modelValue'])

const searchQuery = ref('')
const loading = ref(false)
const options = ref<{ label: string; id: string }[]>([])

// If a value is already set (edit mode), seed the options with it
if (props.modelValue) {
  options.value = [{ label: props.modelValue, id: props.modelValue }]
}

// Pre-load popular apps on mount so users see options immediately
onMounted(async () => {
  try {
    loading.value = true
    const res = await getDpiApps('')
    const data = res?.result ?? []
    if (Array.isArray(data) && data.length > 0) {
      options.value = data.map((app: any) => ({
        label: app.tag,
        id: app.tag
      }))
      // If current value is set but not in results, prepend it
      if (props.modelValue && !options.value.some((o) => o.id === props.modelValue)) {
        options.value.unshift({ label: props.modelValue, id: props.modelValue })
      }
    }
  } catch {
    // Silently fail — user can still type to search
  } finally {
    loading.value = false
  }
})

// Debounced search — waits 500ms after user stops typing
const debouncedSearch = useDebounceFn(async (query: string) => {
  if (!query || query.length < 1) {
    // Keep current selection in options if it exists
    if (props.modelValue) {
      options.value = [{ label: props.modelValue, id: props.modelValue }]
    } else {
      options.value = []
    }
    loading.value = false
    return
  }

  loading.value = true

  try {
    const res = await getDpiApps(query)

    if (res?.error) {
      // Keep existing options on error, don't clear
      if (props.modelValue && !options.value.some((o) => o.id === props.modelValue)) {
        options.value = [{ label: props.modelValue, id: props.modelValue }]
      }
      loading.value = false
      return
    }

    const data = res?.result ?? []

    if (Array.isArray(data)) {
      options.value = data.map((app: any) => ({
        label: app.tag,
        id: app.tag
      }))

      // If current value is set but not in results, prepend it
      if (
        props.modelValue &&
        !options.value.some((o) => o.id === props.modelValue)
      ) {
        options.value.unshift({ label: props.modelValue, id: props.modelValue })
      }
    }
  } catch {
    // On error, keep existing options
    if (props.modelValue) {
      options.value = [{ label: props.modelValue, id: props.modelValue }]
    }
  } finally {
    loading.value = false
  }
}, 500)

// Watch for external modelValue changes (e.g. form reset or edit populate)
watch(
  () => props.modelValue,
  (newVal) => {
    if (newVal && !options.value.some((o) => o.id === newVal)) {
      options.value = [{ label: newVal, id: newVal }, ...options.value]
    }
  }
)

function onUpdateModelValue(value: string) {
  emit('update:modelValue', value)
}

function onUpdateQuery(query: string) {
  searchQuery.value = query
  debouncedSearch(query)
}
</script>

<template>
  <NeCombobox
    :modelValue="modelValue"
    :options="options"
    :label="label"
    :loading="loading"
    :noResultsLabel="t('ne_combobox.no_results')"
    :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
    :noOptionsLabel="searchQuery ? t('ne_combobox.no_results') : 'Loading DPI apps...'"
    :selected-label="t('ne_combobox.selected')"
    :user-input-label="t('ne_combobox.user_input_label')"
    :optionalLabel="t('common.optional')"
    optional
    @update:modelValue="onUpdateModelValue"
    @update:query="onUpdateQuery"
  />
</template>
