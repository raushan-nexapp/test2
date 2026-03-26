/*
 * Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
 */

import { ref } from 'vue'

export function useBrowserNotifications() {
  const isSupported = ref('Notification' in window)
  const permissionGranted = ref(
    isSupported.value && Notification.permission === 'granted'
  )
  const permissionDenied = ref(
    isSupported.value && Notification.permission === 'denied'
  )

  async function requestPermission(): Promise<boolean> {
    if (!isSupported.value) return false
    if (permissionGranted.value) return true
    if (permissionDenied.value) return false

    const result = await Notification.requestPermission()
    permissionGranted.value = result === 'granted'
    permissionDenied.value = result === 'denied'
    return permissionGranted.value
  }

  function notify(title: string, options?: NotificationOptions): void {
    if (!isSupported.value || !permissionGranted.value) return
    try {
      new Notification(title, {
        icon: '/favicon.ico',
        tag: 'nexappos-critical-event',
        ...options
      })
    } catch {
      // Notification constructor can throw in some contexts
    }
  }

  return {
    isSupported,
    permissionGranted,
    permissionDenied,
    requestPermission,
    notify
  }
}
