<!-- Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved. -->

<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ubusCall } from '@/lib/standalone/ubus'
import {
  NeSideDrawer,
  NeButton,
  NeTextInput,
  NeCombobox,
  NeInlineNotification,
  NeBadge,
  NeSkeleton,
  NeHeading,
  NeFormItemLabel,
  NeTooltip,
  getAxiosErrorMessage
} from '@nethesis/vue-components'
import type { NeComboboxOption } from '@nethesis/vue-components'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

// ---- Props & Emits ----

const props = defineProps<{
  isShown: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'configured'): void
  (e: 'error', message: string): void
}>()

// ---- Composables ----

const { t } = useI18n()

// ---- State ----

const currentStep = ref(1)
const loading = ref(false)
const applying = ref(false)
const errorMessage = ref('')

// Step 2 — Node Configuration
const hostname = ref('')
const primaryIp = ref('')
const secondaryIp = ref('')
const password = ref('')

// Step 3 — HA Interface Configuration
const interfaceOptions = ref<NeComboboxOption[]>([])
const selectedInterface = ref('')
const lanIp = ref('')
const haPrimaryIp = ref('')
const haSecondaryIp = ref('')
const sshPassword = ref('')

// Validation
const step2Errors = ref<Record<string, string>>({})
const step3Errors = ref<Record<string, string>>({})

// ---- Checklist items (Step 1) ----

const checklistItems = [
  {
    icon: 'server',
    title: 'IDENTICAL HARDWARE REQUIRED',
    description: 'Both nodes must have identical hardware specifications and network interface configuration.'
  },
  {
    icon: 'ethernet',
    title: 'PHYSICAL LAN INTERFACE REQUIRED',
    description: 'A dedicated physical LAN interface is required for HA heartbeat communication between nodes.'
  },
  {
    icon: 'network-wired',
    title: 'CONNECTION THROUGH A NETWORK SWITCH',
    description: 'Both nodes must be connected through a network switch on the same broadcast domain.'
  },
  {
    icon: 'chart-line',
    title: 'INTERFACE MONITORING',
    description: 'Network interfaces will be monitored to trigger automatic failover when a failure is detected.'
  }
]

// ---- Computed ----

const canProceedStep2 = computed(() => {
  return primaryIp.value.trim() !== '' &&
    secondaryIp.value.trim() !== '' &&
    password.value.trim() !== '' &&
    password.value.length <= 32
})

const canProceedStep3 = computed(() => {
  return selectedInterface.value !== '' &&
    haPrimaryIp.value.trim() !== '' &&
    haSecondaryIp.value.trim() !== '' &&
    sshPassword.value.trim() !== ''
})

// ---- Watchers ----

watch(() => props.isShown, (shown) => {
  if (shown) {
    resetWizard()
    fetchInitialData()
  }
})

// ---- Methods ----

function resetWizard() {
  currentStep.value = 1
  hostname.value = ''
  primaryIp.value = ''
  secondaryIp.value = ''
  password.value = ''
  selectedInterface.value = ''
  lanIp.value = ''
  haPrimaryIp.value = ''
  haSecondaryIp.value = ''
  sshPassword.value = ''
  errorMessage.value = ''
  step2Errors.value = {}
  step3Errors.value = {}
  loading.value = false
  applying.value = false
}

async function fetchInitialData() {
  loading.value = true
  try {
    const [statusRes, ifaceRes] = await Promise.all([
      ubusCall('ns.ha', 'status', {}).catch(() => null),
      ubusCall('ns.ha', 'list-interfaces', {}).catch(() => null)
    ])

    // Extract hostname
    const statusData = statusRes?.data?.result ?? statusRes?.data ?? {}
    hostname.value = statusData.hostname || statusData.node_name || ''

    // Extract interfaces
    const ifaceData = ifaceRes?.data?.result ?? ifaceRes?.data ?? {}
    const interfaces = ifaceData.interfaces ?? ifaceData ?? []
    if (Array.isArray(interfaces)) {
      interfaceOptions.value = interfaces.map((iface: any) => ({
        id: iface.name || iface.interface || iface,
        label: iface.label || iface.name || iface.interface || iface,
        description: iface.ip || iface.address || ''
      }))
    }

    // Try to get LAN IP
    if (statusData.lan_ip) {
      lanIp.value = statusData.lan_ip
    }
  } catch {
    // Non-critical — user can still fill in manually
  } finally {
    loading.value = false
  }
}

