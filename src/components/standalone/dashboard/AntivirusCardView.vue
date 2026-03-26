<!--
    Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
-->

<script lang="ts" setup>
import { ref, onMounted, onUnmounted, computed } from "vue";
import { NeCard, NeLink, NeSkeleton, NeBadge, getAxiosErrorMessage } from "@nethesis/vue-components";
import { useI18n } from "vue-i18n";
import { getStandaloneRoutePrefix } from "@/lib/router";
import { ubusCall } from "@/lib/standalone/ubus";
import { faCheck, faXmark } from "@fortawesome/free-solid-svg-icons";

const REFRESH_INTERVAL = 20000 + Math.random() * 10000;

const { t } = useI18n();
const intervalId = ref<number | null>(null);

const loading = ref(true);
const errorTitle = ref<string>();
const errorDescription = ref<string>();

const avStatus = ref<any>(null);

async function fetchAntivirusStatus() {
  loading.value = true;
  try {
    const res = await ubusCall("ns.antivirus", "get-status", {});
    avStatus.value = res.data;
    errorTitle.value = "";
    errorDescription.value = "";
  } catch (err: any) {
    avStatus.value = null;
    errorTitle.value = t("standalone.antivirus.failed_to_fetch_info");
    errorDescription.value = t(getAxiosErrorMessage(err));
  } finally {
    loading.value = false;
  }
}

const isRunning = computed(() => avStatus.value?.running === true);
const badgeKind = computed(() => (isRunning.value ? "success" : "secondary"));
const badgeText = computed(() => (isRunning.value ? t("common.running") : t("common.stopped")));
const badgeIcon = computed(() => (isRunning.value ? faCheck : faXmark));

onMounted(() => {
  fetchAntivirusStatus();
  intervalId.value = window.setInterval(fetchAntivirusStatus, REFRESH_INTERVAL);
});

onUnmounted(() => {
  if (intervalId.value) clearInterval(intervalId.value);
});
</script>

<template>
  <NeCard
    :error-title="errorTitle"
    :error-description="errorDescription"
    :loading="loading"
    :skeleton-lines="2"
    :icon="['fas', 'shield-virus']"
  >
    <template #title>
      <NeLink
        class="text-primary-900"
        @click="$router.push(`${getStandaloneRoutePrefix($route)}/security/antivirus`)"
      >
        {{ t("standalone.antivirus.title") }}
      </NeLink>
    </template>

    <NeSkeleton v-if="loading" />

    <div v-else class="space-y-2">
      <NeBadge :kind="badgeKind" :text="badgeText" :icon="badgeIcon" />
      <div v-if="avStatus" class="flex flex-wrap gap-2">
        <NeBadge v-if="avStatus.signature_version" :text="`Sigs: ${avStatus.signature_version}`" kind="secondary" />
        <NeBadge v-if="avStatus.quarantine_count > 0" :text="`Quarantine: ${avStatus.quarantine_count}`" kind="warning" />
      </div>
    </div>
  </NeCard>
</template>
