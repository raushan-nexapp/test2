<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onMounted, ref, computed } from 'vue'
import {
  NeHeading, NeTabs, NeButton, NeSkeleton,
  NeTable, NeTableHead, NeTableHeadCell, NeTableBody, NeTableRow, NeTableCell,
  NeInlineNotification, NeBadge, NeToggle
} from '@nethesis/vue-components'
import { ubusCall } from '@/lib/standalone/ubus'
import { useNotificationsStore } from '@/stores/notifications'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import CreateOrEditProfileDrawer from '@/components/standalone/security_profile/CreateOrEditProfileDrawer.vue'
import CreateOrEditProfileGroupDrawer from '@/components/standalone/security_profile/CreateOrEditProfileGroupDrawer.vue'
import DeleteProfileModal from '@/components/standalone/security_profile/DeleteProfileModal.vue'

const { t } = useI18n()
const notificationsStore = useNotificationsStore()

const loading = ref(true)
const profiles = ref<any[]>([])
const profileTypes = ref<any[]>([])
const error = ref('')

const tabs = ref([
  { name: 'profiles', label: 'Security Profiles' },
  { name: 'groups', label: 'Profile Groups' },
])
const selectedTab = ref('profiles')
const selectedTypeFilter = ref('all')

// Drawers
const showProfileDrawer = ref(false)
const showGroupDrawer = ref(false)
const showDeleteModal = ref(false)
const editingProfile = ref<any>(null)
const editingGroup = ref<any>(null)
const deletingProfile = ref<any>(null)

const filteredProfiles = computed(() => {
  if (selectedTypeFilter.value === 'all') {
    return profiles.value.filter((p: any) => p.section_type !== 'profile_group')
  }
  return profiles.value.filter((p: any) => p.type === selectedTypeFilter.value)
})

const profileGroups = computed(() => {
  return profiles.value.filter((p: any) => p.section_type === 'profile_group')
})

