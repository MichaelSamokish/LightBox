<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'

withDefaults(
  defineProps<{
    icon: IconName
    label: string
    active?: boolean
    disabled?: boolean
    tooltipAlign?: 'center' | 'start' | 'end'
  }>(),
  {
    active: false,
    disabled: false,
    tooltipAlign: 'center',
  },
)

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()
</script>

<template>
  <button
    type="button"
    class="toolbar-button"
    :class="{
      'is-active': active,
      'toolbar-button--tip-start': tooltipAlign === 'start',
      'toolbar-button--tip-end': tooltipAlign === 'end',
    }"
    :disabled="disabled"
    :aria-label="label"
    @click="emit('click', $event)"
  >
    <AppIcon :name="icon" :size="18" />
    <span class="toolbar-button__tooltip" role="tooltip">{{ label }}</span>
  </button>
</template>

<style scoped>
.toolbar-button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  color: var(--text-secondary);
  transition:
    color 160ms ease,
    background 160ms ease,
    border-color 160ms ease;
}

.toolbar-button:hover {
  color: var(--text);
  background: var(--bg-hover);
}

.toolbar-button.is-active {
  color: var(--text);
  background: var(--bg-active);
  border-color: var(--accent-border);
}

.toolbar-button:disabled {
  cursor: default;
  opacity: 0.4;
}

.toolbar-button:disabled:hover {
  color: var(--text-secondary);
  background: transparent;
}

.toolbar-button__tooltip {
  --tooltip-x: -50%;

  display: none;
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  z-index: 50;
  padding: 6px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-input);
  background: var(--tooltip-bg);
  color: var(--text);
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: translate(var(--tooltip-x), -3px);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.toolbar-button--tip-start .toolbar-button__tooltip {
  --tooltip-x: 0;

  left: 0;
}

.toolbar-button--tip-end .toolbar-button__tooltip {
  --tooltip-x: 0;

  right: 0;
  left: auto;
}

.toolbar-button:hover .toolbar-button__tooltip,
.toolbar-button:focus-visible .toolbar-button__tooltip {
  display: block;
  animation: tooltip-in 120ms ease 250ms both;
}

@keyframes tooltip-in {
  from {
    opacity: 0;
    transform: translate(var(--tooltip-x), -3px);
  }

  to {
    opacity: 1;
    transform: translate(var(--tooltip-x), 0);
  }
}
</style>
