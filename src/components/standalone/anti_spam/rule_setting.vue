<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import {
    NeBadge,
    NeButton,
    NeInlineNotification,
    NeSkeleton,
    NeTable,
    NeTableHead,
    NeTableHeadCell,
    NeTableBody,
    NeTableRow,
    NeTableCell,
    NeToggle,
} from '@nethesis/vue-components'
import { computed, onMounted, ref, nextTick } from 'vue'
import RuleDeleteModal from './rule_delete_drawer.vue'
import KeywordDeleteModal from './keyword_delete_modal.vue'
import AddRuleDrawer from './rule_drawer.vue'
import AddKeyWordDrawer from './add_keyword_drawer.vue'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const loading = ref(true)
const showCreateEditDrawer = ref(false)
const showKeywordDrawer = ref(false)
const showDeleteModal = ref(false)
const showKeywordDeleteModal = ref(false)

const error = ref({
    notificationTitle: '',
    notificationDescription: '',
    notificationDetails: ''
})


function openCreateEditDrawer() {
    showCreateEditDrawer.value = true
}

function openKeywordDrawer() {
    showKeywordDrawer.value = true
}

const selectedTunnelName = ref<string | null>(null);
const selectedTunnelKeywordName = ref<string | null>(null);

async function openDeleteModal(tunnelName: any) {
    selectedTunnelName.value = tunnelName
    await nextTick()
    showDeleteModal.value = true
}

async function openKeywordDeleteModal(tunnelName: any) {
    selectedTunnelKeywordName.value = tunnelName
    await nextTick()
    showKeywordDeleteModal.value = true
}

function closeModalsAndDrawers() {
    showDeleteModal.value = false
    showCreateEditDrawer.value = false
}

function closeKeywordDrawer() {
    showKeywordDeleteModal.value = false
    showKeywordDrawer.value = false
}

onMounted(() => {
    getLists()
})

let apiResponse = ref()
const getLists = async () => {
    try {
        loading.value = true
        const domainRes = await ubusCall('ns.antispam', 'list-domains', {})
        const keywordRes = await ubusCall('ns.antispam', 'list-keywords', {})
        apiResponse.value = {
            credit: domainRes.data?.credit || [],
            keyword_filtering: keywordRes.data?.keyword_filtering || [],
        }
    } catch (err: any) {
        notificationsStore.createNotification({ title: 'Error', description: err?.message || 'Failed to load rules.', kind: 'error' })
    } finally {
        loading.value = false
    }
};

// Toggle rule enable/disable (#22)
async function toggleDomainRule(item: any) {
    try {
        await ubusCall('ns.antispam', 'toggle-rule', { rule_name: item.rule_name, type: 'domain' })
        await getLists()
    } catch (err: any) {
        notificationsStore.createNotification({ title: t('common.error'), description: err?.message || 'Toggle failed', kind: 'error' })
    }
}

async function toggleKeywordRule(item: any) {
    try {
        await ubusCall('ns.antispam', 'toggle-rule', { rule_name: item.rule_name, type: 'keyword' })
        await getLists()
    } catch (err: any) {
        notificationsStore.createNotification({ title: t('common.error'), description: err?.message || 'Toggle failed', kind: 'error' })
    }
}

const whiteList = computed(() => {
    return apiResponse.value?.credit?.filter((item: any) => item.listname === 'trusted_domains') || []
})

const blackList = computed(() => {
    return apiResponse.value?.credit?.filter((item: any) => item.listname === 'blocked_domains') || []
})

</script>

