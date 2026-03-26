<script lang="ts" setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
    NeHeading,
    NeTabs,
    NeButton,
    NeInlineNotification
} from '@nethesis/vue-components'
import { useTabs } from '@/composables/useTabs'
import { useNotificationsStore } from '@/stores/notifications'
import Program_setting from '@/components/standalone/anti_spam/program_setting.vue'
import Rule_setting from '@/components/standalone/anti_spam/rule_setting.vue'
import Stats_tab from '@/components/standalone/anti_spam/stats_tab.vue'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()
const downloadingCert = ref(false)

const { tabs, selectedTab } = useTabs([
    {
        name: 'program-setting',
        label: t('Program Setting')
    },
    {
        name: 'rule-setting',
        label: t('Rule Setting')
    },
    {
        name: 'statistics',
        label: t('Statistics')
    },
])

const saveRule = async () => {
    downloadingCert.value = true
    const serverIP = window.location.hostname
    const fileUrl = `${window.location.protocol}//${serverIP}/files/server.crt`

    try {
        const response = await fetch(fileUrl)
        if (!response.ok) {
            throw new Error(`Certificate file not available (HTTP ${response.status})`)
        }
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = 'server.crt'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err: any) {
        notificationsStore.createNotification({
            title: 'Certificate download failed',
            description: err?.message || 'The certificate file is not available on the server. Please ensure Anti Spam service is configured and running.',
            kind: 'error'
        })
    } finally {
        downloadingCert.value = false
    }
}

</script>
<template>
    <div>
        <div class="flex flex-col justify-between gap-6 mb-3 md:flex-row md:items-center">
            <NeHeading tag="h3">
                {{ t('Anti Spam') }}
            </NeHeading>
            <!-- Download Button -->

            <NeButton kind="secondary" :disabled="downloadingCert" :loading="downloadingCert" @click.prevent="saveRule">
                Download Certificate
            </NeButton>

        </div>
        <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
            {{ t('Configure Anti Spam settings, including server connection details, user credentials, and manage') }}
        </p>
        <NeTabs :tabs="tabs" :selected="selectedTab" :srTabsLabel="t('ne_tabs.tabs')"
            :srSelectTabLabel="t('ne_tabs.select_a_tab')" @selectTab="selectedTab = $event" class="mb-8" />
        <Program_setting v-if="selectedTab == 'program-setting'" />
        <Rule_setting v-else-if="selectedTab == 'rule-setting'" />
        <Stats_tab v-else-if="selectedTab == 'statistics'" />
    </div>
</template>
