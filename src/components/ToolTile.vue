<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'

withDefaults(
  defineProps<{
    icon: IconName
    label: string
    active?: boolean
  }>(),
  {
    active: false,
  },
)

const emit = defineEmits<{
  select: []
}>()
</script>

<template>
  <button
    type="button"
    class="tool-tile"
    :class="{ 'is-active': active }"
    :aria-pressed="active"
    @click="emit('select')"
  >
    <AppIcon :name="icon" :size="20" />
    <span class="tool-tile__label">{{ label }}</span>
  </button>
</template>

<style scoped>
.tool-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 72px;
  padding: 8px 4px;
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  background: var(--surface);
  color: var(--text-secondary);
  transition:
    color 160ms ease,
    background 160ms ease,
    border-color 160ms ease;
}

.tool-tile:hover {
  color: var(--text);
  background: var(--bg-hover);
}

.tool-tile.is-active {
  color: var(--text);
  background: var(--bg-active);
  border-color: var(--accent-border);
}

.tool-tile.is-active svg {
  color: var(--accent-primary);
}

.tool-tile__label {
  font-size: 11px;
  line-height: 1.2;
  white-space: nowrap;
}
</style>
