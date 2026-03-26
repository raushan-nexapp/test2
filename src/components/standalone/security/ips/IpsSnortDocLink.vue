<!--
  Copyright (C) 2025 Nethesis S.r.l.
  SPDX-License-Identifier: GPL-3.0-or-later
-->

<script setup lang="ts">
defineProps<{
  gid: string
  sid: string
}>()
</script>

<template>
  <span class="font-mono text-sm">{{ `${gid}:${sid}` }}</span>
</template>
