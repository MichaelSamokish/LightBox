<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import type { Sensor } from '../engine/types'
import { useI18n } from '../i18n'
import {
  enabledLineSensors,
  enabledPointSensors,
  probeReadback,
  recordAction,
  selection,
  sensors,
} from '../simulation'
import AppIcon from './AppIcon.vue'
import Panel from './Panel.vue'
import SensorChart, { type ChartSensor } from './SensorChart.vue'
import SensorRow from './SensorRow.vue'

const { t } = useI18n()

const POINT_HISTORY = 96

/** Latest samples per sensor id. Point entries grow over time; line entries are spatial. */
const history = shallowRef<Record<string, number[]>>({})

watch(
  probeReadback,
  (readback) => {
    if (!readback) {
      return
    }
    const next = { ...history.value }
    const pointSensors = enabledPointSensors()
    const lineSensors = enabledLineSensors()

    for (let index = 0; index < pointSensors.length && index < readback.pointCount; index++) {
      const sensor = pointSensors[index]
      const intensity = readback.points[index * 2 + 1] ?? 0
      const previous = next[sensor.id] ?? []
      next[sensor.id] = [...previous.slice(-(POINT_HISTORY - 1)), intensity]
    }

    for (let index = 0; index < lineSensors.length && index < readback.lineCount; index++) {
      const sensor = lineSensors[index]
      const raw = readback.lines[index]
      if (!raw) {
        continue
      }
      const samples: number[] = []
      for (let sample = 1; sample < raw.length; sample += 2) {
        samples.push(raw[sample] ?? 0)
      }
      next[sensor.id] = samples
    }

    history.value = next
  },
  { immediate: true },
)

watch(
  sensors,
  () => {
    const ids = new Set(sensors.map((sensor) => sensor.id))
    const next: Record<string, number[]> = {}
    for (const [id, samples] of Object.entries(history.value)) {
      if (ids.has(id)) {
        next[id] = samples
      }
    }
    history.value = next
  },
  { deep: true },
)

const sensorLabel = (name: string) => t('sensor', { name })

function formatIntensity(value: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  if (value <= 0) {
    return '0'
  }
  if (value >= 0.01) {
    return value.toFixed(2)
  }
  if (value >= 0.0001) {
    return value.toFixed(4)
  }
  return value.toExponential(1)
}

function peak(samples: number[]): number {
  let max = 0
  for (const value of samples) {
    if (Number.isFinite(value) && value > max) {
      max = value
    }
  }
  return max
}

const chartSensors = computed<ChartSensor[]>(() =>
  sensors
    .filter((sensor) => sensor.enabled)
    .map((sensor) => {
      const samples = history.value[sensor.id] ?? []
      const last = samples.length > 0 ? samples[samples.length - 1] : 0
      return {
        id: sensor.id,
        kind: sensor.kind,
        label: sensorLabel(sensor.name),
        value: formatIntensity(sensor.kind === 'line' ? peak(samples) : last),
        samples,
      }
    }),
)

const anyEnabled = computed(() => chartSensors.value.length > 0)

function isSelected(id: string): boolean {
  return selection.value?.kind === 'sensor' && selection.value.id === id
}

function selectSensor(id: string) {
  selection.value = { kind: 'sensor', id }
}

function toggleSensor(sensor: Sensor, value: boolean) {
  if (sensor.enabled === value) {
    return
  }
  sensor.enabled = value
  recordAction('actionEditSensor')
}
</script>

<template>
  <Panel :title="t('panelSensors')" icon="activity" :body-scroll="false">
    <div class="sensors">
      <aside class="sensor-list">
        <SensorRow
          v-for="sensor in sensors"
          :key="sensor.id"
          :model-value="sensor.enabled"
          :label="sensorLabel(sensor.name)"
          :toggle-label="t('toggleSensor', { name: sensor.name })"
          :selected="isSelected(sensor.id)"
          @update:model-value="toggleSensor(sensor, $event)"
          @select="selectSensor(sensor.id)"
        />
      </aside>

      <div class="charts">
        <template v-if="anyEnabled">
          <SensorChart
            v-for="sensor in chartSensors"
            :key="sensor.id"
            :sensor="sensor"
          />
        </template>

        <div v-else class="charts-empty">
          <AppIcon name="activity" :size="24" />
          <span>{{ t('noSensors') }}</span>
        </div>
      </div>
    </div>
  </Panel>
</template>

<style scoped>
.sensors {
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  gap: 12px;
  height: 100%;
  min-height: 0;
}

.sensor-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  padding-right: 12px;
  border-right: 1px solid var(--border);
  overflow-y: auto;
}

.charts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: minmax(122px, 1fr);
  gap: 10px;
  min-height: 0;
  padding-right: 4px;
  overflow-y: auto;
}

@media (max-width: 1024px) {
  .charts {
    grid-template-columns: 1fr;
  }
}

.charts-empty {
  display: flex;
  grid-column: 1 / -1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
  color: var(--text-secondary);
  font-size: 12px;
}

.charts-empty svg {
  color: var(--text-muted);
}
</style>
