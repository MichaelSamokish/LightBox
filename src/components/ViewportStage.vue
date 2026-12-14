<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { EngineError, WaveEngine } from '../engine'
import { MAX_ZOOM } from '../engine/config'
import { useI18n } from '../i18n'
import {
  attachEngine,
  detachEngine,
  materials,
  materialsSnapshot,
  playing,
  probeReadback,
  probeSetFromSensors,
  resetView,
  resolution,
  sensors,
  setZoom,
  shapes,
  shapesSnapshot,
  simParams,
  sources,
  sourcesSnapshot,
  stats,
  viewParams,
  viewportFullscreen,
} from '../simulation'
import AppIcon from './AppIcon.vue'
import SceneOverlay from './SceneOverlay.vue'
import SimulationMenu from './SimulationMenu.vue'
import ToolbarButton from './ToolbarButton.vue'

const { t } = useI18n()

const hostRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const settingsButtonRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const state = ref<'loading' | 'ready' | 'unsupported' | 'error'>('loading')
const errorText = ref('')
const engine = shallowRef<WaveEngine | null>(null)
const settingsOpen = ref(false)

const isDev = import.meta.env.DEV

let observer: ResizeObserver | null = null
let stopStats: (() => void) | null = null
let stopProbes: (() => void) | null = null

const notice = computed(() => {
  if (state.value === 'unsupported') {
    return t('webgpuUnsupported')
  }
  if (state.value === 'error') {
    return t('webgpuInitFailed')
  }
  return t('initializing')
})

const statLines = computed(() => {
  const current = stats.value
  if (!current) {
    return []
  }
  return [
    `${t('statFps')} ${current.fps.toFixed(0)}`,
    `${t('statFrame')} ${current.frameMs.toFixed(1)} ms`,
    `${t('statSim')} ${current.simMs.toFixed(2)} ms`,
    `${t('statSteps')} ${current.steps}`,
    `${t('statSpeed')} ${current.speedFactor.toFixed(2)}×`,
    `${t('statBake')} ${current.bakeMs.toFixed(2)} ms`,
    `${current.resolution} ${current.width}×${current.height}`,
  ]
})

const zoomPercent = computed(() => Math.round(viewParams.zoom * 100))

function zoomIn() {
  setZoom(viewParams.zoom * 1.25)
}

function zoomOut() {
  setZoom(viewParams.zoom / 1.25)
}

function onOutsidePointerDown(event: PointerEvent) {
  if (!settingsOpen.value) {
    return
  }
  const target = event.target as Node | null
  if (!target) {
    return
  }
  if (menuRef.value?.contains(target) || settingsButtonRef.value?.contains(target)) {
    return
  }
  if ((target as Element).closest?.('.select-menu')) {
    return
  }
  settingsOpen.value = false
}

function onGlobalKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape' && settingsOpen.value) {
    settingsOpen.value = false
  }
}

async function boot() {
  const canvas = canvasRef.value
  if (!canvas) {
    return
  }
  try {
    const instance = await WaveEngine.create(canvas, {
      resolution: resolution.value,
      autoplay: playing.value,
      materials: materialsSnapshot(),
      shapes: shapesSnapshot(),
      sources: sourcesSnapshot(),
      params: { ...simParams },
      view: { ...viewParams, center: { ...viewParams.center } },
      probes: probeSetFromSensors(),
      onError: (error) => {
        state.value = 'error'
        errorText.value = error.message
      },
    })
    engine.value = instance
    attachEngine(instance)
    if (import.meta.env.DEV) {
      ;(window as Window & { __lightboxEngine?: WaveEngine }).__lightboxEngine = instance
    }
    stopStats = instance.onStats((value) => {
      stats.value = value
    })
    stopProbes = instance.onProbes((value) => {
      probeReadback.value = value
    })
    if (hostRef.value) {
      observer = new ResizeObserver(() => instance.resize())
      observer.observe(hostRef.value)
    }
    state.value = 'ready'
  } catch (error) {
    state.value =
      error instanceof EngineError && error.code === 'unsupported' ? 'unsupported' : 'error'
    errorText.value = error instanceof Error ? error.message : String(error)
  }
}

function handleWindowResize() {
  engine.value?.resize()
}

onMounted(() => {
  void boot()
  window.addEventListener('resize', handleWindowResize)
  window.addEventListener('pointerdown', onOutsidePointerDown, true)
  window.addEventListener('keydown', onGlobalKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleWindowResize)
  window.removeEventListener('pointerdown', onOutsidePointerDown, true)
  window.removeEventListener('keydown', onGlobalKeyDown)
  observer?.disconnect()
  observer = null
  stopStats?.()
  stopProbes?.()
  detachEngine(engine.value)
  engine.value?.dispose()
  engine.value = null
  if (import.meta.env.DEV) {
    delete (window as Window & { __lightboxEngine?: WaveEngine }).__lightboxEngine
  }
})

watch(playing, (value) => {
  if (value) {
    engine.value?.play()
  } else {
    engine.value?.pause()
  }
})

watch(resolution, (value) => {
  engine.value?.setResolution(value)
})

watch(
  simParams,
  (value) => {
    engine.value?.setParams({ ...value })
  },
  { deep: true },
)

