/*
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
*/

import { ubusCall } from '@/lib/standalone/ubus'
import type {
  QosifyInterface,
  QosifyRule,
  QosifyRuleType,
  QosifyClass,
  QosifyStatsResponse,
  QosifyDefaults
} from '@/types/qosify'

/**
 * Composable for Adaptive QoS (qosify) management via ns.qos RPCD.
 * 13 methods: 2 service + 5 interface CRUD + 3 rule management + 3 read-only.
 */
export function useQosify() {
  // ── Service management ──

  const getServiceStatus = () =>
    ubusCall('ns.qos', 'get-service-status').then(
      (res: any) => res.data as { enabled: boolean; running: boolean }
    )

  const setServiceEnabled = (enabled: boolean) =>
    ubusCall('ns.qos', 'set-service-enabled', { enabled })

  // ── Interface management (upstream) ──

  const listInterfaces = () =>
    ubusCall('ns.qos', 'list').then((res: any) => res.data as { rules: QosifyInterface[] })

  const addInterface = (data: {
    interface: string
    disabled: boolean
    upload: number
    download: number
  }) => ubusCall('ns.qos', 'add', data)

  const editInterface = (data: {
    interface: string
    disabled: boolean
    upload: number
    download: number
  }) => ubusCall('ns.qos', 'edit', data)

  const deleteInterface = (iface: string) =>
    ubusCall('ns.qos', 'delete', { interface: iface })

  const setInterfaceStatus = (iface: string, disabled: boolean) =>
    ubusCall('ns.qos', 'set-status', { interface: iface, disabled })

  // ── Classification rules (new) ──

  const listRules = () =>
    ubusCall('ns.qos', 'list-rules').then((res: any) => res.data as { rules: QosifyRule[]; error?: string })

  const addRule = (data: { type: QosifyRuleType; match: string; dscp: string }) =>
    ubusCall('ns.qos', 'add-rule', data)

  const removeRule = (data: { type: QosifyRuleType; match: string }) =>
    ubusCall('ns.qos', 'remove-rule', data)

  // ── Classes, stats, defaults (new) ──

  const listClasses = () =>
    ubusCall('ns.qos', 'list-classes').then((res: any) => res.data as { classes: QosifyClass[] })

  const getStats = () =>
    ubusCall('ns.qos', 'get-stats').then((res: any) => res.data as QosifyStatsResponse)

  const getDefaults = () =>
    ubusCall('ns.qos', 'get-defaults').then((res: any) => res.data as QosifyDefaults)

  return {
    // Service
    getServiceStatus,
    setServiceEnabled,
    // Interface CRUD
    listInterfaces,
    addInterface,
    editInterface,
    deleteInterface,
    setInterfaceStatus,
    // Rules
    listRules,
    addRule,
    removeRule,
    // Read-only
    listClasses,
    getStats,
    getDefaults
  }
}