<template>
    <div class="flex flex-col">
        <div class="space-y-6">
            <NeInlineNotification kind="error" :title="error.notificationTitle"
                :description="error.notificationDescription" v-if="error.notificationTitle">
                <template v-if="error.notificationDetails">
                    {{ error.notificationDetails }}
                </template>
            </NeInlineNotification>

            <NeSkeleton v-if="loading" :lines="8" size="lg" />

            <template v-else>

                <NeButton class="justify-end" kind="primary" @click="openCreateEditDrawer()">
                    <template #prefix>
            <font-awesome-icon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
                    {{ t('standalone.antispam.add_rule') }}
                </NeButton>

                <h1><b>{{ t('standalone.antispam.white_list') }}</b></h1>
                <NeTable cardBreakpoint="md" class="mt-2">
                    <NeTableHead>
                        <NeTableHeadCell>#</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.rule_name') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.domain') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.list_name') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('common.status') }}</NeTableHeadCell>
                        <NeTableHeadCell></NeTableHeadCell>
                    </NeTableHead>
                    <NeTableBody>
                        <!-- <NeTableRow v-for="(item, index) in apiResponse.credit" :key="index"> -->
                        <NeTableRow v-for="(item, index) in whiteList" :key="index">
                            <NeTableCell>{{Number(index) + 1 }}</NeTableCell>
                            <NeTableCell>{{ item.rule_name }}</NeTableCell>
                            <NeTableCell>{{ item.domain }}</NeTableCell>
                            <NeTableCell>{{ item.listname }}</NeTableCell>
                            <NeTableCell>
                                <NeBadge
                                  :text="item.service === 'enable' ? t('common.enabled') : t('common.disabled')"
                                  :kind="item.service === 'enable' ? 'success' : 'warning'"
                                  class="cursor-pointer"
                                  @click="toggleDomainRule(item)"
                                />
                            </NeTableCell>
                            <NeTableCell :data-label="t('common.actions')">
                                <div class="-ml-2.5 flex gap-2 xl:ml-0 xl:justify-end">
                                    <NeButton kind="tertiary" size="lg" :disabled="item.readonly"
                                        @click="openDeleteModal(item)">
                                        <template>
                                            <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4"
                                                aria-hidden="true" />
                                        </template>
                                        {{ t('common.delete') }}
                                    </NeButton>
                                </div>
                            </NeTableCell>
                        </NeTableRow>
                    </NeTableBody>
                </NeTable>

                <h1><b>{{ t('standalone.antispam.black_list') }}</b></h1>
                <NeTable cardBreakpoint="md" class="mt-2">
                    <NeTableHead>
                        <NeTableHeadCell>#</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.rule_name') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.domain') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.list_name') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('common.status') }}</NeTableHeadCell>
                        <NeTableHeadCell></NeTableHeadCell>
                    </NeTableHead>
                    <NeTableBody>
                        <!-- <NeTableRow v-for="(item, index) in apiResponse.credit" :key="index"> -->
                        <NeTableRow v-for="(item, index) in blackList" :key="index">
                            <NeTableCell>{{Number(index) + 1 }}</NeTableCell>
                            <NeTableCell>{{ item.rule_name }}</NeTableCell>
                            <NeTableCell>{{ item.domain }}</NeTableCell>
                            <NeTableCell>{{ item.listname }}</NeTableCell>
                            <NeTableCell>
                                <NeBadge
                                  :text="item.service === 'enable' ? t('common.enabled') : t('common.disabled')"
                                  :kind="item.service === 'enable' ? 'success' : 'warning'"
                                  class="cursor-pointer"
                                  @click="toggleDomainRule(item)"
                                />
                            </NeTableCell>
                            <NeTableCell :data-label="t('common.actions')">
                                <div class="-ml-2.5 flex gap-2 xl:ml-0 xl:justify-end">
                                    <NeButton kind="tertiary" size="lg" :disabled="item.readonly"
                                        @click="openDeleteModal(item)">
                                        <template>
                                            <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4"
                                                aria-hidden="true" />
                                        </template>
                                        {{ t('common.delete') }}
                                    </NeButton>
                                </div>
                            </NeTableCell>
                        </NeTableRow>
                    </NeTableBody>
                </NeTable>

                <NeButton class="justify-end" kind="primary" @click="openKeywordDrawer()">
                    <template #prefix>
            <font-awesome-icon :icon="['fas', 'circle-plus']" class="h-4 w-4" aria-hidden="true" />
          </template>
                    {{ t('standalone.antispam.add_keyword') }}
                </NeButton>
                <!-- Show table if apiresponse has values -->
                <NeTable cardBreakpoint="md" class="mt-2">
                    <NeTableHead>
                        <NeTableHeadCell>#</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.rule_name') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.score') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.filter_type') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('standalone.antispam.keyword') }}</NeTableHeadCell>
                        <NeTableHeadCell>{{ t('common.status') }}</NeTableHeadCell>
                        <NeTableHeadCell></NeTableHeadCell>
                    </NeTableHead>
                    <NeTableBody>
                        <NeTableRow v-for="(item, index) in apiResponse.keyword_filtering" :key="index">
                            <NeTableCell>{{Number(index) + 1 }}</NeTableCell>
                            <NeTableCell>{{ item.rule_name }}</NeTableCell>
                            <NeTableCell>{{ item.score }}</NeTableCell>
                            <NeTableCell>{{ item.listname }}</NeTableCell>
                            <NeTableCell>
                                <!-- Display keywords comma separated -->
                                {{item.words.map((wordObj: any) => wordObj.word).join(', ')}}
                            </NeTableCell>
                            <NeTableCell>
                                <NeBadge
                                  :text="item.service === 'enable' ? t('common.enabled') : t('common.disabled')"
                                  :kind="item.service === 'enable' ? 'success' : 'warning'"
                                  class="cursor-pointer"
                                  @click="toggleKeywordRule(item)"
                                />
                            </NeTableCell>
                            <NeTableCell :data-label="t('common.actions')">
                                <div class="-ml-2.5 flex gap-2 xl:ml-0 xl:justify-end">
                                    <NeButton kind="tertiary" size="lg" :disabled="item.readonly"
                                        @click="openKeywordDeleteModal(item)">
                                        <template>
                                            <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4"
                                                aria-hidden="true" />
                                        </template>
                                        {{ t('common.delete') }}
                                    </NeButton>
                                </div>
                            </NeTableCell>
                        </NeTableRow>
                    </NeTableBody>
                </NeTable>
            </template>
        </div>
    </div>

    <AddRuleDrawer @close="closeModalsAndDrawers"
        @tunnel-added="getLists" :is-shown="showCreateEditDrawer" />

    <RuleDeleteModal :visible="showDeleteModal" :itemToDelete="selectedTunnelName" @close="showDeleteModal = false"
        @tunnel-deleted="getLists" />

    <AddKeyWordDrawer @close="closeKeywordDrawer"
        @tunnel-added="getLists" :is-shown="showKeywordDrawer" />

    <KeywordDeleteModal :visible="showKeywordDeleteModal" :itemToDelete="selectedTunnelKeywordName"
        @close="showKeywordDeleteModal = false" @tunnel-deleted="getLists" />

</template>
