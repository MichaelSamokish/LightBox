<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Source } from '../engine/types'
import { useI18n } from '../i18n'
import { recordAction, removeSelection } from '../simulation'
import ControlRow from './ControlRow.vue'
import SectionToggle from './SectionToggle.vue'
import SelectControl from './SelectControl.vue'
import SliderControl from './SliderControl.vue'

const props = defineProps<{
  source: Source
}>()

const { t } = useI18n()

const open = ref(true)

const sourceType = computed<string>({
  get: () => props.source.type,
  set: (value) => {
    if (value !== 'point' && value !== 'plane') {
      return
    }
    if (props.source.type === value) {
      return
    }
    props.source.type = value
    if (value === 'plane' && !props.source.direction) {
      props.source.direction = { x: 1, y: 0 }
    }
    recordAction('actionEditSource')
  },
})

const typeOptions = computed(() => [
  { value: 'point', label: t('pointSource') },
  { value: 'plane', label: t('planeSource') },
])

const positionX = computed({
  get: () => props.source.position.x,
  set: (value) => {
    props.source.position.x = value
  },
})

const positionY = computed({
  get: () => props.source.position.y,
  set: (value) => {
    props.source.position.y = value
  },
})

const directionX = computed({
  get: () => props.source.direction?.x ?? 1,
  set: (value) => {
    props.source.direction = { x: value, y: props.source.direction?.y ?? 0 }
  },
})

const directionY = computed({
  get: () => props.source.direction?.y ?? 0,
  set: (value) => {
    props.source.direction = { x: props.source.direction?.x ?? 1, y: value }
  },
})

const sigma = computed({
  get: () => props.source.sigma,
  set: (value) => {
    props.source.sigma = value
  },
})

const amplitude = computed({
  get: () => props.source.amplitude,
  set: (value) => {
    props.source.amplitude = value
  },
})

const phase = computed({
  get: () => Math.round((props.source.phase * 180) / Math.PI),
  set: (value) => {
    props.source.phase = (value * Math.PI) / 180
  },
})

const wavelength = computed({
  get: () => props.source.wavelengthNm,
  set: (value) => {
    props.source.wavelengthNm = value
  },
})

function onDelete() {
  removeSelection()
}
</script>

<template>
  <div class="sections">
    <section class="section">
      <SectionToggle :title="t('sectionSource')" :open="open" @toggle="open = !open" />

      <div v-show="open" class="section__body">
        <ControlRow :label="t('sourceType')" inline>
          <SelectControl
            v-model="sourceType"
            :options="typeOptions"
            :label="t('sourceType')"
          />
        </ControlRow>

        <ControlRow :label="t('positionX')">
          <template #value>{{ positionX.toFixed(2) }} µm</template>
          <SliderControl
            v-model="positionX"
            :min="0"
            :max="20"
            :step="0.01"
            :label="t('positionX')"
            @change="recordAction('actionEditSource')"
          />
        </ControlRow>

        <ControlRow :label="t('positionY')">
          <template #value>{{ positionY.toFixed(2) }} µm</template>
          <SliderControl
            v-model="positionY"
            :min="0"
            :max="11.25"
            :step="0.01"
            :label="t('positionY')"
            @change="recordAction('actionEditSource')"
          />
        </ControlRow>

        <template v-if="source.type === 'plane'">
          <ControlRow :label="t('directionX')">
            <template #value>{{ directionX.toFixed(2) }}</template>
            <SliderControl
              v-model="directionX"
              :min="-1"
              :max="1"
              :step="0.01"
              :label="t('directionX')"
              @change="recordAction('actionEditSource')"
            />
          </ControlRow>

          <ControlRow :label="t('directionY')">
            <template #value>{{ directionY.toFixed(2) }}</template>
            <SliderControl
              v-model="directionY"
              :min="-1"
              :max="1"
              :step="0.01"
              :label="t('directionY')"
              @change="recordAction('actionEditSource')"
            />
          </ControlRow>
        </template>

        <ControlRow :label="t('sigma')">
          <template #value>{{ sigma.toFixed(2) }} µm</template>
          <SliderControl
            v-model="sigma"
            :min="0.05"
            :max="2"
            :step="0.01"
            :label="t('sigma')"
            @change="recordAction('actionEditSource')"
          />
        </ControlRow>

        <ControlRow :label="t('amplitude')">
          <template #value>{{ amplitude.toFixed(2) }}</template>
          <SliderControl
            v-model="amplitude"
            :min="0"
            :max="2"
            :step="0.01"
            :label="t('amplitude')"
            @change="recordAction('actionEditSource')"
          />
        </ControlRow>

        <ControlRow :label="t('phase')">
          <template #value>{{ phase }}°</template>
          <SliderControl
            v-model="phase"
            :min="0"
            :max="360"
            :step="1"
            :label="t('phase')"
            @change="recordAction('actionEditSource')"
          />
        </ControlRow>

        <ControlRow :label="t('wavelength')">
          <template #value>{{ wavelength }} nm</template>
          <SliderControl
            v-model="wavelength"
            :min="380"
            :max="750"
            :step="1"
            :label="t('wavelength')"
            @change="recordAction('actionEditSource')"
          />
        </ControlRow>
      </div>
    </section>

    <button class="delete-button" type="button" @click="onDelete">
      {{ t('deleteSelection') }}
    </button>
  </div>
</template>

<style scoped>
.sections {
  display: flex;
  flex-direction: column;
}

.section {
  border-bottom: 1px solid var(--divider);
}

.section__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 2px 2px 14px;
}

.delete-button {
  align-self: flex-start;
  margin-top: 12px;
  padding: 7px 10px;
  border: 1px solid var(--danger-border);
  border-radius: var(--radius-input);
  color: var(--danger);
  font-size: 11px;
  transition:
    color 160ms ease,
    background 160ms ease,
    border-color 160ms ease;
}

.delete-button:hover {
  color: var(--danger-strong);
  background: var(--danger-bg);
  border-color: var(--danger);
}
</style>
