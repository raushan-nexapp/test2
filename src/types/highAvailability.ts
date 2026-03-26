//  Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

// TypeScript types for NS-HA (High Availability)

// ===== Status Types =====

export interface HaStatus {
  state: string
  role: string
  status: string
  last_sync_status: string
  last_sync_time: string
}

// ===== Request Types =====

export interface ValidateRequirementsParams {
  role: string
  lan_interface: string
  wan_interface: string
}

export interface CheckRemoteParams {
  backup_node_ip: string
  ssh_password: string
  lan_interface: string
  wan_interface: string
}

export interface InitLocalParams {
  role: string
  primary_node_ip: string
  backup_node_ip: string
  virtual_ip: string
  pubkey?: string
  password?: string
}

export interface InitRemoteParams {
  ssh_password: string
}

export interface AddWanInterfaceParams {
  role: string
  interface: string
  virtual_ip: string
  gateway: string
}

export interface AddLanInterfaceParams {
  role: string
  primary_node_ip: string
  backup_node_ip: string
  virtual_ip: string
}

export interface RemoveInterfaceParams {
  role: string
  interface: string
}

export interface AddAliasParams {
  role: string
  interface: string
  virtual_ip: string
  gateway: string
}

export interface RemoveAliasParams {
  role: string
  interface: string
  virtual_ip: string
}

export interface ResetParams {
  role: string
  pubkey?: string
}

export interface UpgradeRemoteParams {
  image: string
}

// ===== Response Types =====

export interface ValidationResult {
  errors: string[]
}

export interface InitLocalResult {
  pubkey: string
  password: string
}

export interface HaInterface {
  name: string
  lan: boolean
  primary_ip: string
  secondary_ip: string
  aliases: HaAlias[]
}

export interface HaAlias {
  interface: string
  virtual_ip: string
}
