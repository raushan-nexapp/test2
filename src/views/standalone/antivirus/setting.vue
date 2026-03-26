<!--
    Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import {
    NeBadge,
    NeButton,
    NeTextInput,
    NeToggle,
    NeTooltip,
    NeCombobox,
    NeInlineNotification
} from '@nethesis/vue-components'

import FormLayout from '@/components/standalone/FormLayout.vue';
import { onMounted, ref } from 'vue'
import { useNotificationsStore } from '../../../stores/notifications'
import { ubusCall } from '@/lib/standalone/ubus'
import { useI18n } from 'vue-i18n'
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";

const { t } = useI18n();
const notificationsStore = useNotificationsStore()

// Form fields matching backend get-settings response
const enabled = ref(false)
const updateInterval = ref('')
const autoUpdate = ref(false)
const maxFilesize = ref('25')
const action = ref('block')
const scanFtp = ref(false)
const scanResult = ref('')
const avStatus = ref<any>(null)
const updatingSigs = ref(false)

// On-demand scan (#16)
const scanPath = ref('')
const scanning = ref(false)
const scanOutput = ref<any>(null)

// Validation error messages
const errorBag = ref<{ [key: string]: string }>({})

const onlyNumbers = (event: Event) => {
    const input = event.target as HTMLInputElement
    input.value = input.value.replace(/[^0-9]/g, '')
}

const validate = () => {
    errorBag.value = {}

    if (enabled.value) {
        const interval = Number(updateInterval.value.trim())
        if (updateInterval.value.trim() && (interval < 0 || interval > 604800)) {
            errorBag.value.updateInterval = t('standalone.antivirus.update_interval_error')
        }
        const size = Number(maxFilesize.value.trim())
        if (!maxFilesize.value.trim() || size < 1 || size > 4096) {
            errorBag.value.maxFilesize = t('standalone.antivirus.max_filesize_error')
        }
    }

    return Object.keys(errorBag.value).length === 0
}

const saveRule = async () => {
    if (!validate()) return

    try {
        const payload = {
            enabled: enabled.value ? '1' : '0',
            update_interval: updateInterval.value,
            auto_update: autoUpdate.value ? '1' : '0',
            max_filesize: maxFilesize.value,
            action: action.value,
            scan_ftp: scanFtp.value ? '1' : '0',
        }

        const res = await ubusCall('ns.antivirus', 'set-settings', { data: payload })
        if (res.data?.error) {
            notificationsStore.createNotification({
                title: t('common.error'),
                description: res.data.message || res.data.error,
                kind: 'error'
            })
        } else {
            notificationsStore.createNotification({
                title: t('common.success'),
                description: t('standalone.antivirus.settings_saved'),
                kind: 'success'
            })
        }
        await getLists()
    } catch (err: any) {
        notificationsStore.createNotification({ title: t('common.error'), description: err?.message || t('standalone.antivirus.save_error'), kind: 'error' })
    }
}

const refreshScanLog = async () => {
    try {
        const res = await ubusCall('ns.antivirus', 'get-scan-log', {})
        const data = res.data
        if (data) {
            const entries = data.entries || []
            scanResult.value = entries.length > 0 ? entries.slice(0, 10).join('\n') : t('standalone.antivirus.no_scan_entries')
        }
    } catch (err: any) {
        notificationsStore.createNotification({ title: t('common.error'), description: err?.message || t('standalone.antivirus.scan_log_error'), kind: 'error' })
    }
}

// On-demand scan (#16)
const runScan = async () => {
    if (!scanPath.value.trim()) {
        errorBag.value.scanPath = t('standalone.antivirus.scan_path_required')
        return
    }
    errorBag.value.scanPath = ''
    scanning.value = true
    scanOutput.value = null
    try {
        const res = await ubusCall('ns.antivirus', 'scan-file', { path: scanPath.value.trim() })
        scanOutput.value = res.data
    } catch (err: any) {
        notificationsStore.createNotification({ title: t('common.error'), description: err?.message || t('standalone.antivirus.scan_error'), kind: 'error' })
    } finally {
        scanning.value = false
    }
}

