//  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.


import { isStandaloneMode } from '@/lib/config'
import { useSetupWizardStore } from '@/stores/standalone/setupWizard'
import { createRouter, createWebHashHistory } from 'vue-router'

const standaloneRoutes = [
  {
    path: 'wizard',
    name: 'Wizard',
    component: () => import('../views/standalone/wizard/WizardShell.vue')
  },
  {
    path: 'dashboard',
    name: 'Dashboard',
    component: () => import('../views/standalone/StandaloneDashboardView.vue')
  },
  // {
  //   path: 'system/subscription',
  //   name: 'Subscription',
  //   component: () => import('../views/standalone/system/SubscriptionView.vue')
  // },
  {
    path: 'system/systemSettings',
    name: 'SystemSettings',
    component: () => import('../views/standalone/system/SystemSettingsView.vue')
  },
  {
    path: 'system/ssh',
    name: 'SSH',
    component: () => import('../views/standalone/system/SSHView.vue')
  },
  {
    path: 'system/tacc-auth',
    name: 'TaccAuth',
    component: () => import('../views/standalone/system/Tacc.vue')
  },
  {
    path: 'system/sd-controller',
    name: 'SD Controller',
    component: () => import('../views/standalone/system/SDController.vue')
  },
  {
    path: 'system/snmp',
    name: 'SNMP',
    component: () => import('../views/standalone/system/SNMP.vue')
  },
  {
    path: 'system/tr069',
    name: 'TR069',
    component: () => import('../views/standalone/system/TR069.vue')
  },
  {
    path: 'system/icmp-check',
    name: 'ICMP Check',
    component: () => import('../views/standalone/system/ICMPCheck.vue')
  },
  {
    path: 'system/topology',
    name: 'Topology',
    component: () => import('../views/standalone/system/TopologyView.vue')
  },
  {
    path: 'system/schedule',
    name: 'Schedule',
    component: () => import('../views/standalone/system/ScheduleView.vue')
  },
  {
    path: 'system/backup-and-restore',
    name: 'BackupAndRestore',
    component: () => import('../views/standalone/system/BackupAndRestoreView.vue')
  },
  {
    path: 'system/reboot-and-shutdown',
    name: 'RebootAndShutdown',
    component: () => import('../views/standalone/system/RebootAndShutdownView.vue')
  },
  {
    path: 'system/update',
    name: 'Update',
    component: () => import('../views/standalone/system/UpdateView.vue')
  },
  {
    path: 'system/factory_reset',
    name: 'FactoryReset',
    component: () => import('../views/standalone/system/FactoryResetView.vue')
  },
  {
    path: 'system/certificates',
    name: 'Certificates',
    component: () => import('../views/standalone/system/CertificatesView.vue')
  },
  {
    path: 'system/services',
    name: 'Services',
    component: () => import('../views/standalone/system/ServicesView.vue')
  },
  // {
  //   path: 'system/controller',
  //   name: 'Controller',
  //   component: () => import('../views/standalone/system/ControllerView.vue')
  // },
  {
    path: 'network/interfaces-and-devices',
    name: 'Interfaces',
    component: () => import('../views/standalone/network/InterfacesAndDevicesView.vue')
  },
  {
    path: 'policy-engine/rip',
    name: 'RIP',
    component: () => import('../views/standalone/network/RIPView.vue')
  },
  {
    path: 'policy-engine/bgp',
    name: 'BGP',
    component: () => import('../views/standalone/network/BGP.vue')
  },
  {
    path: 'network/dns-dhcp',
    name: 'DNSAndDHCP',
    component: () => import('../views/standalone/network/DnsDhcpView.vue')
  },
  {
    path: 'policy-engine/performance-sla',
    name: 'Performance SLA',
    component: () => import('../views/standalone/network/PerformanceSLAView.vue')
  },
  // {
  //   path: 'policy-engine/advance-qos',
  //   name: 'Advance QoS',
  //   component: () => import('../views/standalone/network/AdvancedQoS.vue')
  // },
  {
    path: 'policy-engine/qosify',
    name: 'QoS (Unified)',
    component: () => import('../views/standalone/network/QosifyView.vue')
  },
  // Legacy QoS — kept for fallback, hidden from menu
  // {
  //   path: 'policy-engine/new-qos',
  //   name: 'QoS (Legacy)',
  //   component: () => import('../views/standalone/network/New-Qos.vue')
  // },
  {
    path: 'ha/ns-ha',
    name: 'High Availability',
    component: () => import('../views/standalone/network/HighAvailability.vue')
  },
  {
    path: 'policy-engine/application-aware-routing',
    name: 'Application Aware Routing',
    component: () => import('../views/standalone/network/ApplicationAwareRoutingView.vue')
  },
  {
    path: 'policy-engine/vrf',
    name: 'VRF',
    component: () => import('../views/standalone/network/VRFView.vue')
  },
  {
    path: 'policy-engine/ospf',
    name: 'OSPF',
    component: () => import('../views/standalone/network/OSPF.vue')
  },
  {
    path: 'security/antivirus',
    name: 'Antivirus',
    component: () => import('../views/standalone/security/AntiVirusView.vue')
  },
  {
    path: 'security/anti-spam',
    name: 'AntiSpam',
    component: () => import('../views/standalone/security/AntiSpam.vue')
  },
  {
    path: 'network/multi-wan',
    name: 'FlowEdge MultiWAN',
    component: () => import('../views/standalone/network/MultiWanView.vue')
  },
  {
    path: 'network/sdwan-fabric',
    name: 'SD-WAN Fabric',
    component: () => import('../views/standalone/network/BondView.vue')
  },
  {
    path: 'network/routes',
    name: 'Static Routes',
    component: () => import('../views/standalone/network/RoutesView.vue')
  },
  // {
  //   path: 'network/hotspot',
  //   name: 'Hotspot',
  //   component: () => import('../views/standalone/network/HotspotView.vue')
  // },
  {
    path: 'network/reverse-proxy',
    name: 'ReverseProxy',
    component: () => import('../views/standalone/network/ReverseProxyView.vue')
  },
  {
    path: 'network/dynamic-dns',
    name: 'DynamicDNS',
    component: () => import('../views/standalone/network/DynamicDnsView.vue')
  },
  // {
  //   path: 'network/packet-capture',
  //   name: 'PacketCapture',
  //   component: () => import('../views/standalone/network/PacketCaptureView.vue')
  // },
  // {
  //   path: 'policy-engine/qos',
  //   name: 'Qos',
  //   component: () => import('../views/standalone/network/QoSView.vue')
  // },
  {
    path: 'users-objects/objects',
    name: 'Objects',
    component: () => import('../views/standalone/users_objects/ObjectsView.vue')
  },
  {
    path: 'firewall/zones-and-policies',
    name: 'ZonesAndPolicies',
    component: () => import('../views/standalone/firewall/ZonesAndPolicies.vue')
  },
  {
    path: 'firewall/port-forward',
    name: 'PortForward',
    component: () => import('../views/standalone/firewall/PortForward.vue')
  },
  {
    path: 'firewall/nat',
    name: 'Nat',
    component: () => import('../views/standalone/firewall/NatView.vue')
  },
  {
    path: 'firewall/rules',
    name: 'FirewallRules',
    component: () => import('../views/standalone/firewall/FirewallRulesView.vue')
  },
  {
    path: 'firewall/conntrack',
    name: 'Conntrack',
    component: () => import('../views/standalone/firewall/ConntrackView.vue')
  },
  // {
  //   path: 'security/flashstart',
  //   name: 'FlashStart',
  //   component: () => import('../views/standalone/security/FlashStartView.vue')
  // },
  {
    path: 'security/dpi',
    name: 'DPI Engine',
    component: () => import('../views/standalone/security/DpiFilterView.vue')
  },
  {
    path: 'security/threat-shield-ip',
    name: 'Instashield IP',
    component: () => import('../views/standalone/security/ThreatShieldView.vue')
  },
  {
    path: 'security/threat-shield-dns',
    name: 'Instashield DNS',
    component: () => import('../views/standalone/security/ThreatShieldDnsView.vue')
  },
  {
    path: 'system/storage',
    name: 'Storage',
    component: () => import('../views/standalone/system/StorageView.vue')
  },
  {
    path: 'vpn/openvpn-rw',
    name: 'OpenVPNRoadWarrior',
    component: () => import('../views/standalone/vpn/OpenvpnRoadWarriorView.vue')
  },
  {
    path: 'vpn/openvpn-tunnel',
    name: 'OpenVPNTunnel',
    component: () => import('../views/standalone/vpn/OpenvpnTunnelView.vue')
  },
  // {
  //   path: 'vpn/wireguard-rw',
  //   name: 'WireGuardRoadWarrior',
  //   component: () => import('../views/standalone/vpn/WireGuardRoadWarriorView.vue')
  // },
  // {
  //   path: 'vpn/ipsec-tunnel',
  //   name: 'IPsecTunnel',
  //   component: () => import('../views/standalone/vpn/IPsecTunnelView.vue')
  // },
  {
    path: 'vpn/wireguard-tunnel',
    name: 'WireguardTunnel',
    component: () => import('../views/standalone/vpn/WireguardTunnelView.vue')
  },
  {
    path: 'vpn/l2tp',
    name: 'L2TP',
    component: () => import('../views/standalone/vpn/L2TP.vue')
  },
  {
    path: 'vpn/gre',
    name: 'GRE',
    component: () => import('../views/standalone/vpn/GREView.vue')
  },
  {
    path: 'ha/vrrp',
    name: 'VRRP',
    component: () => import('../views/standalone/vpn/VRRPView.vue')
  },
  {
    path: 'vpn/zero-tier',
    name: 'ZeroTier',
    component: () => import('../views/standalone/vpn/ZeroTier.vue')
  },
  {
    path: 'vpn/vxlan',
    name: 'VXLAN',
    component: () => import('../views/standalone/vpn/VXLANView.vue')
  },
  //  {
  //   path: 'vpn/new-ipsec-tunnel',
  //   name: 'New IPsecTunnel',
  //   component: () => import('../views/standalone/vpn/NewIPsecTunnelView.vue')
  // },
  {
    path: 'vpn/IPSEC',
    name: 'IPSEC',
    component: () => import('../views/standalone/vpn/IPSEC.vue')
  },
  //   {
  //   path: 'vpn/new-wire-guard',
  //   name: 'New WireGuard Tunnel',
  //   component: () => import('../views/standalone/vpn/NewWireguardTunnelView.vue')
  // },
  {
    path: 'users-objects/users-database',
    name: 'UsersDatabase',
    component: () => import('../views/standalone/users_objects/UsersDatabaseView.vue')
  },
  {
    path: 'logs/:view?',
    name: 'Logs',
    component: () => import('../views/standalone/logs/LogsView.vue'),
    props: true
  },
  {
    path: 'monitoring/real-time-monitoring',
    name: 'RealTimeMonitoring',
    component: () => import('../views/standalone/monitoring/RealTimeMonitoringView.vue')
  },
  // {
  //   path: 'monitoring/netify-informatics',
  //   name: 'NetifyInformatics',
  //   component: () => import('../views/standalone/monitoring/NetifyInformaticsView.vue')
  // },
  {
    path: 'monitoring/ping-latency-monitor',
    name: 'PingLatencyMonitor',
    component: () => import('../views/standalone/monitoring/PingLatencyMonitorView.vue')
  },
  {
    path: 'monitoring/ping-traceroute',
    name: 'Ping and Traceroute',
    component: () => import('../views/standalone/monitoring/PingTracerouteMonitoring.vue')
  },
  {
    path: 'account',
    name: 'Account',
    component: () => import('../views/standalone/AccountView.vue')
  },
  {
    path: 'security/ips',
    name: 'IPS Engine',
    component: () => import('../views/standalone/security/IpsView.vue')
  },
  {
    path: 'security/gateway',
    name: 'SSL Inspection',
    component: () => import('../views/standalone/security/GatewayView.vue')
  },
  {
    path: 'security/web-filter',
    name: 'Web Filter',
    component: () => import('../views/standalone/security/WebFilterView.vue')
  },
  {
    path: 'security/profiles',
    name: 'Security Profiles',
    component: () => import('../views/standalone/security/SecurityProfileView.vue')
  },
  {
    path: 'security/policies',
    name: 'Security Policies',
    component: () => import('../views/standalone/security/SecurityPolicyView.vue')
  },
  {
    path: 'security/analytics',
    name: 'Security Analytics',
    component: () => import('../views/standalone/security/SecurityAnalyticsView.vue')
  },
  {
    path: 'security/rating',
    name: 'Security Rating',
    component: () => import('../views/standalone/security/SecurityRatingView.vue')
  }
]

