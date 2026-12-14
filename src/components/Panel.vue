<script setup lang="ts">
import AppIcon, { type IconName } from './AppIcon.vue'

withDefaults(
  defineProps<{
    title?: string
    icon?: IconName
    variant?: 'glass' | 'viewport'
    bodyScroll?: boolean
  }>(),
  {
    variant: 'glass',
    bodyScroll: true,
  },
)
</script>

<template>
  <section class="panel glass-surface" :class="`panel--${variant}`">
    <header v-if="title || $slots.actions" class="panel__header">
      <div v-if="title" class="panel__heading">
        <AppIcon v-if="icon" :name="icon" :size="14" class="panel__icon" />
        <h2 class="panel__title">{{ title }}</h2>
      </div>
      <div v-if="$slots.actions" class="panel__actions">
        <slot name="actions" />
      </div>
    </header>

    <div class="panel__body" :class="{ 'panel__body--static': !bodyScroll }">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.panel__header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 40px;
  padding: 0 12px;
}

.panel__heading {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.panel__icon {
  flex: 0 0 auto;
  color: var(--text-secondary);
}

.panel__title {
  color: var(--text);
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.04em;
}

.panel__actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.panel__body {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 12px;
  overflow-y: auto;
}

.panel__body--static {
  overflow: hidden;
}

.panel.panel--viewport {
  background: var(--bg-viewport);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.panel.panel--viewport .panel__body {
  display: grid;
  place-items: center;
  padding: 0;
  overflow: hidden;
}
</style>