onMounted(() => {
    getLists()
})

const getLists = async () => {
    try {
        const [settingsRes, statusRes] = await Promise.all([
            ubusCall('ns.antivirus', 'get-settings', {}),
            ubusCall('ns.antivirus', 'get-status', {}).catch(() => null),
        ])
        const data = settingsRes.data
        if (data) {
            enabled.value = data.enabled === '1'
            updateInterval.value = data.update_interval || '86400'
            autoUpdate.value = data.auto_update === '1'
            maxFilesize.value = data.max_filesize || '25'
            action.value = data.action || 'block'
            scanFtp.value = data.scan_ftp === '1'
        }
        if (statusRes?.data) {
            avStatus.value = statusRes.data
        }
    } catch (err: any) {
        notificationsStore.createNotification({ title: t('common.error'), description: err?.message || t('standalone.antivirus.load_error'), kind: 'error' })
    }
};

const updateSignatures = async () => {
    updatingSigs.value = true
    try {
        const res = await ubusCall('ns.antivirus', 'update-signatures', {})
        if (res.data?.error) {
            notificationsStore.createNotification({ title: t('common.error'), description: res.data.message || res.data.error, kind: 'error' })
        } else {
            notificationsStore.createNotification({ title: t('common.success'), description: t('standalone.antivirus.update_started'), kind: 'success' })
        }
    } catch (err: any) {
        notificationsStore.createNotification({ title: t('common.error'), description: err?.message || t('standalone.antivirus.update_error'), kind: 'error' })
    } finally {
        updatingSigs.value = false
    }
};
</script>

