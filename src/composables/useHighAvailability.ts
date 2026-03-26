//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// Composable wrapping all ns.ha RPCD calls

import { ubusCall } from '@/lib/standalone/ubus'
import type {
  HaStatus,
  ValidateRequirementsParams,
  CheckRemoteParams,
  InitLocalParams,
  InitRemoteParams,
  AddWanInterfaceParams,
  AddLanInterfaceParams,
  RemoveInterfaceParams,
  AddAliasParams,
  RemoveAliasParams,
  ResetParams,
  UpgradeRemoteParams,
  ValidationResult,
  InitLocalResult,
  HaInterface,
  HaAlias
} from '@/types/highAvailability'

const HA_SERVICE = 'ns.ha'

async function getStatus(): Promise<HaStatus> {
  const response = await ubusCall(HA_SERVICE, 'status', {})
  return response.data as HaStatus
}

async function validateRequirements(params: ValidateRequirementsParams): Promise<ValidationResult> {
  const response = await ubusCall(HA_SERVICE, 'validate-requirements', params)
  return response.data as ValidationResult
}

async function checkRemote(params: CheckRemoteParams): Promise<ValidationResult> {
  const response = await ubusCall(HA_SERVICE, 'check-remote', params)
  return response.data as ValidationResult
}

async function initLocal(params: InitLocalParams): Promise<InitLocalResult> {
  const response = await ubusCall(HA_SERVICE, 'init-local', params)
  return response.data as InitLocalResult
}

async function initRemote(params: InitRemoteParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'init-remote', params)
}

async function addWanInterface(params: AddWanInterfaceParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'add-wan-interface', params)
}

async function addLanInterface(params: AddLanInterfaceParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'add-lan-interface', params)
}

async function removeInterface(params: RemoveInterfaceParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'remove-interface', params)
}

async function addAlias(params: AddAliasParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'add-alias', params)
}

async function removeAlias(params: RemoveAliasParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'remove-alias', params)
}

async function listInterfaces(): Promise<HaInterface[]> {
  const response = await ubusCall(HA_SERVICE, 'list-interfaces', {})
  return response.data as HaInterface[]
}

async function listAliases(): Promise<HaAlias[]> {
  const response = await ubusCall(HA_SERVICE, 'list-aliases', {})
  return response.data as HaAlias[]
}

async function reset(params: ResetParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'reset', params)
}

async function upgradeRemote(params: UpgradeRemoteParams): Promise<void> {
  await ubusCall(HA_SERVICE, 'upgrade-remote', params)
}

async function importNetworkConfig(configs: unknown[]): Promise<void> {
  await ubusCall(HA_SERVICE, 'import-network-config', configs)
}

export function useHighAvailability() {
  return {
    getStatus,
    validateRequirements,
    checkRemote,
    initLocal,
    initRemote,
    addWanInterface,
    addLanInterface,
    removeInterface,
    addAlias,
    removeAlias,
    listInterfaces,
    listAliases,
    reset,
    upgradeRemote,
    importNetworkConfig
  }
}
