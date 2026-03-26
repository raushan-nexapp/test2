//  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import { ubusCall } from '@/lib/standalone/ubus'

// --- TypeScript Interfaces ---

export interface CaptureInterface {
  name: string
  type: string // physical, bridge, bond, vpn, virtual, loopback, pseudo
  operstate: string // up, down, unknown
  zone: string | null
}

export interface CaptureStatus {
  capture_id: string
  status: 'starting' | 'running' | 'completed' | 'failed'
  stage: string // receive, transmit, firewall, drop
  interface: string
  filter: string
  packets: number
  size_bytes: number
  elapsed_seconds: number
  max_packets: number | null
  max_size_mb: number | null
  duration: number | null
  snaplen: number | null
  start_time: number
  end_time: number | null
  stop_reason: string | null
  error: string | null
}

export interface CaptureFile {
  capture_id: string
  stage: string
  interface: string
  filter: string
  status: string
  start_time: number | null
  end_time: number | null
  size_bytes: number
  packets: number
  duration: number | null
  snaplen: number | null
  stop_reason: string | null
  pcap_path: string
  scp_hint: string
  file_exists: boolean
}

export interface StartCaptureParams {
  stage: 'receive' | 'transmit' | 'firewall' | 'drop'
  interface?: string
  host?: string
  src_ip?: string
  dst_ip?: string
  src_port?: number
  dst_port?: number
  protocol?: string
  max_size_mb?: number
  max_packets?: number
  duration?: number
  snaplen?: number
}

// --- Quick-Filter Presets ---

export const QUICK_FILTERS: Record<string, Partial<StartCaptureParams>> = {
  dns: { protocol: 'udp', dst_port: 53 },
  http: { protocol: 'tcp', dst_port: 80 },
  https: { protocol: 'tcp', dst_port: 443 },
  icmp: { protocol: 'icmp' },
  arp: { protocol: 'arp' }
}

// --- API Functions ---

/**
 * Fetch available network interfaces for packet capture.
 */
export async function getInterfaces(): Promise<CaptureInterface[]> {
  const result = await ubusCall('ns.capture', 'get-interfaces', {})
  return (result.data?.interfaces || []) as CaptureInterface[]
}

/**
 * Start a new packet capture with the given parameters.
 * Only sends non-empty optional params to the API.
 */
export async function startCapture(params: StartCaptureParams) {
  const payload: Record<string, any> = {
    stage: params.stage
  }
  if (params.interface) payload.interface = params.interface
  if (params.host) payload.host = params.host
  if (params.src_ip) payload.src_ip = params.src_ip
  if (params.dst_ip) payload.dst_ip = params.dst_ip
  if (params.src_port) payload.src_port = params.src_port
  if (params.dst_port) payload.dst_port = params.dst_port
  if (params.protocol) payload.protocol = params.protocol
  if (params.max_size_mb) payload.max_size_mb = params.max_size_mb
  if (params.max_packets) payload.max_packets = params.max_packets
  if (params.duration) payload.duration = params.duration
  if (params.snaplen) payload.snaplen = params.snaplen

  return await ubusCall('ns.capture', 'start-capture', payload)
}

/**
 * Stop a running packet capture by its capture ID.
 */
export async function stopCapture(captureId: string) {
  return await ubusCall('ns.capture', 'stop-capture', { capture_id: captureId })
}

/**
 * Get status of all active/recent captures.
 */
export async function getStatus(): Promise<CaptureStatus[]> {
  const result = await ubusCall('ns.capture', 'get-status', {})
  return (result.data?.captures || []) as CaptureStatus[]
}

/**
 * List all stored capture files with storage totals.
 */
export async function listCaptures(): Promise<{
  captures: CaptureFile[]
  total_size_bytes: number
  count: number
}> {
  const result = await ubusCall('ns.capture', 'list-captures', {})
  return result.data as { captures: CaptureFile[]; total_size_bytes: number; count: number }
}

/**
 * Prepare a capture file for download (creates symlink for Go API proxy).
 */
export async function downloadCapture(captureId: string): Promise<{
  download_path: string
  filename: string
  size_bytes: number
  scp_path: string
}> {
  const result = await ubusCall('ns.capture', 'download-capture', { capture_id: captureId })
  return result.data
}

/**
 * Delete one or more capture files.
 * Uses capture_id for single delete, capture_ids array for bulk.
 */
export async function deleteCaptures(captureIds: string[]): Promise<{
  deleted: Array<{ capture_id: string; deleted: boolean }>
  count: number
}> {
  if (captureIds.length === 1) {
    const result = await ubusCall('ns.capture', 'delete-capture', { capture_id: captureIds[0] })
    return result.data
  }
  const result = await ubusCall('ns.capture', 'delete-capture', { capture_ids: captureIds })
  return result.data
}

// --- Utility Functions ---

/**
 * Format bytes into human-readable string (0 B, 1.2 KB, 3.4 MB, 1.0 GB).
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / Math.pow(1024, i)
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

/**
 * Format elapsed seconds into human-readable string (45s, 2m 30s, 1h 5m).
 */
export function formatElapsed(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return `${h}h ${m}m`
}
