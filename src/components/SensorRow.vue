<script setup lang="ts">
import SwitchControl from './SwitchControl.vue'

const props = defineProps<{
  label: string
  toggleLabel?: string
  selected?: boolean
}>()

const emit = defineEmits<{
  select: []
}>()

const enabled = defineModel<boolean>({ required: true })
</script>

<template>
  <div
    class="sensor-row"
    :class="{ 'is-on': enabled, 'is-selected': props.selected }"
    @click="emit('select')"
  >
    <span class="sensor-row__dot" aria-hidden="true" />
    <span class="sensor-row__label">{{ props.label }}</span>
    <span class="sensor-row__switch" @click.stop>
      <SwitchControl v-model="enabled" :label="props.toggleLabel ?? props.label" />
    </span>
  </div>
</template>

<style scoped>
.sensor-row {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 8px;
  border-radius: var(--radius-input);
  background: var(--surface);
  cursor: pointer;
  transition: background 160ms ease;
}

.sensor-row:hover {
  background: var(--bg-hover);
}

.sensor-row.is-on {
  background: var(--surface-2);
}

.sensor-row.is-selected {
  box-shadow: inset 0 0 0 1px var(--sensor);
}

.sensor-row__switch {
  display: inline-flex;
}

.sensor-row__dot {
  width: 6px;
  height: 6px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--text-muted);
}

.sensor-row.is-on .sensor-row__dot {
  background: var(--sensor);
  box-shadow: 0 0 8px rgba(var(--sensor-rgb), 0.5);
}

.sensor-row__label {
  flex: 1;
  color: var(--text-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.sensor-row.is-on .sensor-row__label {
  color: var(--text);
}
</style>
