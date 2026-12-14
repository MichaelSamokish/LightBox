<script setup lang="ts">
import { computed } from 'vue'
import { RESOLUTION_ORDER } from '../engine/config'
import type { Colormap, ResolutionPreset, ViewMode } from '../engine/types'
import { useI18n, type MessageKey } from '../i18n'
import { resolution, simParams, viewParams } from '../simulation'
import AppIcon from './AppIcon.vue'
import ControlRow from './ControlRow.vue'
import SelectControl from './SelectControl.vue'
import SliderControl from './SliderControl.vue'

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()

const colorMaps: Colormap[] = ['ocean', 'violet', 'thermal']
const viewModes: ViewMode[] = ['amplitude', 'intensity']
const resolutionKeys: Record<ResolutionPreset, MessageKey> = {
  '720p': 'res720p',
  '1080p': 'res1080p',
  '1440p': 'res1440p',
  '4k': 'res4k',
}

const colorMapOptions = computed(() => [
  { value: 'ocean', label: t('colorOcean') },
  { value: 'violet', label: t('colorViolet') },
  { value: 'thermal', label: t('colorThermal') },
])

const modeOptions = computed(() => [
  { value: 'amplitude', label: t('modeAmplitude') },
  { value: 'intensity', label: t('modeIntensity') },
])

const resolutionOptions = computed(() =>
  RESOLUTION_ORDER.map((preset) => ({
    value: preset,
    label: t(resolutionKeys[preset]),
  })),
)

const colorMap = computed<string>({
  get: () => viewParams.colormap,
  set: (value) => {
    if (colorMaps.includes(value as Colormap)) {
      viewParams.colormap = value as Colormap
    }
  },
})

const viewMode = computed<string>({
  get: () => viewParams.mode,
  set: (value) => {
    if (viewModes.includes(value as ViewMode)) {
      viewParams.mode = value as ViewMode
    }
  },
})

const resolutionValue = computed<string>({
  get: () => resolution.value,
  set: (value) => {
    if (RESOLUTION_ORDER.includes(value as ResolutionPreset)) {
      resolution.value = value as ResolutionPreset
    }
  },
})
</script>

<template>
  <div class="menu" role="dialog" :aria-label="t('simulationSettings')">
    <header class="menu__header">
      <span class="menu__title">{{ t('simulationSettings') }}</span>
      <button
        class="menu__close"
        type="button"
        :aria-label="t('close')"
        @click="emit('close')"
      >
        <AppIcon name="x" :size="14" />
      </button>
    </header>

    <section class="menu__section">
      <h3 class="menu__section-title">{{ t('sectionSimulation') }}</h3>

      <ControlRow :label="t('speed')">
        <template #value>{{ simParams.speed.toFixed(1) }}×</template>
        <SliderControl
          v-model="simParams.speed"
          :min="0.1"
          :max="3"
          :step="0.1"
          :label="t('speed')"
        />
      </ControlRow>

      <ControlRow :label="t('damping')">
        <template #value>{{ simParams.damping.toFixed(2) }}</template>
        <SliderControl
          v-model="simParams.damping"
          :min="0"
          :max="1"
          :step="0.01"
          :label="t('damping')"
        />
      </ControlRow>

      <ControlRow :label="t('scatterScale')">
        <template #value>{{ simParams.scatterScale.toFixed(1) }} µm</template>
        <SliderControl
          v-model="simParams.scatterScale"
          :min="1"
          :max="20"
          :step="0.5"
          :label="t('scatterScale')"
        />
      </ControlRow>
    </section>

    <section class="menu__section">
      <h3 class="menu__section-title">{{ t('sectionView') }}</h3>

      <ControlRow :label="t('viewMode')" inline>
        <SelectControl v-model="viewMode" :options="modeOptions" :label="t('viewMode')" />
      </ControlRow>

      <ControlRow :label="t('colorMap')" inline>
        <SelectControl
          v-model="colorMap"
          :options="colorMapOptions"
          :label="t('colorMap')"
        />
      </ControlRow>

      <ControlRow :label="t('resolution')" inline>
        <SelectControl
          v-model="resolutionValue"
          :options="resolutionOptions"
          :label="t('resolution')"
        />
      </ControlRow>

      <ControlRow :label="t('amplitudeGain')">
        <template #value>{{ viewParams.amplitudeGain.toFixed(1) }}</template>
        <SliderControl
          v-model="viewParams.amplitudeGain"
          :min="0.5"
          :max="20"
          :step="0.5"
          :label="t('amplitudeGain')"
        />
      </ControlRow>

      <ControlRow :label="t('intensityGain')">
        <template #value>{{ viewParams.intensityGain.toFixed(1) }}</template>
        <SliderControl
          v-model="viewParams.intensityGain"
          :min="0.5"
          :max="20"
          :step="0.5"
          :label="t('intensityGain')"
        />
      </ControlRow>
    </section>
  </div>
</template>

<style scoped>
.menu {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.menu__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--divider);
}

.menu__title {
  color: var(--text);
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.menu__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--text-secondary);
  transition:
    color 160ms ease,
    background 160ms ease;
}

.menu__close:hover {
  color: var(--text);
  background: var(--bg-hover);
}

.menu__section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border-bottom: 1px solid var(--divider);
}

.menu__section-title {
  color: var(--text-muted);
  font-family: var(--font-display);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
</style>
