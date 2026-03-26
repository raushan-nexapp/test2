/*
  Copyright © 2026 Nexapp Technologies Pvt Ltd. All rights reserved.
*/

import axios from 'axios'
import { getSDControllerApiEndpoint } from '@/lib/config'

/**
 * Composable for GRE, VXLAN, and L2TP tunnel management via goahead API.
 * Backend: goahead at 127.0.0.1:8091, proxied through nginx at /api-new/.
 * API format: POST { method, payload } → { code: 200, data: ... }
 */
export function useTunnels() {
  const api = (endpoint: string, method: string, payload: Record<string, any> = {}) =>
    axios.post(`${getSDControllerApiEndpoint()}/${endpoint}`, { method, payload })

  // ── GRE ──

  const listGre = () => api('gre', 'get-config')
  const addGre = (payload: Record<string, any>) => api('gre', 'add-config', payload)
  const editGre = (payload: Record<string, any>) => api('gre', 'set-config', payload)
  const deleteGre = (payload: Record<string, any>) => api('gre', 'delete-config', payload)

  // ── VXLAN ──

  const listVxlan = () => api('vxlan', 'get-config')
  const addVxlan = (payload: Record<string, any>) => api('vxlan', 'add-config', payload)
  const editVxlan = (payload: Record<string, any>) => api('vxlan', 'set-config', payload)
  const deleteVxlan = (payload: Record<string, any>) => api('vxlan', 'delete-config', payload)

  // ── L2TP Client ──

  const listL2tpClient = () => api('l2tp', 'get-config')
  const addL2tpClient = (payload: Record<string, any>) =>
    axios.post(`${getSDControllerApiEndpoint()}/l2tp`, { method: 'set-config', payload: [payload] })
  const deleteL2tpClient = (payload: Record<string, any>) => api('l2tp', 'delete-config', payload)

  // ── L2TP Server ──

  const getL2tpServer = () => api('l2tp_server', 'get-config')
  const setL2tpServer = (payload: Record<string, any>) => api('l2tp_server', 'set-config', payload)
  const deleteL2tpServer = (payload: Record<string, any>) => api('l2tp_server', 'delete-config', payload)

  return {
    listGre, addGre, editGre, deleteGre,
    listVxlan, addVxlan, editVxlan, deleteVxlan,
    listL2tpClient, addL2tpClient, deleteL2tpClient,
    getL2tpServer, setL2tpServer, deleteL2tpServer
  }
}
