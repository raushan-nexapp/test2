<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import FormLayout from '@/components/standalone/FormLayout.vue'
import { useNotificationsStore } from '@/stores/notifications'
import {
    NeToggle,
    NeTextInput,
    NeButton,
    NeInlineNotification,
    NeHeading,
    NeTooltip,
    NeRadioSelection
} from '@nethesis/vue-components'
import axios from 'axios'
import { getSDControllerApiEndpoint } from '@/lib/config'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { Saved, Success } from '@/lib/tost.ts'
import { validateIp4Address, validateIpInput, onlyNumbers } from '@/lib/validation'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const enabled = ref(false)
const serverAddress = ref('')
const protocol = ref<'udp' | 'tcp'>('udp')
const port = ref('')
const loading = ref(false)
const saving = ref(false)
const error = ref({ title: '', description: '', server: '', port: '' })
const persistentLoggingEnabled = ref(false)
const _initialForwarder = ref<any>(null)
const _initialPersistent = ref<boolean>(false)

const protocolOptions = [
    { id: 'udp', label: 'UDP' },
    { id: 'tcp', label: 'TCP' }
]

const rfc = computed(() => {
    return protocol.value === 'tcp' ? '5425' : '3164'
})

onMounted(() => {
    fetchConfiguration()
})

async function fetchConfiguration() {
    try {
        loading.value = true
        const response = await axios.post(`${getSDControllerApiEndpoint()}/syslog_conf`, {
            method: 'get-config',
            payload: {}
        })
        if (response.data?.code === 200) {
            const forwarder = response.data?.data?.forwarder || {}
            // forwarder.fwd_service is "enable" or "disable"
            enabled.value = forwarder.fwd_service === 'enable'
            serverAddress.value = forwarder.server_ip || ''
            protocol.value = forwarder.protocol === 'tcp' ? 'tcp' : 'udp'
            port.value = forwarder.port ? String(forwarder.port) : ''
            const persistent = response.data?.data?.persistent_logging || {}
            persistentLoggingEnabled.value = persistent.persistent_service === 'enable'
            // store initial snapshots to detect what the user changed
            _initialForwarder.value = {
                fwd_service: forwarder.fwd_service || 'disable',
                server_ip: forwarder.server_ip || '',
                protocol: forwarder.protocol === 'tcp' ? 'tcp' : 'udp',
                rfc: forwarder.rfc || (forwarder.protocol === 'tcp' ? '5425' : '3164'),
                port: forwarder.port ? String(forwarder.port) : ''
            }
            _initialPersistent.value = persistent.persistent_service === 'enable'
            // rfc is computed from protocol per requirements (readonly)
        } else {
            error.value = { title: 'Error', description: 'Failed to fetch Syslog configuration.', server: '', port: '' }
        }
    } catch (err) {
        console.error('fetchConfiguration error', err)
        error.value = { title: 'Error', description: 'Failed to fetch Syslog configuration.', server: '', port: '' }
    } finally {
        loading.value = false
    }
}

function validate() {
    error.value.server = ''
    error.value.port = ''
    let ok = true
    if (enabled.value) {
        // server address required
        if (!serverAddress.value || serverAddress.value.trim() === '') {
            error.value.server = t('standalone.logs.syslog_server_required') || 'Server address is required'
            ok = false
        } else {
            // must be a valid IPv4 address only
            const { valid, errMessage } = validateIp4Address(serverAddress.value.trim())
            if (!valid) {
                error.value.server = t(errMessage as string) || 'Invalid IPv4 address'
                ok = false
            }
        }

        // port is optional, but if provided must be integer between 0 and 65535
        if (port.value && port.value.trim() !== '') {
            const num = Number(port.value)
            if (!Number.isInteger(num) || num < 0 || num > 65535) {
                error.value.port = 'Port must be 0-65535'
                ok = false
            }
        }
    }
    return ok
}