<template>
    <FormLayout
        :description="t('standalone.antivirus.settings_description')">
        <div class="space-y-6">
            <NeToggle v-model="enabled" :label="enabled ? t('common.enabled') : t('common.disabled')" :topLabel="t('standalone.antivirus.service_label')" />

            <!-- Status card -->
            <div v-if="avStatus" class="p-3 rounded bg-gray-50 dark:bg-gray-800 text-sm space-y-1">
              <div class="flex flex-wrap gap-3">
                <NeBadge
                  :text="`${t('standalone.antivirus.service_status')}: ${avStatus.running ? t('common.running') : t('common.stopped')}`"
                  :kind="avStatus.running ? 'success' : 'error'"
                />
                <NeBadge v-if="avStatus.signature_version" :text="`${t('standalone.antivirus.signatures')}: ${avStatus.signature_version}`" kind="secondary" />
                <NeBadge v-if="avStatus.database_files" :text="`${t('standalone.antivirus.db_files')}: ${avStatus.database_files}`" kind="secondary" />
                <NeBadge v-if="avStatus.quarantine_count" :text="`${t('standalone.antivirus.quarantine')}: ${avStatus.quarantine_count}`" kind="warning" />
              </div>
              <div v-if="avStatus.signature_date" class="mt-2 text-xs text-gray-500">
                {{ t('standalone.antivirus.db_date') }}: {{ avStatus.signature_date }}
              </div>
            </div>

            <template v-if="enabled">

                <NeTextInput class="w-[300px]" @input="onlyNumbers" v-model="updateInterval"
                    :invalidMessage="errorBag.updateInterval" :label="t('standalone.antivirus.update_interval_label')"
                    :placeholder="t('86400')">
                    <template #tooltip>
                        <NeTooltip>
                            <template #content>
                                {{ t('standalone.antivirus.update_interval_tooltip') }}
                            </template>
                        </NeTooltip>
                    </template>
                </NeTextInput>

                <NeTextInput class="w-[300px]" @input="onlyNumbers" v-model="maxFilesize"
                    :invalidMessage="errorBag.maxFilesize" :label="t('standalone.antivirus.max_filesize_label')"
                    :placeholder="t('25')">
                    <template #tooltip>
                        <NeTooltip>
                            <template #content>
                                {{ t('standalone.antivirus.max_filesize_tooltip') }}
                            </template>
                        </NeTooltip>
                    </template>
                </NeTextInput>

                <div class="w-[300px]">
                    <NeCombobox v-model="action" :options="[
                        { label: t('standalone.antivirus.action_block'), id: 'block' },
                        { label: t('standalone.antivirus.action_log'), id: 'log' },
                        { label: t('standalone.antivirus.action_quarantine'), id: 'quarantine' },
                    ]" :label="t('standalone.antivirus.detection_action')" class="grow" :noResultsLabel="t('ne_combobox.no_results')"
                        :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
                        :noOptionsLabel="t('ne_combobox.no_options_label')" :selected-label="t('ne_combobox.selected')"
                        :user-input-label="t('ne_combobox.user_input_label')" :optionalLabel="t('common.optional')" />
                </div>

                <NeToggle v-model="autoUpdate" :label="autoUpdate ? t('common.enabled') : t('common.disabled')" :topLabel="t('standalone.antivirus.auto_update_label')" />

                <!-- FTP Scanning toggle (#17) -->
                <NeToggle v-model="scanFtp" :label="scanFtp ? t('common.enabled') : t('common.disabled')" :topLabel="t('standalone.antivirus.scan_ftp_label')" />

                <!-- On-Demand Scan (#16) -->
                <div class="rounded border border-gray-200 p-4 dark:border-gray-700">
                    <h4 class="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
                        {{ t('standalone.antivirus.on_demand_scan') }}
                    </h4>
                    <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <NeTextInput
                            v-model="scanPath"
                            :label="t('standalone.antivirus.file_path')"
                            :placeholder="'/tmp/suspicious_file'"
                            :invalidMessage="errorBag.scanPath"
                            class="w-full sm:w-[400px]"
                        />
                        <NeButton kind="secondary" size="sm" :loading="scanning" @click="runScan">
                            <template #prefix>
                                <FontAwesomeIcon :icon="['fas', 'magnifying-glass']" class="h-4 w-4" />
                            </template>
                            {{ t('standalone.antivirus.scan_now') }}
                        </NeButton>
                    </div>
                    <div v-if="scanOutput" class="mt-3">
                        <NeInlineNotification
                            :kind="scanOutput.infected ? 'error' : 'success'"
                            :title="scanOutput.infected ? t('standalone.antivirus.virus_found') : t('standalone.antivirus.file_clean')"
                            :description="scanOutput.virus_name || scanOutput.output"
                        />
                    </div>
                </div>

                <div v-if="scanResult" class="text-sm text-gray-600">
                    <label class="font-medium mr-2">{{ t('standalone.antivirus.last_scan_result') }}:</label>
                    <pre class="mt-1 p-2 bg-gray-50 rounded text-xs overflow-x-auto whitespace-pre-wrap dark:bg-gray-800">{{ scanResult }}</pre>
                </div>

                <div class="flex justify-start mt-2 gap-3">
                    <NeButton kind="secondary" size="sm" @click="refreshScanLog">
                        {{ t('standalone.antivirus.refresh_scan_log') }}
                    </NeButton>
                    <NeButton kind="secondary" size="sm" :loading="updatingSigs" @click="updateSignatures">
                        <template #prefix>
                            <FontAwesomeIcon :icon="['fas', 'download']" class="h-4 w-4" />
                        </template>
                        {{ t('standalone.antivirus.update_signatures') }}
                    </NeButton>
                </div>

            </template>

            <NeButton class="ml-1" kind="primary" size="lg" @click.prevent="saveRule()">
                <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" class="mr-2" />
                {{ t('common.save') }}
            </NeButton>
        </div>
    </FormLayout>
</template>
