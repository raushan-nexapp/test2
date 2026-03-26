<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { defineAsyncComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import {
    NeHeading,
    NeTabs,
} from '@nethesis/vue-components'
import { useTabs } from '@/composables/useTabs'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import Ping from '../Ping.vue'
import Traceroot from '../Traceroute.vue'
import Speedtest from '../Speedtest.vue'
import Iperf3 from '../Iperf3.vue'
import DnsLookup from '../DnsLookup.vue'
import Mtr from '../Mtr.vue'
import TcpTest from '../TcpTest.vue'
import WakeOnLan from '../WakeOnLan.vue'

const PacketCaptureContent = defineAsyncComponent(
    () => import('../network/PacketCaptureView.vue')
)

const { t } = useI18n()

const { tabs, selectedTab } = useTabs([
    {
        name: 'ping',
        label: t('standalone.ping_traceroute.ping_title')
    },
    {
        name: 'trace-route',
        label: t('standalone.ping_traceroute.trace_root_title')
    },
    {
        name: 'speed-test',
        label: t('Speed Test')
    },
    {
        name: 'throughput-test',
        label: t('Throughput Test')
    },
    {
        name: 'dns-lookup',
        label: t('DNS Lookup')
    },
    {
        name: 'mtr',
        label: t('MTR')
    },
    {
        name: 'tcp-test',
        label: t('Port Test')
    },
    {
        name: 'wake-on-lan',
        label: t('Wake-on-LAN')
    },
    {
        name: 'packet-capture',
        label: t('standalone.packet_capture.title')
    },
])

</script>
<template>
    <div>
        <NeHeading tag="h3" class="mb-2">
            <FontAwesomeIcon :icon="['fas', 'network-wired']" class="mr-2 h-5 w-5" aria-hidden="true" />
            {{ t('standalone.ping_traceroute.title') }}
        </NeHeading>
        <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
            Network diagnostics toolkit — ping, traceroute, speed test, throughput test, DNS lookup, MTR path analysis, port test, Wake-on-LAN, and packet capture.
        </p>
        <NeTabs :tabs="tabs" :selected="selectedTab" :srTabsLabel="t('ne_tabs.tabs')"
            :srSelectTabLabel="t('ne_tabs.select_a_tab')" @selectTab="selectedTab = $event" class="mb-8" />
        <Ping v-if="selectedTab == 'ping'" />
        <Traceroot v-else-if="selectedTab == 'trace-route'" />
        <Speedtest v-else-if="selectedTab == 'speed-test'" />
        <Iperf3 v-else-if="selectedTab == 'throughput-test'" />
        <DnsLookup v-else-if="selectedTab == 'dns-lookup'" />
        <Mtr v-else-if="selectedTab == 'mtr'" />
        <TcpTest v-else-if="selectedTab == 'tcp-test'" />
        <WakeOnLan v-else-if="selectedTab == 'wake-on-lan'" />
        <PacketCaptureContent v-else-if="selectedTab == 'packet-capture'" />
    </div>
</template>
