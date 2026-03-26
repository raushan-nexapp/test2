<!--
  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script setup lang="ts">
import router from '@/router'
import { useNotificationsStore } from '@/stores/notifications'
import { NeBadge, NeButton, NeDropdown, NeSkeleton, NeTooltip } from '@nethesis/vue-components'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useThemeStore } from '@/stores/theme'
import { useLoginStore } from '@/stores/standalone/standaloneLogin'
import { useUciPendingChangesStore } from '@/stores/standalone/uciPendingChanges'
import { isEmpty, isEqual } from 'lodash-es'
import { ubusCall } from '@/lib/standalone/ubus'
import { isStandaloneMode } from '@/lib/config'
import UciChangesModal from './UciChangesModal.vue'
import {
  faAward,
  faCircleUser,
  faMoon,
  faRightFromBracket,
  faSun
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { useSubscriptionStore } from '@/stores/standalone/subscription.ts'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'

const emit = defineEmits(['openSidebar'])

const { t } = useI18n()
const loginStore = useLoginStore()
const themeStore = useThemeStore()
const uciChangesStore = useUciPendingChangesStore()
const notificationsStore = useNotificationsStore()
const subscriptionStore = useSubscriptionStore()

const showUciChangesModal = ref(false)
const isChangesButtonFlashing = ref(false)
const unitName = ref('')
const criticalCount = ref(0)
let criticalPollInterval: ReturnType<typeof setInterval> | null = null

async function fetchCriticalCount() {
  try {
    const result = await ubusCall('ns.events', 'get-stats', {})
    if (result?.data?.by_severity) {
      const bySev = result.data.by_severity
      criticalCount.value = (bySev.emergency || 0) + (bySev.alert || 0) + (bySev.critical || 0)
    }
  } catch {
    // Silently fail -- badge disappears on error
  }
}
const topBarButtonsColorClasses =
  'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-50'
const shakeNotificationsIcon = ref(false)

const loading = ref({
  systemBoard: false
})

const accountMenuOptions = computed(() => {
  return [
    {
      id: 'account',
      label: t('common.shell.account_settings'),
      icon: faCircleUser,
      action: () => router.push('/standalone/account'),
      disabled: !isStandaloneMode()
    },
    {
      id: 'theme',
      label: t('common.shell.toggle_theme'),
      icon: themeStore.isLight ? faMoon : faSun,
      action: themeStore.toggleTheme
    },
    {
      id: 'logout',
      label: t('common.shell.sign_out'),
      icon: faRightFromBracket,
      action: loginStore.logout,
      disabled: !isStandaloneMode()
    }
  ]
})

watch(
  () => uciChangesStore.changes,
  (newChanges, oldChanges) => {
    // do nothing if there are no changes or they are the same as the previous ones
    if (isEmpty(newChanges) || isEqual(newChanges, oldChanges)) {
      return
    }

    // briefly flash unsaved changes button
    setTimeout(() => {
      isChangesButtonFlashing.value = true
    }, 500)

    setTimeout(() => {
      isChangesButtonFlashing.value = false
    }, 1000)
  }
)

watch(
  () => notificationsStore.numNotifications,
  (newNum, oldNum) => {
    if (newNum > oldNum) {
      // briefly shake notifications icon
      setTimeout(() => {
        shakeNotificationsIcon.value = true
      }, 700)

      setTimeout(() => {
        shakeNotificationsIcon.value = false
      }, 2700)
    }
  }
)

onMounted(() => {
  getSystemBoard()
})

async function getSystemBoard() {
  loading.value.systemBoard = true
  const systemBoard = await ubusCall('system', 'board')
  unitName.value = systemBoard.data.hostname
  loading.value.systemBoard = false
}

function openNotificationsDrawer() {
  notificationsStore.setNotificationDrawerOpen(true)
}


const showTerminal = ref(false)
const terminalContainer = ref<HTMLElement | null>(null)
let terminal: Terminal | null = null

const iframeError = ref(false)

function openTerminal() {
  iframeError.value = false
  showTerminal.value = true

  setTimeout(() => {
    if (!terminal && terminalContainer.value) {
      terminal = new Terminal({
        cursorBlink: true,
        fontSize: 14,
        theme: {
          background: '#0f172a'
        }
      })

      terminal.open(terminalContainer.value)

      // terminal.writeln('')
      // terminal.writeln('')
      // terminal.writeln('')
      // terminal.writeln('')


      // show a simple prompt and focus the terminal
      terminal.write('NexappOS ')
      terminal.focus()

      terminal.onKey(({ key, domEvent }) => {
        if (domEvent.key === 'Enter') {
          terminal?.write('\r\n')
          terminal?.write('NexappOS ')
        } else if (domEvent.key === 'Backspace') {
          terminal?.write('\b \b')
        } else {
          terminal?.write(key)
        }
      })

    }
  }, 0)
}

function disposeTerminal() {
  if (terminal) {
    try {
      terminal.dispose()
    } catch (e) {
      // ignore
    }
    terminal = null
  }
}

const DEFAULT_ROUTER_IP = '192.168.1.1'

const routerIp = computed(() => {
  const host = window?.location?.hostname

  // Case 1: hostname exists and is usable
  if (host && host !== 'localhost') {
    return host
  }

  // Case 2: localhost / empty / invalid → fallback
  console.warn('Router IP not found in URL, using default:', DEFAULT_ROUTER_IP)
  return DEFAULT_ROUTER_IP
})

const terminalUrl = computed(() => {
  return `https://${routerIp.value}:8015/`
})

function closeTerminal() {
  // hide and dispose the terminal
  showTerminal.value = false
  disposeTerminal()
}

/* Close terminal when the app is logging out so popups don't remain open */
function handleAppLogout() {
  closeTerminal()
}

onMounted(() => {
  window.addEventListener('app-logout', handleAppLogout)
  fetchCriticalCount()
  criticalPollInterval = setInterval(fetchCriticalCount, 30000)
})

onBeforeUnmount(() => {
  window.removeEventListener('app-logout', handleAppLogout)
  disposeTerminal()
  if (criticalPollInterval) {
    clearInterval(criticalPollInterval)
    criticalPollInterval = null
  }
})

</script>

<template>
  <div
    class="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-x-4 border-b border-gray-200 bg-white px-4 shadow-sm sm:gap-x-6 sm:px-6 lg:px-8 dark:border-gray-700 dark:bg-gray-950">
    <button type="button"
      class="-m-2.5 p-2.5 text-gray-600 hover:text-gray-900 lg:hidden dark:text-gray-300 dark:hover:text-gray-50"
      @click="emit('openSidebar')">
      <span class="sr-only">{{ t('common.shell.open_sidebar') }}</span>
      <font-awesome-icon :icon="['fas', 'bars']" class="h-6 w-6 shrink-0" aria-hidden="true" />
    </button>

    <!-- Separator -->
    <div class="h-6 w-px bg-gray-200 lg:hidden dark:bg-gray-700" aria-hidden="true" />

    <div class="flex flex-1 gap-x-4 self-stretch lg:gap-x-6">
      <div class="relative flex flex-1">
        <!-- global search -->
      </div>
      <!-- unsaved changes button -->
      <div class="flex items-center gap-x-4 lg:gap-x-6">
        <div v-if="uciChangesStore.numChanges">
          <NeButton kind="primary" size="md" class="relative" @click="showUciChangesModal = true">
            <template #prefix>
              <font-awesome-icon :icon="['fas', 'pen-to-square']" class="h-4 w-4" aria-hidden="true" />
            </template>
            <span>
              {{ t('standalone.uci_changes.unsaved_changes') }}
            </span>
            <span v-if="isChangesButtonFlashing"
              class="absolute inline-flex h-full w-3/4 animate-ping rounded-md bg-primary-500 opacity-75 dark:bg-primary-300 dark:opacity-75"></span>
          </NeButton>
          <UciChangesModal :visible="showUciChangesModal" @close="showUciChangesModal = false" />
        </div>

        <!-- badge for controlled unit -->
        <NeTooltip v-if="!isStandaloneMode()">
          <template #trigger>
            <NeBadge kind="primary" text="Controller" />
          </template>
          <template #content>
            {{ t('common.shell.controlled_unit_tooltip') }}
          </template>
        </NeTooltip>

        <NeButton kind="secondary" size="lg" @click="openTerminal">
          <FontAwesomeIcon :icon="['fas', 'terminal']" class="mr-2" />
          Open Terminal
        </NeButton>

        <!-- unit name -->
        <div aria-hidden="true" class="hidden items-center gap-2 text-sm lg:flex lg:h-6">
          <NeTooltip v-if="!subscriptionStore.loading && subscriptionStore.isActive" trigger-event="mouseenter focus"
            placement="bottom">
            <template #trigger>
              <FontAwesomeIcon :icon="faAward" class="mt-1.5 h-4 w-4" />
            </template>
            <template #content>
              {{ t('standalone.subscription.subscription_active') }}
            </template>
          </NeTooltip>
          <NeSkeleton v-if="loading.systemBoard" class="w-28" />
          <span v-else>
            <span>IRX400-GE</span>
            <!-- {{ unitName }} -->
          </span>
        </div>

        <!-- separator -->
        <div class="hidden lg:block lg:h-6 lg:w-px lg:bg-gray-200 dark:lg:bg-gray-700" aria-hidden="true" />

        <!-- help -->
        <!-- <NeTooltip trigger-event="mouseenter focus" placement="bottom">
          <template #trigger>
            <a href="https://docs.nethsecurity.org/" target="_blank" rel="noreferrer"
              :class="['-m-2.5 flex items-center gap-3 p-2.5', topBarButtonsColorClasses]">
              <font-awesome-icon :icon="['fas', 'circle-question']" class="h-6 w-6 shrink-0" aria-hidden="true" />
            </a>
          </template>
          <template #content>
            {{ t('common.help') }}
          </template>
        </NeTooltip> -->

        <!-- notifications -->
        <NeTooltip trigger-event="mouseenter focus" placement="bottom">
          <template #trigger>
            <div class="relative">
              <button type="button" :class="['-m-2.5 flex p-2.5', topBarButtonsColorClasses]"
                @click="openNotificationsDrawer">
                <span class="sr-only">{{ t('common.shell.show_notifications') }}</span>
                <font-awesome-icon :icon="['fas', 'bell']"
                  :class="['h-6 w-6 shrink-0', { 'fa-shake': shakeNotificationsIcon }]"
                  style="--fa-animation-duration: 2s" aria-hidden="true" />
              </button>
              <span
                v-if="criticalCount > 0"
                class="absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1 text-xs font-bold text-white"
              >
                {{ criticalCount > 99 ? '99+' : criticalCount }}
              </span>
            </div>
          </template>
          <template #content>
            {{ t('notifications.title') }}
          </template>
        </NeTooltip>

        <!-- profile dropdown -->
        <NeTooltip trigger-event="mouseenter focus" placement="bottom">
          <template #trigger>
            <NeDropdown :items="accountMenuOptions" :align-to-right="true"
              :open-menu-aria-label="t('common.shell.open_user_menu')" menu-classes="z-150!">
              <template #button>
                <button type="button" :class="['-m-2.5 flex p-2.5', topBarButtonsColorClasses]">
                  <div class="flex items-center gap-2">
                    <font-awesome-icon :icon="['fas', 'circle-user']" class="h-6 w-6 shrink-0" aria-hidden="true" />
                    <font-awesome-icon :icon="['fas', 'chevron-down']" class="h-3 w-3 shrink-0" aria-hidden="true" />
                  </div>
                </button>
              </template>
            </NeDropdown>
          </template>
          <template #content>
            {{ t('common.shell.account') }}
          </template>
        </NeTooltip>

      </div>
    </div>
  </div>

  <!-- Terminal Modal -->
  <div v-if="showTerminal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
    <div class="bg-slate-900 rounded-lg w-[800px] h-[450px] shadow-xl flex flex-col">

      <!-- Header -->
      <div class="flex justify-between items-center px-4 py-2 bg-slate-800 rounded-t-lg">
        <span class="text-white font-semibold">Terminal</span>
        <NeButton kind="tertiary" size="sm" @click="closeTerminal">
          ✕
        </NeButton>
      </div>

      <!-- Terminal Body -->
      <!-- Terminal Body -->
      <div class="flex-1 bg-black rounded-b-lg overflow-hidden relative">
        <iframe :src="terminalUrl" class="w-full h-full border-0" sandbox="allow-scripts allow-same-origin allow-forms"
          @error="iframeError = true"></iframe>

        <div v-if="iframeError" class="absolute inset-0 flex items-center justify-center text-white bg-black/80">
          <div class="text-center">
            <p class="text-lg font-semibold">Terminal not reachable</p>
            <p class="text-sm opacity-80">
              Unable to connect to {{ terminalUrl }}
            </p>
          </div>
        </div>
      </div>

    </div>
  </div>

</template>