watch(
  viewParams,
  (value) => {
    engine.value?.setView({ ...value, center: { ...value.center } })
  },
  { deep: true },
)

watch(
  shapes,
  () => {
    engine.value?.setShapes(shapesSnapshot())
  },
  { deep: true },
)

watch(
  sources,
  () => {
    engine.value?.setSources(sourcesSnapshot())
  },
  { deep: true },
)

watch(
  materials,
  () => {
    engine.value?.setMaterials(materialsSnapshot())
  },
  { deep: true },
)

watch(
  sensors,
  () => {
    engine.value?.setProbes(probeSetFromSensors())
  },
  { deep: true },
)
</script>

<template>
  <div ref="hostRef" class="stage">
    <div class="field">
      <div class="field__clip">
        <canvas ref="canvasRef" class="field__canvas" />
        <SceneOverlay v-if="state === 'ready'" />
      </div>

      <div v-if="state !== 'ready'" class="field__notice">
        <AppIcon name="wave" :size="30" />
        <span>{{ notice }}</span>
        <code v-if="isDev && errorText">{{ errorText }}</code>
      </div>

      <div v-if="isDev && state === 'ready' && stats" class="field__stats">
        <span v-for="line in statLines" :key="line">{{ line }}</span>
      </div>

      <div v-if="state === 'ready'" class="canvas-hud">
        <div ref="settingsButtonRef" class="canvas-hud__button">
          <ToolbarButton
            icon="sliders"
            :label="t('simulationSettings')"
            tooltip-align="end"
            :active="settingsOpen"
            @click="settingsOpen = !settingsOpen"
          />
        </div>
        <div class="canvas-hud__button">
          <ToolbarButton
            icon="fullscreen"
            :label="viewportFullscreen ? t('exitFullscreen') : t('fullscreen')"
            tooltip-align="end"
            :active="viewportFullscreen"
            @click="viewportFullscreen = !viewportFullscreen"
          />
        </div>
      </div>

      <div v-if="state === 'ready'" class="zoom-hud">
        <button
          class="zoom-hud__button"
          type="button"
          :aria-label="t('zoomOut')"
          :disabled="viewParams.zoom <= 1"
          @click="zoomOut"
        >
          −
        </button>
        <button
          class="zoom-hud__value"
          type="button"
          :aria-label="t('resetView')"
          :title="t('viewNavigationHint')"
          @click="resetView"
        >
          {{ zoomPercent }}%
        </button>
        <button
          class="zoom-hud__button"
          type="button"
          :aria-label="t('zoomIn')"
          :disabled="viewParams.zoom >= MAX_ZOOM"
          @click="zoomIn"
        >
          +
        </button>
        <button
          class="zoom-hud__button"
          type="button"
          :aria-label="t('resetView')"
          @click="resetView"
        >
          <AppIcon name="reset" :size="14" />
        </button>
      </div>

      <div
        v-if="settingsOpen && state === 'ready'"
        ref="menuRef"
        class="simulation-menu-wrap"
      >
        <SimulationMenu @close="settingsOpen = false" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.stage {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 10px;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  container-type: size;
}

.field {
  position: relative;
  width: min(100cqw, calc(100cqh * 16 / 9));
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-control);
  background-color: var(--bg-viewport);
  box-shadow: inset 0 0 0 1px var(--border);
}

.field__clip {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
}

.field__canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.field__notice {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  border-radius: inherit;
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-size: 12px;
  text-align: center;
}

.field__notice svg {
  color: var(--accent-primary);
  opacity: 0.9;
}

.field__notice code {
  max-width: 80%;
  max-height: 40%;
  overflow: auto;
  color: var(--text-muted);
  font-family: var(--font-display);
  font-size: 10px;
  white-space: pre-wrap;
}

.field__stats {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  max-width: calc(100% - 20px);
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-input);
  background: var(--tooltip-bg);
  color: var(--text-secondary);
  font-family: var(--font-display);
  font-size: 10px;
  line-height: 1;
  letter-spacing: 0.02em;
  pointer-events: none;
}

.canvas-hud {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 6;
  display: flex;
  gap: 6px;
  pointer-events: none;
}

.canvas-hud__button {
  pointer-events: auto;
}

.zoom-hud {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--border);
  border-radius: var(--radius-input);
  background: var(--bg-panel);
  box-shadow: var(--shadow-menu);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.zoom-hud__button,
.zoom-hud__value {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  min-width: 26px;
  padding: 0 6px;
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  transition:
    color 160ms ease,
    background 160ms ease;
}

.zoom-hud__value {
  min-width: 46px;
  color: var(--text);
  font-size: 11px;
}

.zoom-hud__button:hover,
.zoom-hud__value:hover {
  color: var(--text);
  background: var(--bg-hover);
}

.zoom-hud__button:disabled {
  cursor: default;
  opacity: 0.35;
}

.simulation-menu-wrap {
  position: absolute;
  top: 52px;
  right: 8px;
  z-index: 7;
  width: min(300px, calc(100% - 16px));
  max-height: min(640px, calc(100vh - 140px));
  overflow-y: auto;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  background: var(--bg-panel);
  box-shadow: var(--shadow-menu);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
}
</style>