async function saveSettings() {
    // determine which parts changed compared to initial snapshot
    const currentForwarder = {
        fwd_service: enabled.value ? 'enable' : 'disable',
        server_ip: serverAddress.value || '',
        protocol: protocol.value,
        rfc: rfc.value,
        port: port.value ? String(port.value) : ''
    }
    const forwarderChanged = JSON.stringify(currentForwarder) !== JSON.stringify(_initialForwarder.value)
    const persistentChanged = persistentLoggingEnabled.value !== _initialPersistent.value

    // if we'll send forwarder (either because it changed or because persistent didn't change), validate forwarder inputs
    const willSendForwarderOnly = forwarderChanged && !persistentChanged
    const willSendPersistentOnly = persistentChanged && !forwarderChanged
    const willSendBoth = (forwarderChanged && persistentChanged) || (!forwarderChanged && !persistentChanged)

    if ((willSendForwarderOnly || willSendBoth) && !validate()) return

    try {
        saving.value = true
        // build payload according to which section(s) changed
        const payload: any = {}
        if (willSendForwarderOnly || willSendBoth) {
            payload.forwarder = {
                fwd_service: enabled.value ? 'enable' : 'disable',
                server_ip: serverAddress.value,
                protocol: protocol.value,
                rfc: rfc.value,
                port: port.value ? String(port.value) : undefined
            }
        }

        if (willSendPersistentOnly || willSendBoth) {
            payload.persistent_logging = {
                persistent_service: persistentLoggingEnabled.value ? 'enable' : 'disable'
            }
        }

        const response = await axios.post(`${getSDControllerApiEndpoint()}/syslog_conf`, {
            method: 'set-config',
            payload
        })

        if (response.data?.code === 200) {
            notificationsStore.createNotification({
                title: Success,
                description: Saved,
                kind: 'success'
            })
        } else {
            throw new Error('Failed to save configuration')
        }
    } catch (err) {
        console.error('saveSettings error', err)
        error.value = { title: 'Error', description: 'Failed to save Syslog configuration.', server: '', port: '' }
    } finally {
        saving.value = false
    }
}
</script>

<template>
    <NeHeading tag="h3" class="mt-4">{{ t('Syslog Server Configuration') }}</NeHeading>

    <FormLayout>
        <NeToggle v-model="enabled" :topLabel="t('Status')" :label="enabled ? 'Enable' : 'Disable'" />

        <div v-if="enabled" class="mt-4 flex flex-col gap-y-3">
            <NeTextInput v-model="serverAddress" :label="t('Server Address')" :placeholder="t('192.168.1.1')"
                @input="validateIpInput" :invalid-message="t(error.server)">
                <template #tooltip>
                    <NeTooltip>
                        <template #content>
                            {{ t('Server Address') }}
                        </template>
                    </NeTooltip>
                </template>
            </NeTextInput>

            <NeTextInput v-model="port" :label="t('Port')" placeholder="0-65535" @input="onlyNumbers"
                :invalid-message="t(error.port)" />

            <NeRadioSelection v-model="protocol" :options="protocolOptions" :label="t('Protocol')" />

            <NeTextInput :value="rfc" :label="t('RFC')" readonly />
            <!-- persistent logging toggle -->
        </div>

        <NeInlineNotification v-if="error.title" kind="error" :title="error.title" :description="error.description" />

    </FormLayout>
    <NeHeading tag="h3" class="mt-4">{{ t('Persistent Log Configuration') }}</NeHeading>

    <FormLayout>

        <NeToggle v-model="persistentLoggingEnabled" :topLabel="t('Status')"
            :label="persistentLoggingEnabled ? 'Enable' : 'Disable'" />
    </FormLayout>
        <div class="flex justify-end mt-5">
            <NeButton :disabled="saving" :loading="saving" kind="primary" size="lg" @click.prevent="saveSettings()">
                <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" class="mr-2" />
                {{ t('common.save') }}
            </NeButton>
        </div>
</template>
