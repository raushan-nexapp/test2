<script setup lang="ts">
import {
    NeSideDrawer,
    NeButton,
    NeTextInput,
    NeToggle,
    getAxiosErrorMessage,
    NeTooltip,
    NeCombobox
} from '@nethesis/vue-components'
import { ref } from 'vue'
import { useNotificationsStore } from '../../../stores/notifications'
import { getSDControllerApiEndpoint } from '@/lib/config'
import axios from 'axios'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useI18n } from 'vue-i18n'

const { t } = useI18n();

const notificationsStore = useNotificationsStore()

const props = defineProps({
    isShown: { type: Boolean, default: false }
})

let loading = ref({
    listServiceSuggestions: false,
    listObjectSuggestions: false,
    listProtocols: false,
    saveRule: false,
    fetchRule: false,
});

const emit = defineEmits(['close', 'save', 'tunnel-added'])

// Form fields
const service = ref(false)
const name = ref("")
const publicKey = ref("")
const allowedIPs = ref("")
const keepAlive = ref("")

// Validation error messages
const errorBag = ref<{ [key: string]: string }>({})

// Form validation function
const validate = () => {
    errorBag.value = {}

    if (service.value) { // Validate only if enabled

        if (!name.value.trim() || name.value.length > 32) {
            errorBag.value.name = "Name is required and must be max 32 characters."
        }

        if (!publicKey.value.trim() || publicKey.value.length > 64) {
            errorBag.value.publicKey = "Public Key is required and must be max 64 characters."
        }

    }

    return Object.keys(errorBag.value).length === 0
}

// Save function
const saveRule = async () => {
    if (!validate()) return

    try {
        const payload = {
            peer_service: service.value ? "enabled" : "disabled",
            name: name.value,
            public_key: publicKey.value,
            allowed_ips: allowedIPs.value,
            keepalive: keepAlive.value,
        }

        const response = await axios.post(`${getSDControllerApiEndpoint()}/wireguard_server`, {
            method: "add-peer",
            payload,
        });

        if (response.data.code === 200) {
            notificationsStore.createNotification({
                title: 'Success',
                description: 'Configuration saved successfully.',
                kind: 'success'
            })

            emit('save', payload)
            emit('close') // Close drawer on success
            emit('tunnel-added')
        }
    } catch (err) {
        console.error("Error saving rule:", getAxiosErrorMessage(err))
    }
}

// Close drawer function
const closeDrawer = () => {
    emit('close')
}

</script>

<template>
    <NeSideDrawer :isShown="isShown" title="Add Server Tunnel" closeAriaLabel="Close" @close="closeDrawer">
        <form>
            <div class="space-y-6">
                <NeToggle v-model="service" :label="service ? 'Enable' : 'Disable'" :topLabel="'Service'" />

                <!-- Show form fields only if service is enabled -->
                <template v-if="service">

                    <NeTextInput v-model="name" :invalidMessage="errorBag.name"
                        :label="t('Name')" :placeholder="t('Enter Name')">
                        <template #tooltip>
                            <NeTooltip>
                                <template #content>
                                    {{ t('Enter the peer name.') }}
                                </template>
                            </NeTooltip>
                        </template>
                    </NeTextInput>

                    <NeTextInput  v-model="publicKey" :invalidMessage="errorBag.publicKey"
                        :label="t('Public Key')" :placeholder="t('Enter Public Key')">
                        <template #tooltip>
                            <NeTooltip>
                                <template #content>
                                    {{ t('Enter the public key.') }}
                                </template>
                            </NeTooltip>
                        </template>
                    </NeTextInput>

                      <NeTextInput  v-model="allowedIPs" :invalidMessage="errorBag.allowedIPs"
                        :label="t('Allowed IPs')" :placeholder="t('Enter Allowed IPs')">
                        <template #tooltip>
                            <NeTooltip>
                                <template #content>
                                    {{ t('Enter the allowed IPs.') }}
                                </template>
                            </NeTooltip>
                        </template>
                    </NeTextInput>

                     <NeTextInput  v-model="keepAlive" :invalidMessage="errorBag.keepAlive"
                        :label="t('Keep Alive')" :placeholder="t('Enter Keep Alive')">
                        <template #tooltip>
                            <NeTooltip>
                                <template #content>
                                    {{ t('Enter the Keep Alive.') }}
                                </template>
                            </NeTooltip>
                        </template>
                    </NeTextInput>
                </template>
            </div>

            <!-- Footer -->
            <div class="flex justify-end mt-6">
                <NeButton kind="tertiary" @click.prevent="closeDrawer" class="mr-3">
                    Cancel
                </NeButton>
                <!-- Submit button (left aligned) -->
                    <NeButton class=" ml-1" :disabled="loading.saveRule" :loading="loading.saveRule" kind="primary"
                        size="lg" @click.prevent="saveRule()">
                                    <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" class="mr-2" />
                        {{ t('common.save') }}
                    </NeButton>
            </div>
        </form>
    </NeSideDrawer>
</template>
