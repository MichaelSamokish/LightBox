<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{
  title: string
  open: boolean
}>()

const emit = defineEmits<{
  toggle: []
}>()
</script>

<template>
  <button
    type="button"
    class="section-toggle"
    :aria-expanded="open"
    @click="emit('toggle')"
  >
    <span>{{ title }}</span>
    <AppIcon
      name="chevron"
      :size="14"
      class="section-toggle__chevron"
      :class="{ 'is-open': open }"
    />
  </button>
</template>

<style scoped>
.section-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 34px;
  padding: 0 2px;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  transition: color 160ms ease;
}

.section-toggle:hover {
  color: var(--text);
}

.section-toggle__chevron {
  color: var(--text-muted);
  transition: transform 160ms ease;
}

.section-toggle__chevron.is-open {
  transform: rotate(180deg);
}
</style>
