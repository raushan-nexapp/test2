<!--
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { MessageBag } from '@/lib/validation'
import {
  NeInlineNotification,
  NeSideDrawer,
  NeButton,
  NeCombobox,
  NeTextInput,
  type NeComboboxOption,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { ValidationError } from '@/lib/standalone/ubus'
import { useQosify } from '@/composables/useQosify'
import { useNsBonding } from '@/composables/useNsBonding'
import type { QosifyRuleType } from '@/types/qosify'

const props = defineProps<{ isShown: boolean }>()
const { t } = useI18n()
const { addRule } = useQosify()
const { listDiscoveredApps } = useNsBonding()
const emit = defineEmits(['close', 'saved'])

const isSaving = ref(false)
const error = ref({ title: '', description: '', details: '' })
const validationErrorBag = ref(new MessageBag())

const ruleType = ref<QosifyRuleType>('app')
const match = ref('')
const appMatch = ref('')
const dscp = ref('voice')

// DPI app list for Application type
const dpiApps = ref<NeComboboxOption[]>([])
const loadingApps = ref(false)

const typeOptions: NeComboboxOption[] = [
  { id: 'app', label: 'Application', description: 'Match by DPI-classified application (e.g., Zoom, Netflix)' },
  { id: 'dns', label: 'DNS Pattern', description: 'Match by domain name (e.g., *.zoom.us)' },
  { id: 'tcp_port', label: 'TCP Port', description: 'Match by TCP port number' },
  { id: 'udp_port', label: 'UDP Port', description: 'Match by UDP port number' },
  { id: 'ipv4', label: 'IPv4 Address', description: 'Match by IPv4 address or CIDR' },
  { id: 'ipv6', label: 'IPv6 Address', description: 'Match by IPv6 address or CIDR' }
]

const dscpOptions: NeComboboxOption[] = [
  { id: 'voice', label: 'Voice', description: 'Highest priority — VoIP, gaming, DNS' },
  { id: 'video', label: 'Video', description: 'High priority — streaming, video calls' },
  { id: 'besteffort', label: 'Best Effort', description: 'Default — web browsing, general' },
  { id: 'bulk', label: 'Bulk', description: 'Low priority — backups, updates' }
]

const matchPlaceholder = computed(() => {
  const key = `standalone.qosify.match_placeholder_${ruleType.value}`
  return t(key)
})

function cleanAppName(tag: string): string {
  return tag
    .replace(/^netify\./, '')
    .replace(/[._-]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

async function loadDpiApps() {
  if (dpiApps.value.length > 0) return
  loadingApps.value = true
  try {
    const res = await listDiscoveredApps()
    // API returns {result: {apps: [...]}} — extract the apps array
    const rawResult = (res as any)?.result ?? (res as any)?.data ?? res
    const apps = rawResult?.apps ?? (Array.isArray(rawResult) ? rawResult : [])
    if (Array.isArray(apps)) {
      dpiApps.value = apps.map((a: any) => ({
        id: a.app_tag || a.name || a.id || '',
        label: cleanAppName(a.app_tag || a.name || a.id || ''),
        description: a.category || ''
      })).filter((o: NeComboboxOption) => o.id)
    }
  } catch {
    // DPI apps not available — combobox will be empty
  } finally {
    loadingApps.value = false
  }
}

function resetForm() {
  ruleType.value = 'app'
  match.value = ''
  appMatch.value = ''
  dscp.value = 'voice'
  validationErrorBag.value.clear()
  error.value = { title: '', description: '', details: '' }
}

function validate(): boolean {
  validationErrorBag.value.clear()
  let valid = true

  if (ruleType.value === 'app') {
    if (!appMatch.value.trim()) {
      validationErrorBag.value.set('match', ['validation.required'])
      valid = false
    }
  } else {
    if (!match.value.trim()) {
      validationErrorBag.value.set('match', ['validation.required'])
      valid = false
    }
  }

  return valid
}

async function save() {
  error.value = { title: '', description: '', details: '' }
  if (!validate()) return

  isSaving.value = true
  try {
    const effectiveMatch = ruleType.value === 'app' ? appMatch.value.trim() : match.value.trim()
    const res = await addRule({
      type: ruleType.value,
      match: effectiveMatch,
      dscp: dscp.value
    })
    const result = (res as any)?.data ?? res
    if (result?.success === false) {
      error.value.title = 'Cannot add classification rule'
      error.value.description = result.message || 'Operation failed'
      return
    }
    emit('saved')
    close()
  } catch (err: any) {
    if (err instanceof ValidationError) {
      validationErrorBag.value = err.errorBag
    } else {
      error.value.title = 'Cannot add classification rule'
      error.value.description = t(getAxiosErrorMessage(err))
      error.value.details = err.toString()
    }
  } finally {
    isSaving.value = false
  }
}

function close() {
  if (!isSaving.value) {
    resetForm()
    emit('close')
  }
}

watch(
  () => props.isShown,
  (shown) => {
    if (shown) {
      resetForm()
      loadDpiApps()
    }
  }
)
</script>

<template>
  <NeSideDrawer
    :is-shown="isShown"
    :close-aria-label="t('common.shell.close_side_drawer')"
    :title="t('standalone.qosify.add_rule')"
    @close="close()"
  >
    <NeInlineNotification
      v-if="error.title"
      :title="error.title"
      :description="error.description"
      class="mb-6"
      kind="error"
    >
      <template v-if="error.details" #details>{{ error.details }}</template>
    </NeInlineNotification>

    <div class="flex flex-col gap-y-6">
      <NeCombobox
        v-model="ruleType"
        :label="t('standalone.qosify.rule_type')"
        :options="typeOptions"
        :no-options-label="t('ne_combobox.no_options_label')"
        :no-results-label="t('ne_combobox.no_results')"
        :selected-label="t('ne_combobox.selected')"
        :limited-options-label="t('ne_combobox.limited_options_label')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optional-label="t('common.optional')"
      />

      <!-- Application type: searchable DPI app combobox -->
      <NeCombobox
        v-if="ruleType === 'app'"
        v-model="appMatch"
        :label="t('standalone.qosify.rule_match')"
        :options="dpiApps"
        :placeholder="'Search applications (e.g., Zoom, Netflix)...'"
        :no-options-label="loadingApps ? 'Loading applications...' : 'No applications found'"
        :no-results-label="'No matching applications'"
        :selected-label="t('ne_combobox.selected')"
        :limited-options-label="t('ne_combobox.limited_options_label')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optional-label="t('common.optional')"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('match'))"
      />

      <!-- Other types: text input -->
      <NeTextInput
        v-else
        v-model="match"
        :label="t('standalone.qosify.rule_match')"
        :placeholder="matchPlaceholder"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('match'))"
      />

      <NeCombobox
        v-model="dscp"
        :label="t('standalone.qosify.rule_dscp')"
        :options="dscpOptions"
        :no-options-label="t('ne_combobox.no_options_label')"
        :no-results-label="t('ne_combobox.no_results')"
        :selected-label="t('ne_combobox.selected')"
        :limited-options-label="t('ne_combobox.limited_options_label')"
        :user-input-label="t('ne_combobox.user_input_label')"
        :optional-label="t('common.optional')"
      />

      <hr />
      <div class="flex justify-end">
        <NeButton kind="tertiary" class="mr-4" @click="close()">{{ t('common.cancel') }}</NeButton>
        <NeButton kind="primary" :disabled="isSaving" :loading="isSaving" @click="save()">
          {{ t('standalone.qosify.add_rule') }}
        </NeButton>
      </div>
    </div>
  </NeSideDrawer>
</template>