function validateStep2(): boolean {
  const errors: Record<string, string> = {}
  if (!primaryIp.value.trim()) errors.primaryIp = 'Primary IP is required'
  if (!secondaryIp.value.trim()) errors.secondaryIp = 'Secondary IP is required'
  if (!password.value.trim()) errors.password = 'Password is required'
  if (password.value.length > 32) errors.password = 'Password must be 32 characters or less'
  step2Errors.value = errors
  return Object.keys(errors).length === 0
}

function validateStep3(): boolean {
  const errors: Record<string, string> = {}
  if (!selectedInterface.value) errors.selectedInterface = 'HA management interface is required'
  if (!haPrimaryIp.value.trim()) errors.haPrimaryIp = 'Primary IP is required'
  if (!haSecondaryIp.value.trim()) errors.haSecondaryIp = 'Secondary IP is required'
  if (!sshPassword.value.trim()) errors.sshPassword = 'SSH password is required'
  step3Errors.value = errors
  return Object.keys(errors).length === 0
}

function nextStep() {
  if (currentStep.value === 2 && !validateStep2()) return
  if (currentStep.value === 3 && !validateStep3()) return
  if (currentStep.value < 4) {
    currentStep.value++
  }
}

function prevStep() {
  if (currentStep.value > 1) {
    currentStep.value--
  }
}

async function applyConfiguration() {
  applying.value = true
  errorMessage.value = ''

  const steps = [
    { method: 'validate-requirements', label: 'Validating requirements' },
    { method: 'check-remote', label: 'Checking remote node' },
    { method: 'init-local', label: 'Initializing local node' },
    { method: 'init-remote', label: 'Initializing remote node' },
    { method: 'add-lan-interface', label: 'Adding LAN interface' }
  ]

  try {
    for (const step of steps) {
      await ubusCall('ns.ha', step.method, {
        hostname: hostname.value,
        primary_ip: primaryIp.value,
        secondary_ip: secondaryIp.value,
        password: password.value,
        ha_interface: selectedInterface.value,
        ha_primary_ip: haPrimaryIp.value,
        ha_secondary_ip: haSecondaryIp.value,
        ssh_password: sshPassword.value
      })
    }
    emit('configured')
  } catch (err: any) {
    const msg = getAxiosErrorMessage(err) || 'Failed to apply HA configuration'
    errorMessage.value = msg
    emit('error', msg)
  } finally {
    applying.value = false
  }
}

function closeDrawer() {
  emit('close')
}
</script>