function getStandaloneRoutes() {
  return standaloneRoutes.map((route) => {
    return {
      path: '/standalone/' + route.path,
      name: 'Standalone' + route.name,
      component: route.component
    }
  })
}

function getControllerManageRoutes() {
  return standaloneRoutes.map((route) => {
    return {
      path: route.path,
      name: 'ControllerManage' + route.name,
      component: route.component
    }
  })
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      redirect: isStandaloneMode() ? '/standalone' : '/controller'
    },
    // standalone
    {
      path: '/standalone',
      redirect: '/standalone/dashboard'
    },
    ...getStandaloneRoutes(),
    // controller
    {
      path: '/controller',
      redirect: '/controller/units'
    },
    {
      path: '/controller/units',
      name: 'Units',
      component: () => import('../views/controller/UnitManagerView.vue')
    },
    {
      path: '/controller/account',
      name: 'ControllerAccount',
      component: () => import('../views/controller/AccountView.vue')
    },
    {
      path: '/controller/users',
      name: 'ControllerUsers',
      component: () => import('../views/controller/UsersView.vue')
    },
    {
      path: '/controller/manage/:unitId',
      redirect: () => {
        return 'dashboard'
      }
    },
    {
      path: '/controller/manage/:unitId',
      name: 'ControllerManage',
      component: () => import('../StandaloneApp.vue'),
      children: getControllerManageRoutes()
    },
    {
      path: '/controller/unit-terminal',
      name: 'ControllerUnitTerminal',
      component: () => import('../views/controller/UnitTerminalView.vue')
    },
    {
      path: '/controller/unit-groups',
      name: 'ControllerUnitGroups',
      component: () => import('../views/controller/UnitGroupsView.vue')
    }
  ]
})

// redirect to wizard page if not completed
router.beforeEach(async (to) => {
  if (!isStandaloneMode()) {
    // do not check wizard in controller mode
    return true
  }
  const setupWizardStore = useSetupWizardStore()

  if (setupWizardStore.isComplete) {
    if (to.name === 'StandaloneWizard') {
      // cannot access wizard page since it's already completed
      return { name: 'StandaloneDashboard' }
    }
  } else {
    // setup wizard not completed
    if (to.name !== 'StandaloneWizard') {
      return { name: 'StandaloneWizard' }
    }
  }
})

export default router
