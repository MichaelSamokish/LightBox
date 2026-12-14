<script lang="ts">
export interface ChartSensor {
  id: string
  label: string
  value: string
  samples: number[]
  kind: 'point' | 'line'
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  sensor: ChartSensor
}>()

const fillId = computed(() => `sensor-fill-${props.sensor.id}`)
const lineId = computed(() => `sensor-line-${props.sensor.id}`)

const linePoints = computed(() => {
  const data = props.sensor.samples
  if (data.length < 2) {
    return '0,28 100,28'
  }
  let max = 0
  for (const value of data) {
    if (Number.isFinite(value) && value > max) {
      max = value
    }
  }
  const scale = max > 1e-9 ? max : 1
  const top = 4
  const bottom = 27
  const span = bottom - top
  const step = 100 / (data.length - 1)
  return data
    .map((value, index) => {
      const x = index * step
      const normalized = Number.isFinite(value) ? Math.min(Math.max(value / scale, 0), 1) : 0
      const y = bottom - normalized * span
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
})

const areaPoints = computed(() => `${linePoints.value} 100,30 0,30`)
</script>

<template>
  <article class="chart-card">
    <header class="chart-card__header">
      <h3 class="chart-card__title">{{ sensor.label }}</h3>
      <span class="chart-card__value">{{ sensor.value }}</span>
    </header>

    <svg
      class="chart-card__svg"
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient :id="fillId" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--sensor)" stop-opacity="0.28" />
          <stop offset="100%" stop-color="var(--sensor)" stop-opacity="0" />
        </linearGradient>
        <linearGradient :id="lineId" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="var(--sensor)" />
          <stop offset="100%" stop-color="var(--accent-secondary)" />
        </linearGradient>
      </defs>

      <path
        v-for="y in [6, 12, 18, 24]"
        :key="`h-${y}`"
        :d="`M0 ${y}H100`"
        class="chart-card__grid"
      />
      <path
        v-for="x in [20, 40, 60, 80]"
        :key="`v-${x}`"
        :d="`M${x} 0V30`"
        class="chart-card__grid"
      />

      <polygon :points="areaPoints" :fill="`url(#${fillId})`" />
      <polyline
        :points="linePoints"
        fill="none"
        :stroke="`url(#${lineId})`"
        class="chart-card__line"
      />
    </svg>
  </article>
</template>

<style scoped>
.chart-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: 100%;
  min-height: 122px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface);
}

.chart-card__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.chart-card__title {
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
}

.chart-card__value {
  color: var(--text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.chart-card__svg {
  display: block;
  width: 100%;
  min-height: 0;
  flex: 1;
}

.chart-card__grid {
  stroke: var(--grid-line);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

.chart-card__line {
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
</style>
