//  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import { ref, type Ref } from 'vue'
import { ubusCall } from '@/lib/standalone/ubus'

export interface EventRecord {
  id: number
  timestamp: number
  category: string
  subtype: string
  severity: string
  source_ip: string
  destination_ip: string
  source_port: number
  destination_port: number
  username: string
  action: string
  policy_id: string
  interface: string
  protocol: string
  bytes: number
  logid: string
  message: string
  raw_log?: string // only present in get-event response
}

export interface EventFilters {
  category: string
  severity: string
  action: string
  search: string
  source_ip: string
  destination_ip: string
  protocol: string
  username: string
  interface: string
  time_from: number | null
  time_to: number | null
}

export interface ListEventsResponse {
  events: EventRecord[]
  total: number
  limit: number
  offset: number
}

/**
 * Returns a time range (UNIX seconds) for the given preset.
 * Presets: 'today', '7days', '30days', 'all'.
 * Returns null for 'all' (no time filter).
 */
export function getTimeRange(preset: string): { time_from: number; time_to: number } | null {
  const now = Math.floor(Date.now() / 1000)
  switch (preset) {
    case 'today': {
      const startOfDay = new Date()
      startOfDay.setHours(0, 0, 0, 0)
      return { time_from: Math.floor(startOfDay.getTime() / 1000), time_to: now }
    }
    case '7days':
      return { time_from: now - 7 * 86400, time_to: now }
    case '30days':
      return { time_from: now - 30 * 86400, time_to: now }
    case 'all':
    default:
      return null
  }
}

/**
 * Composable for server-side paginated event fetching via ns.events API.
 *
 * @param filters - Reactive EventFilters ref
 * @param currentPage - Reactive current page number ref (1-based)
 * @param pageSize - Reactive page size ref
 */
export function useEventLogs(
  filters: Ref<EventFilters>,
  currentPage: Ref<number>,
  pageSize: Ref<number>
) {
  const events = ref<EventRecord[]>([])
  const total = ref<number>(0)
  const loading = ref<boolean>(false)
  const error = ref<any>(null)

  /**
   * Fetches events from ns.events list-events API with current filters/pagination.
   */
  async function fetchEvents() {
    loading.value = true
    error.value = null

    try {
      const payload: Record<string, any> = {
        limit: pageSize.value,
        offset: (currentPage.value - 1) * pageSize.value
      }

      // Only include non-empty filter values
      if (filters.value.category) payload.category = filters.value.category
      if (filters.value.severity) payload.severity = filters.value.severity
      if (filters.value.action) payload.action = filters.value.action
      if (filters.value.search) payload.search = filters.value.search
      if (filters.value.source_ip) payload.source_ip = filters.value.source_ip
      if (filters.value.destination_ip) payload.destination_ip = filters.value.destination_ip
      if (filters.value.protocol) payload.protocol = filters.value.protocol
      if (filters.value.username) payload.username = filters.value.username
      if (filters.value.interface) payload.interface = filters.value.interface
      if (filters.value.time_from != null) payload.time_from = filters.value.time_from
      if (filters.value.time_to != null) payload.time_to = filters.value.time_to

      const result = await ubusCall('ns.events', 'list-events', payload)
      const data = result.data as ListEventsResponse
      events.value = data.events
      total.value = data.total
    } catch (err: any) {
      error.value = err
      console.error('useEventLogs: failed to fetch events', err)
    } finally {
      loading.value = false
    }
  }

  /**
   * Fetches a single event detail with raw_log from ns.events get-event API.
   */
  async function fetchEventDetail(id: number): Promise<EventRecord | null> {
    try {
      const result = await ubusCall('ns.events', 'get-event', { id })
      return result.data.event as EventRecord
    } catch (err: any) {
      console.error('useEventLogs: failed to fetch event detail', err)
      return null
    }
  }

  return {
    events,
    total,
    loading,
    error,
    fetchEvents,
    fetchEventDetail
  }
}

/**
 * Export events as CSV or JSON file download.
 * Calls ns.events export-events API and triggers a Blob download.
 */
export async function exportEvents(
  filters: Ref<EventFilters>,
  format: 'csv' | 'json' = 'csv'
): Promise<void> {
  const payload: Record<string, any> = { format, limit: '10000' }
  if (filters.value.category) payload.category = filters.value.category
  if (filters.value.severity) payload.severity = filters.value.severity
  if (filters.value.action) payload.action = filters.value.action
  if (filters.value.search) payload.search = filters.value.search
  if (filters.value.source_ip) payload.source_ip = filters.value.source_ip
  if (filters.value.destination_ip) payload.destination_ip = filters.value.destination_ip
  if (filters.value.protocol) payload.protocol = filters.value.protocol
  if (filters.value.username) payload.username = filters.value.username
  if (filters.value.interface) payload.interface = filters.value.interface
  if (filters.value.time_from != null) payload.time_from = filters.value.time_from
  if (filters.value.time_to != null) payload.time_to = filters.value.time_to

  // Errors propagate to caller for UI handling (LOW-04)
  const result = await ubusCall('ns.events', 'export-events', payload)
  const { data, filename, content_type } = result.data

  // Client-side Blob download with proper DOM cleanup (LOW-05)
  const blob = new Blob([data], { type: content_type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  // Defer revocation to allow download to start
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
