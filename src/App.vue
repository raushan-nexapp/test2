<script setup lang="ts">
import ControllerApp from './ControllerApp.vue'
import StandaloneApp from './StandaloneApp.vue'
// import { useLoginStore } from '@/stores/standalone/standaloneLogin'
import { useThemeStore } from '@/stores/theme'
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { isStandaloneMode } from './lib/config'
import { useRouter } from 'vue-router'

// const router = useRouter()
const themeStore = useThemeStore()

// const INACTIVITY_TIME = 5 * 60 * 1000
// let inactivityTimer: number | null = null
// const showSessionExpired = ref(false)

// const resetTimer = () => {
//   if (inactivityTimer) clearTimeout(inactivityTimer)
//   inactivityTimer = window.setTimeout(() => {
//     showSessionExpired.value = true
//     setTimeout(logoutUser, 2000)
//   }, INACTIVITY_TIME)
// }

// const logoutUser = async () => {
//   showSessionExpired.value = false
//   const loginStore = useLoginStore()
//   try {
//     await loginStore.logout()
//   } catch {
//     localStorage.clear()
//     sessionStorage.clear()
//     router.replace('/login')
//   }
// }

// const isLinkDown = ref(false)
// const isBackendDown = ref(false)
// const showConnectionLost = ref(false)

// let backendFails = 0
// const MAX_BACKEND_FAILS = 5
// let backendTimer: number | null = null

// const updateOverlay = () => {
//   showConnectionLost.value = isLinkDown.value || isBackendDown.value
// }

// const updateLinkStatus = () => {
//   isLinkDown.value = !navigator.onLine
//   if (!isLinkDown.value) {
//     backendFails = 0
//     isBackendDown.value = false
//   }
//   updateOverlay()
// }

// async function backendHeartbeat() {
//   if (isLinkDown.value) return

//   try {
//     const res = await fetch('/api/health?_=' + Date.now(), {
//       cache: 'no-store',
//       credentials: 'same-origin'
//     })
//     if (!res.ok) throw new Error()
//     backendFails = 0
//     isBackendDown.value = false
//   } catch {
//     backendFails++
//     if (backendFails >= MAX_BACKEND_FAILS) {
//       isBackendDown.value = true
//     }
//   }
//   updateOverlay()
// }

onMounted(() => {
  themeStore.loadTheme()
  // resetTimer()

  // window.addEventListener('mousemove', resetTimer)
  // window.addEventListener('online', updateLinkStatus)
  // window.addEventListener('offline', updateLinkStatus)

  // updateLinkStatus()
  // backendHeartbeat()
  // backendTimer = window.setInterval(backendHeartbeat, 5000)
})

// onBeforeUnmount(() => {
//   window.removeEventListener('mousemove', resetTimer)
//   window.removeEventListener('online', updateLinkStatus)
//   window.removeEventListener('offline', updateLinkStatus)
//   if (backendTimer) clearInterval(backendTimer)
//   if (inactivityTimer) clearTimeout(inactivityTimer)
// })
</script>

<!-- <template>
  <div v-if="showConnectionLost" style="position:fixed;inset:0;background:rgba(0,0,0,.55);
           display:flex;align-items:center;justify-content:center;
           z-index:9999;color:white;text-align:center">
    <div>
      <div style="font-size:20px;margin-bottom:6px">
        {{ isLinkDown ? 'Network disconnected' : 'Service unavailable' }}
      </div>
      <div style="opacity:.85">
        {{ isLinkDown ? 'Check LAN or Wi-Fi connection' : 'Trying to reconnect…' }}
      </div>
    </div>
  </div>
  <StandaloneApp v-if="isStandaloneMode()" />
  <ControllerApp v-else />

  <div v-if="showSessionExpired" class="session-overlay">
    <div class="session-modal">
      <h3>Session Expired</h3>
      <p>You are being logged out…</p>
    </div>
  </div>
</template> -->

<template>

 <template v-if="isStandaloneMode()">
    <StandaloneApp />
  </template>
  <template v-else>
    <ControllerApp />
  </template>
</template>

<!-- <style scoped>
.session-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, .55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
}

.session-modal {
  background: #fff;
  padding: 24px 32px;
  border-radius: 12px;
  text-align: center;
}
</style> -->
