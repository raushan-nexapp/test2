<!--
  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
    NeHeading,
    NeButton,
    NeInlineNotification,
    NeSkeleton,
    NeEmptyState,
    NeTable,
    NeTableHead,
    NeTableHeadCell,
    NeTableBody,
    NeTableRow,
    NeTableCell,
} from '@nethesis/vue-components'
import { onMounted, ref } from 'vue'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import ICMPDelete from '../../../components/standalone/ICMP/icmp_delete.vue'
import ICMPDrawer from '../../../components/standalone/ICMP/icmp_drawer.vue'
import ICMPEdit from '../../../components/standalone/ICMP/icmp_edit.vue'
import axios from 'axios'
import { getSDControllerApiEndpoint } from '@/lib/config'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

export type IcmpRule = {
    name: string
    check_type: string
    destination: string
    time_interval: string
    retry_times: string
    source_interface: string
    readonly?: boolean
}

const { t } = useI18n()
const uciChangesStore = useUciPendingChangesStore()

const loading = ref(true)
const apiResponse = ref<IcmpRule[]>([])
const selectedTunnel = ref<IcmpRule | null>(null)
const showCreateEditDrawer = ref(false)
const showDeleteModal = ref(false)
const selectedTunnelName = ref<string | null>(null)
const selectedTunnels = ref<IcmpRule | null>(null)
const showEditModals = ref(false)

const error = ref({
    notificationTitle: '',
    notificationDescription: '',
    notificationDetails: ''
})

function openCreateEditDrawer(item: IcmpRule | null) {
    selectedTunnel.value = item
    showCreateEditDrawer.value = true
}

function openDeleteModal(tunnelName: string) {
    selectedTunnelName.value = tunnelName
    showDeleteModal.value = true
}

function openEditModal(tunnel: IcmpRule) {
    selectedTunnels.value = tunnel
    showEditModals.value = true
}

function closeModalsAndDrawers() {
    selectedTunnel.value = null
    showDeleteModal.value = false
    showCreateEditDrawer.value = false
}

function cleanError() {
    error.value = {
        notificationTitle: '',
        notificationDescription: '',
        notificationDetails: ''
    }
}

async function reloadRules() {
    cleanError()
    await uciChangesStore.getChanges()
}

onMounted(() => {
    getLists()
})

const getLists = async () => {
    try {
        loading.value = true
        const response = await axios.post(`${getSDControllerApiEndpoint()}/icmpcheck`, {
            method: 'get-config',
            payload: {}
        })
        if (response.data.code === 200) {
            apiResponse.value = response.data.data.rules
        }
    } catch (err) {
        console.error('Error fetching ICMP rules:', err)
    } finally {
        loading.value = false
    }
}

function handleFetchLists() {
    getLists()
}
</script>

<template>
    <div>
        <NeHeading tag="h3" class="mb-2">
            <FontAwesomeIcon :icon="['fas', 'heart-pulse']" class="mr-2 h-5 w-5" aria-hidden="true" />
            {{ t('standalone.icmp.icmp_check') }}
        </NeHeading>
        <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
            {{ t('standalone.icmp.icmp_check_description') }}
        </p>

        <NeInlineNotification v-if="error.notificationTitle" kind="error" :title="error.notificationTitle"
            :description="error.notificationDescription" class="mb-4">
            <template v-if="error.notificationDetails">
                {{ error.notificationDetails }}
            </template>
        </NeInlineNotification>

        <div class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
            <div class="mb-4 flex items-center justify-between">
                <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    ICMP Rules
                </h4>
                <NeButton kind="primary" size="md" @click="openCreateEditDrawer(null)">
                    <template #prefix>
                        <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
                    </template>
                    {{ t('Add') }}
                </NeButton>
            </div>

            <NeSkeleton v-if="loading" :lines="6" size="lg" />

            <template v-else-if="apiResponse?.length">
                <NeTable cardBreakpoint="md">
                    <NeTableHead>
                        <NeTableHeadCell>#</NeTableHeadCell>
                        <NeTableHeadCell>Name</NeTableHeadCell>
                        <NeTableHeadCell>Check Type</NeTableHeadCell>
                        <NeTableHeadCell>Destination</NeTableHeadCell>
                        <NeTableHeadCell>Time Interval</NeTableHeadCell>
                        <NeTableHeadCell>Retry Times</NeTableHeadCell>
                        <NeTableHeadCell>Source Interface</NeTableHeadCell>
                        <NeTableHeadCell></NeTableHeadCell>
                    </NeTableHead>
                    <NeTableBody>
                        <NeTableRow v-for="(item, index) in apiResponse" :key="index">
                            <NeTableCell>{{ index + 1 }}</NeTableCell>
                            <NeTableCell>{{ item.name }}</NeTableCell>
                            <NeTableCell>{{ item.check_type }}</NeTableCell>
                            <NeTableCell>{{ item.destination }}</NeTableCell>
                            <NeTableCell>{{ item.time_interval }}</NeTableCell>
                            <NeTableCell>{{ item.retry_times }}</NeTableCell>
                            <NeTableCell>{{ item.source_interface }}</NeTableCell>
                            <NeTableCell :data-label="t('common.actions')">
                                <div class="flex items-center gap-2 justify-end">
                                    <NeButton kind="tertiary" size="sm" :disabled="item.readonly"
                                        @click="openEditModal(item)">
                                        <template #prefix>
                                            <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4"
                                                aria-hidden="true" />
                                        </template>
                                    </NeButton>
                                    <NeButton kind="tertiary" size="sm" :disabled="item.readonly"
                                        @click="openDeleteModal(item.name)">
                                        <template #prefix>
                                            <FontAwesomeIcon :icon="['fas', 'trash']"
                                                class="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                                        </template>
                                    </NeButton>
                                </div>
                            </NeTableCell>
                        </NeTableRow>
                    </NeTableBody>
                </NeTable>
            </template>

            <NeEmptyState v-else :title="t('No ICMP rules configured')"
                :description="t('Add an ICMP check rule to monitor network reachability.')"
                :icon="['fas', 'heart-pulse']" class="py-8">
                <NeButton kind="primary" size="md" @click="openCreateEditDrawer(null)">
                    <template #prefix>
                        <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
                    </template>
                    {{ t('Add') }}
                </NeButton>
            </NeEmptyState>
        </div>
    </div>

    <ICMPDelete :visible="showDeleteModal" :itemToDelete="selectedTunnelName" @close="showDeleteModal = false"
        @tunnel-deleted="handleFetchLists" />
    <ICMPDrawer @tunnel-added="handleFetchLists" :item-to-edit="selectedTunnel" @close="closeModalsAndDrawers"
        :rule-type="'forward'" :known-tags="[]" @add-edit-tunnel="reloadRules" :is-shown="showCreateEditDrawer" />
    <ICMPEdit v-if="selectedTunnels" :isShown="showEditModals" :icmpData="selectedTunnels" @close="showEditModals = false" />
</template>
