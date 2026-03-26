<!--
  Copyright (C) 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.
  DPI Policy — Not available on standalone routers. Requires SD-WAN Controller.
-->

<script setup lang="ts">
import { NeEmptyState } from '@nethesis/vue-components'
</script>

<template>
  <div>
    <NeEmptyState
      title="DPI Policy Not Available"
      description="Application control policies require the SD-WAN Controller. On standalone routers, use DPI Rules to block applications by interface."
      :icon="['fas', 'shield-halved']"
    />
  </div>
</template>
