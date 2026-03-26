<script setup lang="ts">
import { onMounted, ref } from "vue";
import {
  NeHeading,
  NeButton,
  NeTable,
  NeTableHead,
  NeTableHeadCell,
  NeTableBody,
  NeTableRow,
  NeTableCell,
  NeInlineNotification,
  NeSkeleton,
} from "@nethesis/vue-components";
import { ubusCall } from "@/lib/standalone/ubus";
import { useNotificationsStore } from "@/stores/notifications";

interface QuarantineFile {
  name: string
  path?: string
  size?: number
  quarantined_at?: number
}

const files = ref<QuarantineFile[]>([]);
const loading = ref(true);
const error = ref("");
const notificationsStore = useNotificationsStore();

// Fetch list of quarantined files
const getLists = async () => {
  try {
    loading.value = true;
    error.value = "";
    const res = await ubusCall("ns.antivirus", "get-quarantine", {});
    const data = res.data;
    if (data && Array.isArray(data.files)) {
      files.value = data.files;
    } else {
      files.value = [];
    }
  } catch (err: any) {
    error.value = err?.message || "Failed to load quarantined files";
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  getLists();
});

// Delete quarantined file
const deleteFile = async (file: QuarantineFile) => {
  try {
    const res = await ubusCall("ns.antivirus", "delete-quarantine", {
      filename: file.name,
    });
    if (res.data?.error) {
      notificationsStore.createNotification({
        title: "Error",
        description: res.data.message || res.data.error,
        kind: "error",
      });
    } else {
      notificationsStore.createNotification({
        title: "Success",
        description: `File "${file.name}" deleted successfully.`,
        kind: "success",
      });
    }
    await getLists();
  } catch (err: any) {
    notificationsStore.createNotification({
      title: "Error",
      description: err?.message || "Failed to delete file.",
      kind: "error",
    });
  }
};

const formatSize = (bytes?: number) => {
  if (!bytes) return '-';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
};

const formatDate = (ts?: number) => {
  if (!ts) return '-';
  return new Date(ts * 1000).toLocaleString();
};
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-col justify-between md:flex-row md:items-center">
      <NeHeading tag="h3" class="mb-7">Quarantined Files</NeHeading>
    </div>

    <!-- Error notification -->
    <NeInlineNotification
      v-if="error"
      kind="error"
      title="Error"
      :description="error"
      class="mb-4"
    />

    <!-- Loading -->
    <NeSkeleton v-if="loading" :lines="5" size="lg" />

    <!-- Table -->
    <template v-else>
      <NeTable cardBreakpoint="md" class="mt-2">
        <NeTableHead>
          <NeTableHeadCell>#</NeTableHeadCell>
          <NeTableHeadCell>File Name</NeTableHeadCell>
          <NeTableHeadCell>Size</NeTableHeadCell>
          <NeTableHeadCell>Quarantined At</NeTableHeadCell>
          <NeTableHeadCell>Actions</NeTableHeadCell>
        </NeTableHead>
        <NeTableBody>
          <NeTableRow v-for="(file, index) in files" :key="index">
            <NeTableCell>{{ index + 1 }}</NeTableCell>
            <NeTableCell>{{ file.name }}</NeTableCell>
            <NeTableCell>{{ formatSize(file.size) }}</NeTableCell>
            <NeTableCell>{{ formatDate(file.quarantined_at) }}</NeTableCell>
            <NeTableCell>
              <NeButton
                kind="tertiary"
                size="sm"
                @click.prevent="deleteFile(file)"
              >
                Delete
              </NeButton>
            </NeTableCell>
          </NeTableRow>
        </NeTableBody>
      </NeTable>

      <!-- Empty state -->
      <div v-if="files.length === 0" class="mt-4 text-sm text-gray-500">
        No quarantined files found.
      </div>
    </template>
  </div>
</template>