const fetchData = async () => {
  try {
    loading.value = true
    const [profilesRes, typesRes] = await Promise.all([
      ubusCall('ns.secprofile', 'list-profiles', {}),
      ubusCall('ns.secprofile', 'list-profile-types', {}),
    ])
    const profs = profilesRes.data?.profiles || []
    const grps = (profilesRes.data?.groups || []).map((g: any) => ({ ...g, section_type: 'profile_group' }))
    profiles.value = [...profs, ...grps]
    profileTypes.value = typesRes.data?.types || []
  } catch (err: any) {
    error.value = err?.message || 'Failed to load profiles'
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)

function openCreateProfile() {
  editingProfile.value = null
  showProfileDrawer.value = true
}

function openEditProfile(profile: any) {
  editingProfile.value = profile
  showProfileDrawer.value = true
}

function openDeleteProfile(profile: any) {
  deletingProfile.value = profile
  showDeleteModal.value = true
}

const toggleProfile = async (profile: any) => {
  try {
    const newEnabled = profile.enabled === '1' ? '0' : '1'
    const res = await ubusCall('ns.secprofile', 'edit-profile', {
      id: profile.id,
      data: { ...profile, enabled: newEnabled }
    })
    if (res.data?.error) {
      notificationsStore.createNotification({
        title: 'Error',
        description: res.data.message || 'Failed to toggle profile.',
        kind: 'error'
      })
    }
    await fetchData()
  } catch (err: any) {
    notificationsStore.createNotification({
      title: 'Error',
      description: err?.message || 'Failed to toggle profile.',
      kind: 'error'
    })
  }
}

function openCreateGroup() {
  editingGroup.value = null
  showGroupDrawer.value = true
}

function openEditGroup(group: any) {
  editingGroup.value = group
  showGroupDrawer.value = true
}
</script>

<template>
  <div class="flex flex-col">
    <NeHeading tag="h3" class="mb-7">{{ t('Security Profiles') }}</NeHeading>

    <NeInlineNotification v-if="error" kind="error" title="Error" :description="error" class="mb-4" />
    <NeSkeleton v-if="loading" :lines="8" size="lg" />

    <template v-else>
      <NeTabs :tabs="tabs" :selected="selectedTab" @selectTab="(tab: string) => selectedTab = tab" class="mb-6" />

      <!-- Profiles tab -->
      <template v-if="selectedTab === 'profiles'">
        <div class="flex items-center justify-between mb-4">
          <div class="flex gap-2">
            <NeButton v-for="ptype in ['all', 'antivirus', 'ips', 'webfilter', 'appcontrol', 'antispam', 'ssl_inspection']"
              :key="ptype"
              :kind="selectedTypeFilter === ptype ? 'primary' : 'secondary'"
              size="sm"
              @click="selectedTypeFilter = ptype">
              {{ ptype === 'all' ? t('common.all') : ptype.replace('_', ' ') }}
            </NeButton>
          </div>
          <NeButton kind="primary" @click="openCreateProfile">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" />
            </template>
            {{ t('standalone.security_profiles.add_profile') }}
          </NeButton>
        </div>

        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('common.name') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('common.type') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('common.status') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('common.actions') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="profile in filteredProfiles" :key="profile.id">
              <NeTableCell>{{ profile.name || profile.id }}</NeTableCell>
              <NeTableCell>
                <NeBadge :text="profile.type" kind="secondary" />
              </NeTableCell>
              <NeTableCell>
                <NeToggle
                  :modelValue="profile.enabled === '1'"
                  @update:modelValue="toggleProfile(profile)"
                  :label="profile.enabled === '1' ? t('common.enabled') : t('common.disabled')" />
              </NeTableCell>
              <NeTableCell>
                <div class="flex gap-2">
                  <NeButton kind="tertiary" size="sm" @click="openEditProfile(profile)">
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="openDeleteProfile(profile)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </template>

      <!-- Profile Groups tab -->
      <template v-else-if="selectedTab === 'groups'">
        <div class="flex justify-end mb-4">
          <NeButton kind="primary" @click="openCreateGroup">
            <template #prefix>
              <FontAwesomeIcon :icon="['fas', 'circle-plus']" class="h-4 w-4" />
            </template>
            {{ t('standalone.security_profiles.add_profile_group') }}
          </NeButton>
        </div>

        <NeTable cardBreakpoint="md">
          <NeTableHead>
            <NeTableHeadCell>{{ t('common.name') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('common.description') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('standalone.security_profiles.profiles') }}</NeTableHeadCell>
            <NeTableHeadCell>{{ t('common.actions') }}</NeTableHeadCell>
          </NeTableHead>
          <NeTableBody>
            <NeTableRow v-for="group in profileGroups" :key="group.id">
              <NeTableCell>{{ group.name || group.id }}</NeTableCell>
              <NeTableCell>{{ group.description || '-' }}</NeTableCell>
              <NeTableCell>
                <div class="flex flex-wrap gap-1">
                  <NeBadge v-if="group.av_profile" :text="'AV: ' + group.av_profile" kind="info" size="sm" />
                  <NeBadge v-if="group.ips_profile" :text="'IPS: ' + group.ips_profile" kind="info" size="sm" />
                  <NeBadge v-if="group.webfilter_profile" :text="'WF: ' + group.webfilter_profile" kind="info" size="sm" />
                  <NeBadge v-if="group.appcontrol_profile" :text="'App: ' + group.appcontrol_profile" kind="info" size="sm" />
                  <NeBadge v-if="group.antispam_profile" :text="'Spam: ' + group.antispam_profile" kind="info" size="sm" />
                  <NeBadge v-if="group.ssl_profile" :text="'SSL: ' + group.ssl_profile" kind="info" size="sm" />
                </div>
              </NeTableCell>
              <NeTableCell>
                <div class="flex gap-2">
                  <NeButton kind="tertiary" size="sm" @click="openEditGroup(group)">
                    <FontAwesomeIcon :icon="['fas', 'pen-to-square']" class="h-4 w-4" />
                  </NeButton>
                  <NeButton kind="tertiary" size="sm" @click="openDeleteProfile(group)">
                    <FontAwesomeIcon :icon="['fas', 'trash']" class="h-4 w-4" />
                  </NeButton>
                </div>
              </NeTableCell>
            </NeTableRow>
          </NeTableBody>
        </NeTable>
      </template>
    </template>

    <CreateOrEditProfileDrawer
      :is-shown="showProfileDrawer"
      :editing="editingProfile"
      :profile-types="profileTypes"
      @close="showProfileDrawer = false"
      @saved="fetchData" />

    <CreateOrEditProfileGroupDrawer
      :is-shown="showGroupDrawer"
      :editing="editingGroup"
      :profiles="profiles"
      @close="showGroupDrawer = false"
      @saved="fetchData" />

    <DeleteProfileModal
      :visible="showDeleteModal"
      :item="deletingProfile"
      @close="showDeleteModal = false"
      @deleted="fetchData" />
  </div>
</template>
