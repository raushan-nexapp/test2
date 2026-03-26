<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  NeButton, NeSkeleton, NeBadge,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell,
  NeSideDrawer, NeTextInput, NeCombobox, NeModal
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const loading = ref(true)
const rules = ref<any[]>([])

// Drawer state
const showDrawer = ref(false)
const showDeleteModal = ref(false)
const ruleUrl = ref('')
const ruleAction = ref('block')
const ruleDescription = ref('')
const deletingRule = ref<any>(null)

const fetchData = async () => {
  try {
    loading.value = true
    const res = await ubusCall('ns.webfilter', 'list-custom-rules', {})
    rules.value = res.data?.rules || []
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to load rules.', kind: 'error' })
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)

const saveRule = async () => {
  if (!ruleUrl.value.trim()) {
    notificationsStore.createNotification({ title: 'Error', description: 'URL or domain is required.', kind: 'error' })
    return
  }
  try {
    const res = await ubusCall('ns.webfilter', 'add-custom-rule', {
      url: ruleUrl.value,
      action: ruleAction.value,
      description: ruleDescription.value,
    })
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
    } else {
      notificationsStore.createNotification({ title: 'Success', description: 'Rule added.', kind: 'success' })
      showDrawer.value = false
      ruleUrl.value = ''
      ruleDescription.value = ''
      await fetchData()
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to save rule.', kind: 'error' })
  }
}

const deleteRule = async () => {
  if (!deletingRule.value) return
  try {
    const res = await ubusCall('ns.webfilter', 'delete-custom-rule', { id: deletingRule.value.id })
    if (res.data?.error) {
      notificationsStore.createNotification({ title: 'Error', description: res.data.message || res.data.error, kind: 'error' })
    } else {
      notificationsStore.createNotification({ title: 'Success', description: 'Rule deleted.', kind: 'success' })
      showDeleteModal.value = false
      await fetchData()
    }
  } catch (err: any) {
    notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to delete rule.', kind: 'error' })
  }
}
</script>

<template>
  <div>
    <div class="flex justify-end mb-4">
      <NeButton kind="primary" @click="showDrawer = true">
        <template #prefix>
          <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" />
        </template>
        Add Rule
      </NeButton>
    </div>

    <NeSkeleton v-if="loading" :lines="4" size="lg" />

    <template v-else>
      <NeTable cardBreakpoint="md">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>URL/Domain</NeTableHeadCell>
          <NeTableHeadCell>Action</NeTableHeadCell>
          <NeTableHeadCell>Description</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(rule, idx) in rules" :key="rule.id">
            <NeTableCell>{{ idx + 1 }}</NeTableCell>
            <NeTableCell>{{ rule.url }}</NeTableCell>
            <NeTableCell>
              <NeBadge :text="rule.action" :kind="rule.action === 'allow' ? 'success' : 'error'" />
            </NeTableCell>
            <NeTableCell>{{ rule.description || '-' }}</NeTableCell>
            <NeTableCell>
              <NeButton kind="tertiary" size="sm" @click="deletingRule = rule; showDeleteModal = true">
                <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4" />
              </NeButton>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>
      <div v-if="rules.length === 0" class="text-sm text-gray-400 mt-2">No custom rules</div>
    </template>

    <!-- Add Rule Drawer -->
    <NeSideDrawer :isShown="showDrawer" title="Add Custom Rule" closeAriaLabel="Close" @close="showDrawer = false">
      <div class="space-y-4">
        <NeTextInput v-model="ruleUrl" label="URL or Domain" placeholder="example.com" />
        <NeCombobox v-model="ruleAction" :options="[
          { label: 'Block', id: 'block' },
          { label: 'Allow', id: 'allow' },
        ]" label="Action" :noResultsLabel="t('ne_combobox.no_results')"
          :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
          :noOptionsLabel="t('ne_combobox.no_options_label')"
          :selected-label="t('ne_combobox.selected')"
          :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
        <NeTextInput v-model="ruleDescription" label="Description" placeholder="Optional description" />
      </div>
      <div class="flex justify-end mt-6 gap-3">
        <NeButton kind="tertiary" @click="showDrawer = false">Cancel</NeButton>
        <NeButton kind="primary" @click="saveRule">
          <FontAwesomeIcon :icon="['fas', 'floppy-disk']" class="mr-2" />
          Save
        </NeButton>
      </div>
    </NeSideDrawer>

    <!-- Delete Modal -->
    <NeModal :visible="showDeleteModal" kind="warning" title="Delete Rule"
      primaryLabel="Delete" :close-aria-label="t('common.close')"
      @primaryClick="deleteRule" @close="showDeleteModal = false">
      Are you sure you want to delete this rule?
    </NeModal>
  </div>
</template>