<template>
  <NeSideDrawer
    :isShown="isShown"
    :title="currentStep === 1 ? 'High availability setup' : currentStep === 2 ? 'Node configuration' : currentStep === 3 ? 'HA Interface configuration' : 'Review and confirm'"
    :closeAriaLabel="'Close'"
    @close="closeDrawer"
  >
    <!-- Full-screen loading overlay when applying -->
    <div v-if="applying" class="flex flex-col items-center justify-center py-20">
      <div class="mb-6 h-12 w-12 animate-spin rounded-full border-4 border-cyan-500 border-t-transparent dark:border-cyan-400 dark:border-t-transparent" />
      <NeHeading tag="h3" class="text-gray-900 dark:text-gray-100">Applying configuration</NeHeading>
      <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">Please wait while the HA cluster is being configured...</p>
    </div>

    <template v-else>
      <!-- ================================================ -->
      <!-- STEP 1 — Requirements Check                      -->
      <!-- ================================================ -->
      <div v-if="currentStep === 1" class="space-y-6">
        <p class="text-sm text-gray-500 dark:text-gray-400">
          Before setting up high availability, please verify that the following requirements are met.
          Both nodes must be properly prepared for a successful HA cluster deployment.
        </p>

        <div class="space-y-4">
          <div
            v-for="(item, idx) in checklistItems"
            :key="idx"
            class="flex items-start gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800"
          >
            <div class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-cyan-100 text-cyan-600 dark:bg-cyan-900/50 dark:text-cyan-400">
              <FontAwesomeIcon :icon="['fas', item.icon]" class="h-4 w-4" />
            </div>
            <div>
              <p class="text-sm font-semibold text-gray-900 dark:text-gray-200">{{ item.title }}</p>
              <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">{{ item.description }}</p>
            </div>
          </div>
        </div>

        <!-- Error notification -->
        <NeInlineNotification
          v-if="errorMessage"
          kind="error"
          :title="'Error'"
          :description="errorMessage"
          class="mt-4"
        />

        <!-- Buttons -->
        <div class="flex justify-end gap-3 pt-4">
          <NeButton kind="tertiary" @click="closeDrawer">Cancel</NeButton>
          <NeButton kind="primary" @click="nextStep">Next</NeButton>
        </div>
      </div>

      <!-- ================================================ -->
      <!-- STEP 2 — Node Configuration                      -->
      <!-- ================================================ -->
      <div v-else-if="currentStep === 2" class="space-y-6">
        <p class="text-xs text-gray-500 dark:text-gray-400">Step 2 of 4</p>

        <!-- Info banner -->
        <div class="rounded-lg border border-purple-300 bg-purple-50 p-4 dark:border-purple-700 dark:bg-purple-900/30">
          <p class="text-sm text-purple-700 dark:text-purple-300">
            The primary node controls the high availability cluster. It will be the active node
            by default and will synchronize its configuration to the secondary node.
          </p>
        </div>

        <NeSkeleton v-if="loading" :lines="4" />

        <template v-else>
          <!-- Hostname -->
          <div>
            <NeFormItemLabel>Hostname</NeFormItemLabel>
            <NeTextInput
              v-model="hostname"
              placeholder="e.g. nexapp-fw-01"
              :disabled="false"
            />
          </div>

          <!-- Primary IP -->
          <div>
            <NeFormItemLabel>Primary IP</NeFormItemLabel>
            <NeTextInput
              v-model="primaryIp"
              placeholder="e.g. 192.168.1.1"
              :invalidMessage="step2Errors.primaryIp"
            />
          </div>

          <!-- Secondary IP -->
          <div>
            <NeFormItemLabel>Secondary IP</NeFormItemLabel>
            <NeTextInput
              v-model="secondaryIp"
              placeholder="e.g. 192.168.1.2"
              :invalidMessage="step2Errors.secondaryIp"
            />
          </div>

          <!-- Password -->
          <div>
            <NeFormItemLabel>Password</NeFormItemLabel>
            <NeTextInput
              v-model="password"
              isPassword
              placeholder="Max 32 characters"
              :invalidMessage="step2Errors.password"
            />
          </div>
        </template>

        <!-- Buttons -->
        <div class="flex justify-end gap-3 pt-4">
          <NeButton kind="tertiary" @click="prevStep">Back</NeButton>
          <NeButton kind="primary" :disabled="!canProceedStep2" @click="nextStep">Next</NeButton>
        </div>
      </div>

      <!-- ================================================ -->
      <!-- STEP 3 — HA Interface Configuration               -->
      <!-- ================================================ -->
      <div v-else-if="currentStep === 3" class="space-y-6">
        <p class="text-xs text-gray-500 dark:text-gray-400">Step 3 of 4</p>

        <NeSkeleton v-if="loading" :lines="4" />

        <template v-else>
          <!-- HA management interface -->
          <div>
            <NeFormItemLabel>HA management interface</NeFormItemLabel>
            <NeCombobox
              v-model="selectedInterface"
              :options="interfaceOptions"
              placeholder="Select interface"
              :invalidMessage="step3Errors.selectedInterface"
              :noResultsLabel="t('ne_combobox.no_results')"
              :limitedOptionsLabel="t('ne_combobox.limited_options_label')"
              :noOptionsLabel="t('ne_combobox.no_options_label')"
              :selectedLabel="t('ne_combobox.selected')"
              :userInputLabel="t('ne_combobox.user_input_label')"
              :optionalLabel="t('common.optional')"
            />
          </div>

          <!-- LAN IP (read-only) -->
          <div>
            <NeFormItemLabel>LAN IP</NeFormItemLabel>
            <NeTextInput
              v-model="lanIp"
              disabled
              placeholder="Detected automatically"
            />
          </div>

          <!-- Primary IP -->
          <div>
            <NeFormItemLabel>Primary IP</NeFormItemLabel>
            <NeTextInput
              v-model="haPrimaryIp"
              placeholder="e.g. 10.0.0.1"
              :invalidMessage="step3Errors.haPrimaryIp"
            />
          </div>

          <!-- Secondary IP -->
          <div>
            <NeFormItemLabel>Secondary IP</NeFormItemLabel>
            <NeTextInput
              v-model="haSecondaryIp"
              placeholder="e.g. 10.0.0.2"
              :invalidMessage="step3Errors.haSecondaryIp"
            />
          </div>

          <!-- SSH password -->
          <div>
            <NeFormItemLabel>Secondary node SSH password</NeFormItemLabel>
            <NeTextInput
              v-model="sshPassword"
              isPassword
              placeholder="SSH password for secondary node"
              :invalidMessage="step3Errors.sshPassword"
            />
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              HA IP must be on the same subnet as primary node
            </p>
          </div>
        </template>

        <!-- Buttons -->
        <div class="flex justify-end gap-3 pt-4">
          <NeButton kind="tertiary" @click="prevStep">Back</NeButton>
          <NeButton kind="primary" :disabled="!canProceedStep3" @click="nextStep">Next</NeButton>
        </div>
      </div>

      <!-- ================================================ -->
      <!-- STEP 4 — Review and Confirm                       -->
      <!-- ================================================ -->
      <div v-else-if="currentStep === 4" class="space-y-6">
        <p class="text-xs text-gray-500 dark:text-gray-400">Step 4 of 4</p>

        <!-- Summary -->
        <div class="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
          <NeHeading tag="h4" class="text-gray-900 dark:text-gray-200">Node Configuration</NeHeading>

          <div class="grid grid-cols-2 gap-3 text-sm">
            <span class="text-gray-500 dark:text-gray-400">Hostname</span>
            <span class="text-gray-900 dark:text-gray-200">{{ hostname || '—' }}</span>

            <span class="text-gray-500 dark:text-gray-400">Primary IP</span>
            <span><NeBadge kind="success" :text="primaryIp" /></span>

            <span class="text-gray-500 dark:text-gray-400">Secondary IP</span>
            <span><NeBadge kind="success" :text="secondaryIp" /></span>
          </div>
        </div>

        <div class="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
          <NeHeading tag="h4" class="text-gray-900 dark:text-gray-200">HA Interface</NeHeading>

          <div class="grid grid-cols-2 gap-3 text-sm">
            <span class="text-gray-500 dark:text-gray-400">Management interface</span>
            <span class="text-gray-900 dark:text-gray-200">{{ selectedInterface }}</span>

            <span class="text-gray-500 dark:text-gray-400">LAN IP</span>
            <span class="text-gray-900 dark:text-gray-200">{{ lanIp || '—' }}</span>

            <span class="text-gray-500 dark:text-gray-400">HA Primary IP</span>
            <span><NeBadge kind="success" :text="haPrimaryIp" /></span>

            <span class="text-gray-500 dark:text-gray-400">HA Secondary IP</span>
            <span><NeBadge kind="success" :text="haSecondaryIp" /></span>
          </div>
        </div>

        <!-- Warning banner -->
        <div class="rounded-lg border border-purple-300 bg-purple-50 p-4 dark:border-purple-700 dark:bg-purple-900/30">
          <p class="text-sm text-purple-700 dark:text-purple-300">
            Applying this configuration will modify network settings on both nodes.
            The secondary node will be rebooted and synchronized with the primary node.
            Ensure you have physical access to both devices in case of connectivity issues.
          </p>
        </div>

        <!-- Error notification -->
        <NeInlineNotification
          v-if="errorMessage"
          kind="error"
          :title="'Configuration failed'"
          :description="errorMessage"
          class="mt-4"
        />

        <!-- Buttons -->
        <div class="flex justify-end gap-3 pt-4">
          <NeButton kind="tertiary" @click="prevStep">Previous</NeButton>
          <NeButton
            kind="primary"
            class="!bg-cyan-600 hover:!bg-cyan-700 dark:!bg-cyan-600 dark:hover:!bg-cyan-500"
            @click="applyConfiguration"
          >
            Apply configuration
          </NeButton>
        </div>
      </div>
    </template>
  </NeSideDrawer>
</template>
