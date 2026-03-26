import { ref, onMounted, onBeforeUnmount } from "vue"
import axios from "axios"
import { getSDControllerApiEndpoint } from "@/lib/config"

export function useConnectionMonitor() {
    const isDisconnected = ref(false)
    const secondsLost = ref(0)

    let timer: number | null = null
    let retryInterval: number | null = null

    const startTimer = () => {
        if (timer) return
        timer = window.setInterval(() => {
            secondsLost.value++
        }, 1000)
    }

    const stopTimer = () => {
        if (timer) {
            clearInterval(timer)
            timer = null
        }
        secondsLost.value = 0
    }

    const checkBackend = async () => {
        try {
            await axios.get(`${getSDControllerApiEndpoint()}/health`, {
                timeout: 2000,
            })
            restoreConnection()
        } catch {
            // still disconnected
        }
    }

    const startReconnect = () => {
        if (retryInterval) return
        retryInterval = window.setInterval(checkBackend, 3000)
    }

    const stopReconnect = () => {
        if (retryInterval) {
            clearInterval(retryInterval)
            retryInterval = null
        }
    }

    const loseConnection = () => {
        isDisconnected.value = true
        startTimer()
        startReconnect()
    }

    const restoreConnection = () => {
        isDisconnected.value = false
        stopTimer()
        stopReconnect()
    }

    onMounted(() => {
        window.addEventListener("offline", loseConnection)
        window.addEventListener("online", restoreConnection)
    })

    onBeforeUnmount(() => {
        window.removeEventListener("offline", loseConnection)
        window.removeEventListener("online", restoreConnection)
        stopTimer()
        stopReconnect()
    })

    return {
        isDisconnected,
        secondsLost,
    }
}
