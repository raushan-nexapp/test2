<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import { getStandaloneRoutePrefix } from '@/lib/router'
import { useLoginStore } from '@/stores/standalone/standaloneLogin'
import { getPreference, savePreference } from '@nethesis/vue-components'
import { isEmpty } from 'lodash-es'
import { onMounted, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

interface MenuItem {
  name: string
  to: string
  icon?: string
  children?: MenuItem[]
  groupLabel?: string
  subChildren?: MenuItem[]
}

const { t } = useI18n()
const route = useRoute()
const loginStore = useLoginStore()

const menuExpanded: any = ref({
  system: false,
  network: false,
  'users-objects': false,
  firewall: false,
  security: false,
  vpn: false,
  monitoring: false,
  logs: false
})

// Sub-group expand state for nested collapsible sections (e.g., Log & Reports > Traffic)
const subGroupExpanded: any = ref({})

function toggleSubGroup(key: string) {
  subGroupExpanded.value[key] = !subGroupExpanded.value[key]
}

function isSubGroupActive(child: MenuItem): boolean {
  if (!child.subChildren) return false
  return child.subChildren.some((sc) => isCurrentRoute(sc.to))
}

const navigation: Ref<MenuItem[]> = ref([
  { name: 'standalone.dashboard.title', to: 'dashboard', icon: 'house' },
  {
    name: 'standalone.monitoring.title',
    to: 'monitoring',
    icon: 'chart-line',
    children: [
      {
        name: 'standalone.real_time_monitor.title',
        to: 'monitoring/real-time-monitoring'
      },
      // {
      //   name: 'standalone.netify_informatics.title',
      //   to: 'monitoring/netify-informatics'
      // },
      {
        name: 'standalone.ping_latency_monitor.title',
        to: 'monitoring/ping-latency-monitor'
      },
      {
        name: 'Network Diagnostics',
        to: 'monitoring/ping-traceroute'
      }
    ]
  },
  {
    name: 'standalone.system.title',
    icon: 'server',
    to: 'system',
    children: [
      // { name: 'standalone.subscription.title', to: 'system/subscription' },
      {
        name: 'standalone.system_settings.title',
        to: 'system/systemSettings'
      },
      { name: 'standalone.ssh.title', to: 'system/ssh' },
      {
        name: "Tacc Auth",
        to: "system/tacc-auth",
      },
      {
        name: "SD Controller",
        to: "system/sd-controller",
      },
      {
        name: "SNMP",
        to: "system/snmp",
      },
      {
        name: "TR069",
        to: "system/tr069",
      },
      {
        name: "ICMP Check",
        to: "system/icmp-check",
      },
      {
        name: "Topology",
        to: "system/topology",
      },
      {
        name: "Schedule",
        to: "system/schedule",
      },
      {
        name: 'standalone.backup_and_restore.title',
        to: 'system/backup-and-restore'
      },
      {
        name: 'standalone.reboot_and_shutdown.title',
        to: 'system/reboot-and-shutdown'
      },
      {
        name: 'standalone.update.title',
        to: 'system/update'
      },
      {
        name: 'standalone.storage.title',
        to: 'system/storage'
      },
      {
        name: 'standalone.factory_reset.title',
        to: 'system/factory_reset'
      },
      {
        name: 'standalone.certificates.title',
        to: 'system/certificates'
      },
      {
        name: 'standalone.services.title',
        to: 'system/services'
      },
      // {
      //   name: 'standalone.controller.title',
      //   to: 'system/controller'
      // }
    ]
  },
  {
    name: 'standalone.network.title',
    to: 'network',
    icon: 'network-wired',
    children: [
      {
        name: 'standalone.interfaces_and_devices.title',
        to: 'network/interfaces-and-devices'
      },
      {
        name: 'standalone.dns_dhcp.title',
        to: 'network/dns-dhcp'
      },
      {
        name: 'Static Routes',
        to: 'network/routes'
      },
      {
        name: 'FlowEdge MultiWAN',
        to: 'network/multi-wan'
      },
      {
        name: 'SD-WAN Fabric',
        to: 'network/sdwan-fabric'
      },
      // {
      //   name: 'standalone.hotspot.title',
      //   to: 'network/hotspot'
      // },
      {
        name: 'standalone.reverse_proxy.title',
        to: 'network/reverse-proxy'
      },
      {
        name: 'Dynamic DNS',
        to: 'network/dynamic-dns'
      },
      // {
      //   name: 'standalone.packet_capture.title',
      //   to: 'network/packet-capture'
      // },
      // {
      //   name: 'standalone.qos.title_short',
      //   to: 'network/qos'
      // },
      // {
      //   name: 'RIP',
      //   to: 'network/rip'
      // },
      // {
      //   name: "BGP",
      //   to: "network/bgp",
      // },
      // {
      //   name: "Performance SLA",
      //   to: "network/performance-sla",
      // },
      // {
      //   name: "Advance QoS",
      //   to: "network/advance-qos",
      // },
      //  {
      //   name: "High Availability",
      //   to: "network/ns-ha",
      // },
      // {
      //   name: "Application Aware Routing",
      //   to: "network/application-aware-routing",
      // },
      // {
      //   name: "VRF",
      //   to: "network/vrf",
      // },
      // {
      //   name: "OSPF",
      //   to: "network/ospf",
      // },
    ]
  },
  {
    name: 'High Availability',
    to: 'ha',
    icon: 'server',
    children: [
      {
        name: 'High Availability',
        to: 'ha/ns-ha'
      },
      {
        name: "VRRP",
        to: "ha/vrrp",
      },
    ]
  },
  {
    name: 'Policy Engine',
    to: 'policy-engine',
    icon: 'globe',
    children: [
      {
        name: "Adaptive QoS",
        to: "policy-engine/qosify",
      },
      //  {
      //   name: "Advance QoS",
      //   to: "policy-engine/advance-qos",
      // },
      // {
      //   name: "QoS",
      //   to: "policy-engine/qos",
      // },
      {
        name: 'RIP',
        to: 'policy-engine/rip'
      },
      {
        name: 'BGP',
        to: 'policy-engine/bgp'
      },
      {
        name: 'OSPF',
        to: 'policy-engine/ospf'
      },
      {
        name: 'VRF',
        to: 'policy-engine/vrf'
      },
      {
        name: 'Performance SLA',
        to: 'policy-engine/performance-sla'
      },
      {
        name: 'Application Aware Routing',
        to: 'policy-engine/application-aware-routing'
      },
    ]
  },
  {
    name: 'standalone.user_objects.title',
    to: 'users-objects',
    icon: 'user-group',
    children: [
      {
        name: 'standalone.users_database.title',
        to: 'users-objects/users-database'
      },
      {
        name: 'standalone.objects.title',
        to: 'users-objects/objects'
      }
    ]
  },
  {
    name: 'standalone.firewall.title',
    to: 'firewall',
    icon: 'block-brick-fire',
    children: [
      {
        name: 'standalone.port_forward.title',
        to: 'firewall/port-forward'
      },
      {
        name: 'standalone.nat.title',
        to: 'firewall/nat'
      },
      {
        name: 'standalone.firewall_rules.short_title',
        to: 'firewall/rules'
      },
      {
        name: 'standalone.conntrack.short_title',
        to: 'firewall/conntrack'
      },
      {
        name: 'standalone.zones_and_policies.title',
        to: 'firewall/zones-and-policies'
      }
    ]
  },
  {
    name: 'standalone.security.title',
    to: 'security',
    icon: 'shield-halved',
    children: [
      {
        name: 'Instashield IP',
        to: 'security/threat-shield-ip'
      },
      {
        name: 'Instashield DNS',
        to: 'security/threat-shield-dns'
      },
      // {
      //   name: 'standalone.flashstart.title',
      //   to: 'security/flashstart'
      // },
      {
        name: 'DPI Engine',
        to: 'security/dpi'
      },
      {
        name: 'IPS Engine',
        to: 'security/ips'
      },
      {
        name: "Antivirus",
        to: "security/antivirus",
      },
      {
        name: "AntiSpam",
        to: "security/anti-spam",
      },
      {
        name: "SSL Inspection",
        to: "security/gateway",
      },
    ],
    expanded: false
  },
  {
    name: 'standalone.vpn.title',
    to: 'vpn',
    icon: 'globe',
    children: [
      {
        name: 'standalone.openvpn_rw.title',
        to: 'vpn/openvpn-rw'
      },
      {
        name: 'standalone.openvpn_tunnel.title',
        to: 'vpn/openvpn-tunnel'
      },
      // {
      //   name: 'WireGuardRoadWarrior',
      //   to: 'vpn/wireguard-rw'
      // },
      // {
      //   name: 'standalone.ipsec_tunnel.title',
      //   to: 'vpn/ipsec-tunnel'
      // },
      {
        name: 'standalone.wireguard_tunnel.title',
        to: 'vpn/wireguard-tunnel'
      },
      {
        name: "L2TP",
        to: "vpn/l2tp",
      },
      {
        name: "GRE",
        to: "vpn/gre",
      },
      //  {
      //   name: "VRRP",
      //   to: "vpn/vrrp",
      // },
      {
        name: "ZeroTier",
        to: "vpn/zero-tier",
      },
      {
        name: "VXLAN",
        to: "vpn/vxlan",
      },
      // {
      //   name: "old design IPsecTunnel",
      //   to: "vpn/new-ipsec-tunnel",
      // },
      {
        name: "IPSEC",
        to: "vpn/IPSEC",
      },
      //    {
      //   name: "New WireGuard Tunnel",
      //   to: "vpn/new-wire-guard",
      // },
    ]
  },
  {
    name: 'standalone.event_logs.sidebar.log_and_reports',
    to: 'logs',
    icon: 'chart-pie',
    children: [
      { name: 'standalone.event_logs.dashboard.title', to: 'logs/dashboard' },
      { name: 'standalone.event_logs.all_events', to: 'logs/all-events' },
      {
        name: 'standalone.event_logs.sidebar.traffic',
        to: 'logs-traffic',
        subChildren: [
          { name: 'standalone.event_logs.categories.traffic_forward', to: 'logs/forward-traffic' },
          { name: 'standalone.event_logs.categories.traffic_local', to: 'logs/local-traffic' }
        ]
      },
      {
        name: 'standalone.event_logs.sidebar.events',
        to: 'logs-events',
        subChildren: [
          { name: 'standalone.event_logs.categories.events_system', to: 'logs/system-events' },
          { name: 'standalone.event_logs.categories.events_admin', to: 'logs/admin-events' }
        ]
      },
      {
        name: 'standalone.event_logs.sidebar.security',
        to: 'logs-security',
        subChildren: [
          { name: 'standalone.event_logs.categories.security_ips', to: 'logs/intrusion-prevention' },
          { name: 'standalone.event_logs.categories.security_malware', to: 'logs/malware-protection' },
          { name: 'standalone.event_logs.categories.security_webfilter', to: 'logs/web-filter' },
          { name: 'standalone.event_logs.categories.security_appcontrol', to: 'logs/app-control' }
        ]
      },
      { name: 'standalone.event_logs.categories.dns_query', to: 'logs/dns-query' },
      { name: 'standalone.event_logs.reports.traffic_title', to: 'logs/traffic-report' },
      { name: 'standalone.event_logs.reports.security_title', to: 'logs/security-report' },
      { name: 'standalone.event_logs.sdwan_agent', to: 'logs/sdwan-agent' },
      { name: 'standalone.event_logs.settings.title', to: 'logs/settings' }
    ]
  }
])

onMounted(() => {
  // wait for route.path
  setTimeout(() => {
    loadMenuItemsExpanded()
  }, 500)
})

function isCurrentRoute(itemPath: string) {
  return route.path.includes(itemPath)
}

function toggleExpand(menuItem: MenuItem) {
  const newValue = !menuExpanded.value[menuItem.to]
  menuExpanded.value[menuItem.to] = newValue
  const username = loginStore.username || 'root'
  savePreference(`${menuItem.to}MenuExpanded`, newValue, username)
}

function loadMenuItemsExpanded() {
  const username = loginStore.username || 'root'

  for (const menuName of Object.keys(menuExpanded.value)) {
    const isMenuExpanded = getPreference(`${menuName}MenuExpanded`, username)

    if (isMenuExpanded || isCurrentRoute(menuName)) {
      menuExpanded.value[menuName] = true
    }
  }

  // Auto-expand sub-groups if any of their children are active
  for (const item of navigation.value) {
    if (item.children) {
      for (const child of item.children) {
        if (child.subChildren && isSubGroupActive(child)) {
          subGroupExpanded.value[child.to] = true
        }
      }
    }
  }
}
</script>

<template>
  <li v-for="item in navigation" :key="item.name">
    <!-- simple link -->
    <template v-if="isEmpty(item.children)">
      <router-link :to="`${getStandaloneRoutePrefix()}/${item.to}`" :class="[
        isCurrentRoute(item.to)
          ? 'border-l-4 border-primary-700 bg-gray-100 text-gray-900 dark:border-primary-500 dark:bg-gray-800 dark:text-gray-50'
          : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-50',
        'group flex cursor-pointer items-center gap-x-3 rounded-md px-3 py-2 text-sm leading-6 font-semibold hover:bg-gray-100 dark:hover:bg-gray-800'
      ]">
        <font-awesome-icon :icon="[isCurrentRoute(item.to) ? 'fas' : 'fal', item.icon]" class="h-6 w-8 shrink-0"
          aria-hidden="true" />
        {{ t(item.name) }}
      </router-link>
    </template>
    <!-- open submenu -->
    <template v-else>
      <a :class="[
        isCurrentRoute(item.to)
          ? 'text-gray-900 dark:text-gray-50'
          : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-50',
        'group flex cursor-pointer items-center justify-between rounded-md px-3 py-2 text-sm leading-6 font-semibold hover:bg-gray-100 dark:hover:bg-gray-800'
      ]" @click="toggleExpand(item)">
        <div class="flex items-center gap-x-3">
          <font-awesome-icon :icon="[isCurrentRoute(item.to) ? 'fas' : 'fal', item.icon]" class="h-6 w-8 shrink-0"
            aria-hidden="true" />
          <span>
            {{ t(item.name) }}
          </span>
        </div>
        <font-awesome-icon :icon="['fas', menuExpanded[item.to] ? 'chevron-up' : 'chevron-down']"
          class="ml-2 h-3 w-3 shrink-0" aria-hidden="true" />
      </a>
      <Transition name="slide-down">
        <ul v-show="menuExpanded[item.to]" role="list" class="mt-2 space-y-0.5">
          <li v-for="child in item.children" :key="child.name">
            <p
              v-if="child.groupLabel"
              class="ml-8 mt-3 mb-0.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
            >
              {{ t(child.groupLabel) }}
            </p>
            <!-- Collapsible sub-group (e.g., Traffic, Events, Security) -->
            <template v-if="child.subChildren && child.subChildren.length">
              <div class="ml-10">
                <a
                  :class="[
                    isSubGroupActive(child)
                      ? 'text-gray-900 dark:text-gray-50'
                      : 'text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-50',
                    'group flex cursor-pointer items-center justify-between rounded-md pl-4 pr-3 py-1 text-[13px] leading-6 font-normal hover:bg-gray-50 dark:hover:bg-gray-800'
                  ]"
                  @click="toggleSubGroup(child.to)"
                >
                  <span>{{ t(child.name) }}</span>
                  <font-awesome-icon
                    :icon="['fas', subGroupExpanded[child.to] ? 'chevron-up' : 'chevron-down']"
                    class="ml-2 h-2.5 w-2.5 shrink-0 text-gray-400"
                    aria-hidden="true"
                  />
                </a>
                <Transition name="slide-down">
                  <ul v-show="subGroupExpanded[child.to]" role="list" class="space-y-0.5">
                    <li v-for="subChild in child.subChildren" :key="subChild.name">
                      <div class="ml-4">
                        <router-link :to="`${getStandaloneRoutePrefix()}/${subChild.to}`" :class="[
                          isCurrentRoute(subChild.to)
                            ? 'border-l-2 border-primary-700 bg-gray-50 text-gray-900 dark:border-primary-500 dark:bg-gray-800 dark:text-gray-50'
                            : 'text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-50',
                          'group flex cursor-pointer items-center rounded-md pl-4 pr-3 py-1 text-[13px] leading-6 font-normal hover:bg-gray-50 dark:hover:bg-gray-800'
                        ]">
                          {{ t(subChild.name) }}
                        </router-link>
                      </div>
                    </li>
                  </ul>
                </Transition>
              </div>
            </template>
            <!-- Simple link (no sub-children) -->
            <template v-else>
              <div class="ml-10">
                <router-link :to="`${getStandaloneRoutePrefix()}/${child.to}`" :class="[
                  isCurrentRoute(child.to)
                    ? 'border-l-2 border-primary-700 bg-gray-50 text-gray-900 dark:border-primary-500 dark:bg-gray-800 dark:text-gray-50'
                    : 'text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-gray-50',
                  'group flex cursor-pointer items-center rounded-md pl-4 pr-3 py-1 text-[13px] leading-6 font-normal hover:bg-gray-50 dark:hover:bg-gray-800'
                ]">
                  {{ t(child.name) }}
                </router-link>
              </div>
            </template>
          </li>
        </ul>
      </Transition>
    </template>
  </li>
</template>
