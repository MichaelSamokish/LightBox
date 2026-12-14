<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '../i18n'
import { selection, sensors, shapes, sources } from '../simulation'
import AppIcon from './AppIcon.vue'
import Panel from './Panel.vue'
import SensorInspector from './SensorInspector.vue'
import ShapeInspector from './ShapeInspector.vue'
import SourceInspector from './SourceInspector.vue'

const { t } = useI18n()

const selectedShape = computed(() => {
  const current = selection.value
  if (current?.kind !== 'shape') {
    return null
  }
  return shapes.find((shape) => shape.id === current.id) ?? null
})

const selectedSource = computed(() => {
  const current = selection.value
  if (current?.kind !== 'source') {
    return null
  }
  return sources.find((source) => source.id === current.id) ?? null
})

const selectedSensor = computed(() => {
  const current = selection.value
  if (current?.kind !== 'sensor') {
    return null
  }
  return sensors.find((sensor) => sensor.id === current.id) ?? null
})
</script>

<template>
  <Panel :title="t('panelProperties')" icon="sliders">
    <ShapeInspector v-if="selectedShape" :shape="selectedShape" />
    <SourceInspector v-else-if="selectedSource" :source="selectedSource" />
    <SensorInspector v-else-if="selectedSensor" :sensor="selectedSensor" />

    <div v-else class="empty">
      <AppIcon name="cursor" :size="22" />
      <span>{{ t('noSelection') }}</span>
      <span class="empty__hint">{{ t('noSelectionHint') }}</span>
    </div>
  </Panel>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 180px;
  padding: 24px 16px;
  color: var(--text-secondary);
  text-align: center;
}

.empty svg {
  color: var(--text-muted);
}

.empty__hint {
  max-width: 220px;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.45;
}
</style>
