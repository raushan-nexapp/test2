<script setup lang="ts">
defineProps<{
  seconds: number
}>()

const formatTime = (s: number) => {
  const m = Math.floor(s / 60).toString().padStart(2, "0")
  const sec = (s % 60).toString().padStart(2, "0")
  return `${m}:${sec}`
}
</script>

<template>
  <div class="overlay">
    <div class="modal">
      <div class="spinner"></div>

      <h3>Lost connection to router – {{ formatTime(seconds) }}</h3>
      <p>Attempting to reconnect</p>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(240, 240, 240, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 99999;
}

.modal {
  background: white;
  padding: 28px 36px;
  border-radius: 6px;
  text-align: center;
  width: 360px;
  box-shadow: 0 10px 40px rgba(0,0,0,.2);
}

.spinner {
  width: 36px;
  height: 36px;
  margin: 0 auto 16px;
  border: 4px solid #e5e7eb;
  border-top-color: #16a34a;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
