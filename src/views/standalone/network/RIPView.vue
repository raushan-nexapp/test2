<script setup lang="ts">
import {
    NeHeading,
    NeButton,
    NeTable,
    NeTableHead,
    NeTableHeadCell,
    NeTableBody,
    NeTableRow,
    NeTableCell,
    NeToggle,
    NeTextInput
} from '@nethesis/vue-components'
import { onMounted, ref, watch } from 'vue'
import axios from 'axios'
import { getSDControllerApiEndpoint } from '@/lib/config'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faSave } from '@fortawesome/free-solid-svg-icons'
import { useI18n } from "vue-i18n"

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const loading = ref({ saveRule: false })

const service = ref(false)
const redistributeConnect = ref(false)
const redistributeStatic = ref(false)
const redistributeKernel = ref(false)

let apiResponse = ref()
const newNeighbours = ref<{ neighbor_ip: string }[]>([])
const networks = ref<{ network: string }[]>([])

/* ---------------- INLINE ERROR STATE ---------------- */
const neighbourErrors = ref<{ neighbor_ip?: string }[]>([])
const networkErrors = ref<{ network?: string }[]>([])

/* ---------------- VALIDATION HELPERS ---------------- */
const ipv4Regex =
    /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

const ipv6Regex =
    /^(([0-9a-fA-F]{1,4}:){1,7}[0-9a-fA-F]{1,4}|::1|::)$/

const cidrRegex =
    /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}|([0-9a-fA-F:]+))(\/([0-9]|[1-2][0-9]|3[0-2]))$/

const isValidIP = (v: string) =>
    ipv4Regex.test(v) || ipv6Regex.test(v)

const isValidCIDR = (v: string) =>
    cidrRegex.test(v)

/* ---------------- WATCH API DATA ---------------- */
watch(
    () => apiResponse.value,
    (newValue) => {
        if (newValue) {
            service.value = newValue.service === 'enable'
            redistributeConnect.value = newValue.rdb_connected === 'enable'
            redistributeStatic.value = newValue.rdb_static === 'enable'
            redistributeKernel.value = newValue.rdb_kernel === 'enable'
            newNeighbours.value = newValue.neighbor || []
            networks.value = newValue.network_conf || []

            neighbourErrors.value = newNeighbours.value.map(() => ({}))
            networkErrors.value = networks.value.map(() => ({}))
        }
    },
    { immediate: true }
)

onMounted(() => {
    getLists()
})

const getLists = async () => {
    try {
        const response = await axios.post(`${getSDControllerApiEndpoint()}/rip`, {
            method: 'get-config',
            payload: {}
        })
        if (response.data.code === 200) {
            apiResponse.value = response.data.data
        }
    } catch (err) {
        console.error("Error fetching data:", err)
    }
}

/* ---------------- ADD ROWS WITH VALIDATION ---------------- */
const addNeighbour = () => {
    if (!validateNeighbours()) return

    newNeighbours.value.push({ neighbor_ip: "" })
    neighbourErrors.value.push({})
}


const addNetwork = () => {
    if (!validateNetworks()) return

    networks.value.push({ network: "" })
    networkErrors.value.push({})
}


/* ---------------- DELETE ---------------- */
const deleteNeighbour = (index: number) => {
    newNeighbours.value.splice(index, 1)
    neighbourErrors.value.splice(index, 1)
}

const deleteNetwork = (index: number) => {
    networks.value.splice(index, 1)
    networkErrors.value.splice(index, 1)
}

/* ---------------- SAVE (BLOCK IF INVALID) ---------------- */
const saveNetworkConfig = async () => {
    // validate only, DO NOT add rows
    const isNeighboursValid = validateNeighbours()
    const isNetworksValid = validateNetworks()

    if (!isNeighboursValid || !isNetworksValid) return

    loading.value.saveRule = true
    try {
        const payload = {
            method: "set-config",
            payload: {
                service: service.value ? "enable" : "disable",
                rdb_connected: redistributeConnect.value ? "enable" : "disable",
                rdb_static: redistributeStatic.value ? "enable" : "disable",
                rdb_kernel: redistributeKernel.value ? "enable" : "disable",
                neighbor: newNeighbours.value,
                network_conf: networks.value,
            }
        }

        await axios.post(`${getSDControllerApiEndpoint()}/rip`, payload)
        getLists()

        notificationsStore.createNotification({
            title: 'Success',
            description: 'Configuration saved successfully.',
            kind: 'success'
        })
    } catch (err) {
        console.error("Error saving data:", err)
    } finally {
        loading.value.saveRule = false
    }
}


const validateNeighbours = (): boolean => {
    let hasError = false

    newNeighbours.value.forEach((n, i) => {
        if (!neighbourErrors.value[i]) neighbourErrors.value[i] = {}

        if (!n.neighbor_ip) {
            neighbourErrors.value[i].neighbor_ip = "Neighbour is required."
            hasError = true
        } else if (!isValidIP(n.neighbor_ip)) {
            neighbourErrors.value[i].neighbor_ip = "Enter a valid IPv4 or IPv6 address."
            hasError = true
        } else {
            neighbourErrors.value[i].neighbor_ip = ""
        }
    })

    return !hasError
}

const validateNetworks = (): boolean => {
    let hasError = false

    networks.value.forEach((n, i) => {
        if (!networkErrors.value[i]) networkErrors.value[i] = {}

        if (!n.network) {
            networkErrors.value[i].network = "Network is required."
            hasError = true
        } else if (!isValidCIDR(n.network)) {
            networkErrors.value[i].network = "Enter a valid IPv4/IPv6 CIDR."
            hasError = true
        } else {
            networkErrors.value[i].network = ""
        }
    })

    return !hasError
}


