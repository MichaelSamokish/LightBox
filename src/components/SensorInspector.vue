<script setup lang="ts">
import { computed, ref } from 'vue'
import { DOMAIN_HEIGHT_UM, DOMAIN_WIDTH_UM } from '../engine/config'
import type { LineSensor, PointSensor, Sensor } from '../engine/types'
import { useI18n } from '../i18n'
import { recordAction, removeSelection } from '../simulation'
import ControlRow from './ControlRow.vue'
import SectionToggle from './SectionToggle.vue'
import SliderControl from './SliderControl.vue'
import SwitchControl from './SwitchControl.vue'

const props = defineProps<{
  sensor: Sensor
}>()

const { t } = useI18n()

const open = ref(true)

const point = computed<PointSensor | null>(() =>
  props.sensor.kind === 'point' ? props.sensor : null,
)
const line = computed<LineSensor | null>(() =>
  props.sensor.kind === 'line' ? props.sensor : null,
)

const kindLabel = computed(() =>
  props.sensor.kind === 'point' ? t('sensorKindPoint') : t('sensorKindLine'),
)

const hint = computed(() =>
  props.sensor.kind === 'point' ? t('sensorPointHint') : t('sensorLineHint'),
)

function axis(
  key: 'position' | 'from' | 'to',
  component: 'x' | 'y',
) {
  return computed({
    get: () => {
      if (key === 'position') {
        return props.sensor.kind === 'point' ? props.sensor.position[component] : 0
      }
      return props.sensor.kind === 'line' ? props.sensor[key][component] : 0
    },
    set: (value: number) => {
      if (key === 'position') {
        if (props.sensor.kind === 'point') {
          props.sensor.position[component] = value
        }
        return
      }
      if (props.sensor.kind === 'line') {
        props.sensor[key][component] = value
      }
    },
  })
}

const positionX = axis('position', 'x')
const positionY = axis('position', 'y')
const startX = axis('from', 'x')
const startY = axis('from', 'y')
const endX = axis('to', 'x')
const endY = axis('to', 'y')

const length = computed(() => {
  const sensor = line.value
  return sensor ? Math.hypot(sensor.to.x - sensor.from.x, sensor.to.y - sensor.from.y) : 0
})

const enabled = computed({
  get: () => props.sensor.enabled,
  set: (value: boolean) => {
    props.sensor.enabled = value
    recordAction('actionEditSensor')
  },
})

function onDelete() {
  removeSelection()
}
</script>

<template>
  <div class="sections">
    <section class="section">
      <SectionToggle :title="t('sectionSensor')" :open="open" @toggle="open = !open" />

      <div v-show="open" class="section__body">
        <p class="kind">{{ kindLabel }}</p>

        <template v-if="point">
          <ControlRow :label="t('positionX')">
            <template #value>{{ positionX.toFixed(2) }} µm</template>
            <SliderControl
              v-model="positionX"
              :min="0"
              :max="DOMAIN_WIDTH_UM"
              :step="0.01"
              :label="t('positionX')"
              @change="recordAction('actionEditSensor')"
            />
          </ControlRow>

          <ControlRow :label="t('positionY')">
            <template #value>{{ positionY.toFixed(2) }} µm</template>
            <SliderControl
              v-model="positionY"
              :min="0"
              :max="DOMAIN_HEIGHT_UM"
              :step="0.01"
              :label="t('positionY')"
              @change="recordAction('actionEditSensor')"
            />
          </ControlRow>
        </template>

        <template v-if="line">
          <ControlRow :label="t('sensorStartX')">
            <template #value>{{ startX.toFixed(2) }} µm</template>
            <SliderControl
              v-model="startX"
              :min="0"
              :max="DOMAIN_WIDTH_UM"
              :step="0.01"
              :label="t('sensorStartX')"
              @change="recordAction('actionEditSensor')"
            />
          </ControlRow>

          <ControlRow :label="t('sensorStartY')">
            <template #value>{{ startY.toFixed(2) }} µm</template>
            <SliderControl
              v-model="startY"
              :min="0"
              :max="DOMAIN_HEIGHT_UM"
              :step="0.01"
              :label="t('sensorStartY')"
              @change="recordAction('actionEditSensor')"
            />
          </ControlRow>

          <ControlRow :label="t('sensorEndX')">
            <template #value>{{ endX.toFixed(2) }} µm</template>
            <SliderControl
              v-model="endX"
              :min="0"
              :max="DOMAIN_WIDTH_UM"
              :step="0.01"
              :label="t('sensorEndX')"
              @change="recordAction('actionEditSensor')"
            />
          </ControlRow>

          <ControlRow :label="t('sensorEndY')">
            <template #value>{{ endY.toFixed(2) }} µm</template>
            <SliderControl
              v-model="endY"
              :min="0"
              :max="DOMAIN_HEIGHT_UM"
              :step="0.01"
              :label="t('sensorEndY')"
              @change="recordAction('actionEditSensor')"
            />
          </ControlRow>

          <ControlRow :label="t('sensorLength')">
            <template #value>{{ length.toFixed(2) }} µm</template>
          </ControlRow>
        </template>

        <ControlRow :label="t('sensorEnabled')" inline>
          <SwitchControl v-model="enabled" :label="t('sensorEnabled')" />
        </ControlRow>

        <p class="hint">{{ hint }}</p>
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

.kind {
  color: var(--sensor);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.hint {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.4;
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
