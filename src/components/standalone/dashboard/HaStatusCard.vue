<!-- Copyright (c) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved. -->
<script lang="ts" setup>
import { ref, onMounted, onUnmounted, computed } from "vue";
import { NeCard, NeLink, NeSkeleton, NeBadge } from "@nethesis/vue-components";
import { useI18n } from "vue-i18n";
import { getStandaloneRoutePrefix } from "@/lib/router";
import { useHaStatusStore } from "@/stores/standalone/haStatus";

// FontAwesome icons
import { faCheck, faXmark } from "@fortawesome/free-solid-svg-icons";

const REFRESH_INTERVAL = 20000 + Math.random() * 10000;

const { t } = useI18n();
const haStore = useHaStatusStore();
const intervalId = ref<number | null>(null);

// Badge computeds
const badgeKind = computed(() => (haStore.isActive ? "success" : "secondary"));
const badgeText = computed(() => (haStore.isActive ? t("Active") : t("Inactive")));
const badgeIcon = computed(() => (haStore.isActive ? faCheck : faXmark));

// Role display
const roleText = computed(() => {
  if (haStore.role === "master" || haStore.state === "master") return "Primary";
  if (haStore.role === "backup" || haStore.state === "backup") return "Backup";
  return "";
});

// Last sync time formatted
const lastSyncFormatted = computed(() => {
  if (!haStore.lastSyncTime) return "";
  const date = new Date(haStore.lastSyncTime * 1000);
  return date.toLocaleString();
});

// Lifecycle hooks
onMounted(() => {
  haStore.fetchStatus();
  intervalId.value = window.setInterval(() => haStore.fetchStatus(), REFRESH_INTERVAL);
});

onUnmounted(() => {
  if (intervalId.value) clearInterval(intervalId.value);
});
</script>

<template>
  <NeCard :loading="haStore.loading" :skeleton-lines="2" :icon="['fas', 'server']">
    <template #title>
      <NeLink @click="$router.push(`${getStandaloneRoutePrefix($route)}/ha/ns-ha`)" class="text-primary-900">
        {{ t("High Availability") }}
      </NeLink>
    </template>

    <NeSkeleton v-if="haStore.loading" />

    <div v-else class="space-y-3">
      <NeBadge :icon="badgeIcon" :text="badgeText" :kind="badgeKind" />

      <template v-if="haStore.isConfigured">
        <div v-if="roleText" class="text-sm text-gray-600 dark:text-gray-400">
          Role: <span class="font-medium text-gray-900 dark:text-white">{{ roleText }}</span>
        </div>
        <div v-if="lastSyncFormatted" class="text-sm text-gray-500 dark:text-gray-400">
          Last sync: {{ lastSyncFormatted }}
        </div>
      </template>
    </div>
  </NeCard>
</template>