/* ---------------- INPUT FILTERS ---------------- */
const validateIp = (e: Event, index: number) => {
    const input = e.target as HTMLInputElement
    input.value = input.value.replace(/[^0-9./]/g, '')

    // ✅ TypeScript-safe guard
    if (!newNeighbours.value[index]) return

    newNeighbours.value[index].neighbor_ip = input.value

    if (neighbourErrors.value[index]) {
        neighbourErrors.value[index].neighbor_ip = ""
    }
}

const validateIpNetwork = (e: Event, index: number) => {
    const input = e.target as HTMLInputElement
    input.value = input.value.replace(/[^0-9./]/g, '')

    // ✅ TypeScript-safe guard
    if (!networks.value[index]) return

    networks.value[index].network = input.value

    if (networkErrors.value[index]) {
        networkErrors.value[index].network = ""
    }
}

</script>


<template>
    <NeHeading tag="h3" class="mb-4">RIP</NeHeading>
    <p class="mb-6 max-w-2xl text-sm font-normal text-gray-500 dark:text-gray-400">
        {{ t('Configure RIP service settings, including redistribution of connected, static, and kernel routes, as well as managing neighbors and networks.') }}
    </p>
    <!-- <NeToggle v-model="service" label="RIP Service" /> -->
    <NeToggle v-model="service" :label="service ? 'Enable' : 'Disable'" :topLabel="'RIP Service'" />


    <template v-if="service">
        <div class="flex flex-col gap-y-6">
            <div>
                <div class="flex flex-col items-start mb-4">
                    <div class="w-full flex flex-col gap-1 mt-4">
                        <NeToggle v-model="redistributeConnect" :label="redistributeConnect ? 'Enable' : 'Disable'"
                            :topLabel="'Redisribute Connect'" />
                        <NeToggle v-model="redistributeStatic" :label="redistributeStatic ? 'Enable' : 'Disable'"
                            :topLabel="'Redisribute Static'" />
                        <NeToggle v-model="redistributeKernel" :label="redistributeKernel ? 'Enable' : 'Disable'"
                            :topLabel="'Redisribute Kernel'" />
                    </div>
                </div>

                <!-- Neighbours Table -->
                <div class="flex flex-row items-center justify-between mt-4">
                    <p class="max-w-2xl font-bold text-black dark:text-gray-400">Neighbour</p>
                    <NeButton kind="primary" size="lg" @click="addNeighbour">
                        <template #prefix>
                            <font-awesome-icon :icon="['fas', 'plus']" class="h-4 w-4" aria-hidden="true" />
                        </template>
                        Add
                    </NeButton>
                </div>

                <NeTable cardBreakpoint="md" class="mt-2" ariaLabel="Neighbour Table">
                    <NeTableHead>
                        <NeTableHeadCell>Neighbor</NeTableHeadCell>
                        <NeTableHeadCell>Operations</NeTableHeadCell>
                    </NeTableHead>
                    <NeTableBody>
                        <NeTableRow v-for="(item, index) in newNeighbours" :key="`new-${index}`">
                            <NeTableCell>
                                <NeTextInput v-model.trim="item.neighbor_ip" placeholder="Neighbour"
                                    :invalidMessage="neighbourErrors[index]?.neighbor_ip"
                                    @input="(e: Event) => validateIp(e, index)" />
                            </NeTableCell>
                            <NeTableCell>
                                <NeButton size="sm" class="mt-5" @click=deleteNeighbour(index)>
                                    <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4" aria-hidden="true" />
                                </NeButton>
                            </NeTableCell>
                        </NeTableRow>
                    </NeTableBody>
                </NeTable>

                <!-- Neighbours Table -->
                <div class="flex flex-row items-center justify-between mt-4">
                    <p class="max-w-2xl font-bold text-black dark:text-gray-400">Network</p>
                    <NeButton kind="primary" size="lg" @click="addNetwork">
                        <template #prefix>
                            <font-awesome-icon :icon="['fas', 'plus']" class="h-4 w-4" aria-hidden="true" />
                        </template>
                        Add
                    </NeButton>
                </div>

                <NeTable cardBreakpoint="md" class="mt-2" ariaLabel="Neighbour Table">
                    <NeTableHead>
                        <NeTableHeadCell>Network</NeTableHeadCell>
                        <NeTableHeadCell>Operations</NeTableHeadCell>
                    </NeTableHead>
                    <NeTableBody>
                        <NeTableRow v-for="(item, index) in networks" :key="`new-${index}`">
                            <NeTableCell>
                                <!-- <NeTextInput v-model.trim="item.network" placeholder="Neighbour" /> -->
                                <NeTextInput v-model.trim="item.network" placeholder="Network"
                                    :invalidMessage="networkErrors[index]?.network"
                                    @input="(e: Event) => validateIpNetwork(e, index)" />
                            </NeTableCell>
                            <NeTableCell>
                                <NeButton size="sm" class="mt-5" @click=deleteNetwork(index)>
                                    <font-awesome-icon :icon="['fas', 'trash']" class="h-4 w-4" aria-hidden="true" />
                                </NeButton>
                            </NeTableCell>
                        </NeTableRow>
                    </NeTableBody>
                </NeTable>


                <!-- Save Button -->

            </div>
        </div>
    </template>

    <div class="mt-4 flex justify-end">
        <!-- <NeButton kind="primary" size="lg" @click="saveNetworkConfig" :disabled="loading.saveRule">
      Save
    </NeButton> -->
        <NeButton class="ml-1" :disabled="loading.saveRule" :loading="loading.saveRule" kind="primary" size="lg"
            @click.prevent="saveNetworkConfig()">
            <FontAwesomeIcon :icon="['fas', 'floppy-disk']" aria-hidden="true" class="mr-2" />

            {{ t('common.save') }}
        </NeButton>
    </div>
</template>
