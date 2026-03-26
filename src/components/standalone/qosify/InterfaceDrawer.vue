<!--
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  MessageBag,
  validatePositiveInteger,
  validateRequired,
  type validationOutput
} from '@/lib/validation'
import {
  NeInlineNotification,
  NeSideDrawer,
  NeButton,
  NeCombobox,
  NeSkeleton,
  NeTooltip,
  type NeComboboxOption,
  NeFormItemLabel,
  NeTextInput,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import { NeToggle } from '@nethesis/vue-components'
import { ValidationError, ubusCall } from '@/lib/standalone/ubus'
import { useQosify } from '@/composables/useQosify'
import type { QosifyInterface } from '@/types/qosify'

const props = defineProps<{
  isShown: boolean
  itemToEdit?: QosifyInterface
  configuredInterfaces: string[]
}>()

const { t } = useI18n()
const { addInterface, editInterface } = useQosify()
const emit = defineEmits(['close', 'saved'])

const loading = ref(false)
const isSavingChanges = ref(false)
const error = ref({ title: '', description: '', details: '' })
const validationErrorBag = ref(new MessageBag())

const enabled = ref(true)
const iface = ref('')
const downloadSpeed = ref('')
const uploadSpeed = ref('')
const ifaceOptions = ref<NeComboboxOption[]>([])

async function fetchOptions() {
  try {
    loading.value = true
    const allDevices = (await ubusCall('ns.devices', 'list-devices')).data.all_devices
    const options: NeComboboxOption[] = []
    const seen = new Set<string>()

    // 1. netifd interfaces (wan, lan, bond interfaces with netifd config)
    for (const x of allDevices) {
      if (x.iface && x.iface['.type'] === 'interface') {
        const name = x.iface['.name']
        if (seen.has(name)) continue
        if (!props.itemToEdit && props.configuredInterfaces.includes(name)) continue
        seen.add(name)
        options.push({
          id: name,
          label: name,
          description: x.iface.device ?? x.name ?? ''
        })
      }
    }

    // 2. Raw devices not in netifd — bonding TUN (nsbond*), bridges, etc.
    for (const x of allDevices) {
      const devName: string = x.name || ''
      if (!devName || seen.has(devName)) continue
      if (devName.startsWith('nsbond') || devName.startsWith('bond') || devName.startsWith('tun')) {
        if (!props.itemToEdit && props.configuredInterfaces.includes(devName)) continue
        seen.add(devName)
        options.push({
          id: devName,
          label: devName,
          description: devName.startsWith('nsbond') ? 'SD-WAN Bonding' : devName
        })
      }
    }

    ifaceOptions.value = options
  } catch (err: any) {
    error.value.title = t('error.cannot_load_network_devices')
    error.value.description = t(getAxiosErrorMessage(err))
    error.value.details = err.toString()
  } finally {
    loading.value = false
  }
}

function resetForm() {
  enabled.value = props.itemToEdit ? !props.itemToEdit.disabled : true
  iface.value = props.itemToEdit?.interface ?? ifaceOptions.value?.[0]?.id ?? ''
  downloadSpeed.value = props.itemToEdit?.download.toString() ?? ''
  uploadSpeed.value = props.itemToEdit?.upload.toString() ?? ''
}

function runValidators(validators: validationOutput[], label: string): boolean {
  for (const validator of validators) {
    if (!validator.valid) {
      validationErrorBag.value.set(label, [validator.errMessage as string])
    }
  }
  return validators.every((v) => v.valid)
}

function validate() {
  validationErrorBag.value.clear()
  const validators: [validationOutput[], string][] = [
    [[validateRequired(iface.value)], 'name'],
    [
      [validateRequired(downloadSpeed.value), validatePositiveInteger(downloadSpeed.value)],
      'download'
    ],
    [
      [validateRequired(uploadSpeed.value), validatePositiveInteger(uploadSpeed.value)],
      'upload'
    ]
  ]
  return validators.map(([v, l]) => runValidators(v, l)).every((r) => r)
}

async function save() {
  error.value = { title: '', description: '', details: '' }
  const isEditing = Boolean(props.itemToEdit)

  if (!validate()) return

  isSavingChanges.value = true
  try {
    const payload = {
      interface: iface.value,
      disabled: !enabled.value,
      upload: parseInt(uploadSpeed.value),
      download: parseInt(downloadSpeed.value)
    }
    if (isEditing) {
      await editInterface(payload)
    } else {
      await addInterface(payload)
    }
    emit('saved')
    close()
  } catch (err: any) {
    if (err instanceof ValidationError) {
      validationErrorBag.value = err.errorBag
    } else {
      error.value.title = isEditing
        ? t('error.cannot_edit_qos_interface')
        : t('error.cannot_create_qos_interace')
      error.value.description = t(getAxiosErrorMessage(err))
      error.value.details = err.toString()
    }
  } finally {
    isSavingChanges.value = false
  }
}

function close() {
  if (!isSavingChanges.value) {
    validationErrorBag.value.clear()
    error.value = { title: '', description: '', details: '' }
    emit('close')
  }
}

watch(
  () => props.isShown,
  () => {
    if (props.isShown) {
      fetchOptions().then(() => resetForm())
    }
  }
)
</script>

<template>
  <NeSideDrawer
    :is-shown="isShown"
    :close-aria-label="t('common.shell.close_side_drawer')"
    :title="itemToEdit ? t('standalone.qosify.edit_interface') : t('standalone.qosify.add_interface')"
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

    <NeSkeleton v-if="loading" :lines="20" />
    <div v-else class="flex flex-col gap-y-6">
      <div>
        <NeFormItemLabel>{{ t('standalone.qosify.status') }}</NeFormItemLabel>
        <NeToggle v-model="enabled" :label="enabled ? t('common.enabled') : t('common.disabled')" />
      </div>
      <NeCombobox
        v-model="iface"
        :label="t('standalone.qosify.interface')"
        :disabled="Boolean(itemToEdit)"
        :options="ifaceOptions"
        :no-options-label="t('ne_combobox.no_options_label')"
        :no-results-label="t('ne_combobox.no_results')"
        :optional-label="t('common.optional')"
        :placeholder="t('standalone.qos.choose_interface')"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('name'))"
        :selected-label="t('ne_combobox.selected')"
        :limited-options-label="t('ne_combobox.limited_options_label')"
        :user-input-label="t('ne_combobox.user_input_label')"
      />
      <NeTextInput
        v-model="downloadSpeed"
        type="number"
        :label="`${t('standalone.qosify.download_speed')} (Mbps)`"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('download'))"
      >
        <template #tooltip>
          <NeTooltip>
            <template #content>{{ t('standalone.qosify.download_speed_tooltip') }}</template>
          </NeTooltip>
        </template>
      </NeTextInput>
      <NeTextInput
        v-model="uploadSpeed"
        type="number"
        :label="`${t('standalone.qosify.upload_speed')} (Mbps)`"
        :invalid-message="t(validationErrorBag.getFirstI18nKeyFor('upload'))"
      >
        <template #tooltip>
          <NeTooltip>
            <template #content>{{ t('standalone.qosify.upload_speed_tooltip') }}</template>
          </NeTooltip>
        </template>
      </NeTextInput>
      <hr />
      <div class="flex justify-end">
        <NeButton kind="tertiary" class="mr-4" @click="close()">{{ t('common.cancel') }}</NeButton>
        <NeButton
          kind="primary"
          :disabled="isSavingChanges"
          :loading="isSavingChanges"
          @click="save()"
        >
          {{ itemToEdit ? t('common.save') : t('standalone.qosify.add_interface') }}
        </NeButton>
      </div>
    </div>
  </NeSideDrawer>
</template>
