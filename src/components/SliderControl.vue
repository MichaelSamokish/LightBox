<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    min?: number
    max?: number
    step?: number
    label?: string
  }>(),
  {
    min: 0,
    max: 1,
    step: 1,
  },
)

const model = defineModel<number>({ required: true })

const emit = defineEmits<{
  change: [event: Event]
}>()

const progress = computed(() => {
  const span = props.max - props.min
  if (span <= 0) {
    return '0%'
  }
  const ratio = (Number(model.value) - props.min) / span
  return `${Math.min(1, Math.max(0, ratio)) * 100}%`
})

const sliderStyle = computed(() => ({
  '--slider-progress': progress.value,
}))

function onInput(event: Event) {
  model.value = Number((event.target as HTMLInputElement).value)
}
</script>

<template>
  <input
    :value="model"
    class="slider"
    type="range"
    :min="min"
    :max="max"
    :step="step"
    :aria-label="label"
    :style="sliderStyle"
    @input="onInput"
    @change="emit('change', $event)"
  />
</template>

<style scoped>
.slider {
  width: 100%;
  height: 16px;
  margin: 0;
  background: transparent;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
}

.slider::-webkit-slider-runnable-track {
  height: 8px;
  border-radius: 2px;
  background-color: var(--track);
  background-image: linear-gradient(90deg, var(--accent-primary), var(--accent-secondary));
  background-repeat: no-repeat;
  background-size: var(--slider-progress, 0%) 100%;
}

.slider::-webkit-slider-thumb {
  width: 10px;
  height: 16px;
  margin-top: -4px;
  border: 2px solid rgba(8, 8, 12, 0.8);
  border-radius: 2px;
  background: var(--accent-primary);
  box-shadow: 0 0 0 3px rgba(var(--accent-primary-rgb), 0.15);
  opacity: 0;
  transform: scale(0.85);
  appearance: none;
  -webkit-appearance: none;
  transition:
    opacity 120ms ease,
    transform 120ms ease,
    box-shadow 160ms ease;
}

.slider:hover::-webkit-slider-thumb,
.slider:focus-visible::-webkit-slider-thumb,
.slider:active::-webkit-slider-thumb {
  opacity: 1;
  transform: scale(1);
}

.slider:hover::-webkit-slider-thumb {
  box-shadow: 0 0 0 5px rgba(var(--accent-primary-rgb), 0.2);
}

.slider::-moz-range-track {
  height: 8px;
  border-radius: 2px;
  background: var(--track);
}

.slider::-moz-range-progress {
  height: 8px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--accent-primary), var(--accent-secondary));
}

.slider::-moz-range-thumb {
  width: 10px;
  height: 16px;
  border: 2px solid rgba(8, 8, 12, 0.8);
  border-radius: 2px;
  background: var(--accent-primary);
  opacity: 0;
  transform: scale(0.85);
  transition:
    opacity 120ms ease,
    transform 120ms ease,
    box-shadow 160ms ease;
}

.slider:hover::-moz-range-thumb,
.slider:focus-visible::-moz-range-thumb,
.slider:active::-moz-range-thumb {
  opacity: 1;
  transform: scale(1);
}

.slider:hover::-moz-range-thumb {
  box-shadow: 0 0 0 5px rgba(var(--accent-primary-rgb), 0.2);
}
</style>
