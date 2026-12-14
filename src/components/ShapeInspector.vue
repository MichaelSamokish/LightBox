<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Shape } from '../engine/types'
import { useI18n } from '../i18n'
import {
  addMaterial,
  materialUsageCount,
  materials,
  recordAction,
  removeSelection,
  shapeCenter,
  translateShape,
} from '../simulation'
import ControlRow from './ControlRow.vue'
import SectionToggle from './SectionToggle.vue'
import SelectControl from './SelectControl.vue'
import SliderControl from './SliderControl.vue'
import SwitchControl from './SwitchControl.vue'

const props = defineProps<{
  shape: Shape
}>()

const { t } = useI18n()

const geometryOpen = ref(true)
const materialOpen = ref(true)

const circle = computed(() => (props.shape.kind === 'circle' ? props.shape : null))
const tube = computed(() => (props.shape.kind === 'tube' ? props.shape : null))
const polygon = computed(() => (props.shape.kind === 'polygon' ? props.shape : null))
const concaveLens = computed(() =>
  props.shape.kind === 'concaveLens' ? props.shape : null,
)

const center = computed(() => shapeCenter(props.shape))

const positionX = computed({
  get: () => center.value.x,
  set: (value) => {
    translateShape(props.shape, value - center.value.x, 0)
  },
})

const positionY = computed({
  get: () => center.value.y,
  set: (value) => {
    translateShape(props.shape, 0, value - center.value.y)
  },
})

const radius = computed({
  get: () => circle.value?.radius ?? 0,
  set: (value) => {
    if (circle.value) {
      circle.value.radius = value
    }
  },
})

const radiusY = computed({
  get: () => circle.value?.radiusY ?? circle.value?.radius ?? 0,
  set: (value) => {
    if (circle.value) {
      circle.value.radiusY = value
    }
  },
})

const tubeWidth = computed({
  get: () => tube.value?.width ?? 0,
  set: (value) => {
    if (tube.value) {
      tube.value.width = value
    }
  },
})

const MIN_LENS_EDGE = 0.1
const MAX_LENS_EDGE = 8

const lensHeight = computed({
  get: () => concaveLens.value?.height ?? 0,
  set: (value) => {
    if (concaveLens.value) {
      concaveLens.value.height = value
    }
  },
})

const lensThickness = computed({
  get: () => concaveLens.value?.thickness ?? 0,
  set: (value) => {
    if (!concaveLens.value) {
      return
    }
    concaveLens.value.thickness = value
    const minCurvature = (MIN_LENS_EDGE - value) / 2
    if (concaveLens.value.curvature < minCurvature) {
      concaveLens.value.curvature = minCurvature
    }
  },
})

const lensCurvature = computed({
  get: () => concaveLens.value?.curvature ?? 0,
  set: (value) => {
    if (!concaveLens.value) {
      return
    }
    const thickness = concaveLens.value.thickness
    const minCurvature = (MIN_LENS_EDGE - thickness) / 2
    const maxCurvature = (MAX_LENS_EDGE - thickness) / 2
    concaveLens.value.curvature = Math.min(
      Math.max(value, minCurvature),
      maxCurvature,
    )
  },
})

const lensCurvatureMin = computed(
  () => (MIN_LENS_EDGE - (concaveLens.value?.thickness ?? 0)) / 2,
)

const lensCurvatureMax = computed(
  () => (MAX_LENS_EDGE - (concaveLens.value?.thickness ?? 0)) / 2,
)

const roundedCaps = computed({
  get: () => tube.value?.cap !== 'flat',
  set: (value) => {
    if (tube.value) {
      tube.value.cap = value ? 'round' : 'flat'
      recordAction('actionEditShape')
    }
  },
})

const material = computed(
  () => materials.find((item) => item.id === props.shape.materialId) ?? null,
)

const materialOptions = computed(() =>
  materials.map((item) => ({ value: String(item.id), label: item.name })),
)

const materialId = computed<string>({
  get: () => String(props.shape.materialId),
  set: (value) => {
    const id = Number(value)
    if (Number.isFinite(id) && id !== props.shape.materialId) {
      props.shape.materialId = id
      recordAction('actionChangeMaterial')
    }
  },
})

const usageCount = computed(() => materialUsageCount(props.shape.materialId))

const refractiveIndex = computed({
  get: () => material.value?.refractiveIndex ?? 1,
  set: (value) => {
    if (material.value) {
      material.value.refractiveIndex = value
    }
  },
})

const absorption = computed({
  get: () => material.value?.absorption ?? 0,
  set: (value) => {
    if (material.value) {
      material.value.absorption = value
    }
  },
})

const scattering = computed({
  get: () => material.value?.scattering ?? 0,
  set: (value) => {
    if (material.value) {
      material.value.scattering = value
    }
  },
})

const wall = computed({
  get: () => material.value?.wall ?? false,
  set: (value) => {
    if (material.value) {
      material.value.wall = value
      recordAction('actionEditMaterial')
    }
  },
})

const materialColor = computed({
  get: () => material.value?.color ?? '#ffffff',
  set: (value) => {
    if (material.value) {
      material.value.color = value
    }
  },
})

function onAddMaterial() {
  const created = addMaterial()
  if (created) {
    props.shape.materialId = created.id
    recordAction('actionAddMaterial')
  }
}

function onDelete() {
  removeSelection()
}
</script>

<template>
  <div class="sections">
    <section class="section">
      <SectionToggle
        :title="t('sectionGeometry')"
        :open="geometryOpen"
        @toggle="geometryOpen = !geometryOpen"
      />

      <div v-show="geometryOpen" class="section__body">
        <ControlRow :label="t('positionX')">
          <template #value>{{ positionX.toFixed(2) }} µm</template>
          <SliderControl
            v-model="positionX"
            :min="0"
            :max="20"
            :step="0.01"
            :label="t('positionX')"
            @change="recordAction('actionEditShape')"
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
            @change="recordAction('actionEditShape')"
          />
        </ControlRow>

        <template v-if="circle">
          <ControlRow :label="t('radiusX')">
            <template #value>{{ radius.toFixed(2) }} µm</template>
            <SliderControl
              v-model="radius"
              :min="0.05"
              :max="8"
              :step="0.01"
              :label="t('radiusX')"
              @change="recordAction('actionEditShape')"
            />
          </ControlRow>

          <ControlRow :label="t('radiusY')">
            <template #value>{{ radiusY.toFixed(2) }} µm</template>
            <SliderControl
              v-model="radiusY"
              :min="0.05"
              :max="8"
              :step="0.01"
              :label="t('radiusY')"
              @change="recordAction('actionEditShape')"
            />
          </ControlRow>
        </template>

        <template v-if="concaveLens">
          <ControlRow :label="t('shapeHeight')">
            <template #value>{{ lensHeight.toFixed(2) }} µm</template>
            <SliderControl
              v-model="lensHeight"
              :min="0.5"
              :max="8"
              :step="0.01"
              :label="t('shapeHeight')"
              @change="recordAction('actionEditShape')"
            />
          </ControlRow>

          <ControlRow :label="t('shapeThickness')">
            <template #value>{{ lensThickness.toFixed(2) }} µm</template>
            <SliderControl
              v-model="lensThickness"
              :min="0.05"
              :max="8"
              :step="0.01"
              :label="t('shapeThickness')"
              @change="recordAction('actionEditShape')"
            />
          </ControlRow>

          <ControlRow :label="t('shapeCurvature')">
            <template #value>
              {{ lensCurvature > 0 ? '+' : '' }}{{ lensCurvature.toFixed(2) }} µm
            </template>
            <SliderControl
              v-model="lensCurvature"
              :min="lensCurvatureMin"
              :max="lensCurvatureMax"
              :step="0.01"
              :label="t('shapeCurvature')"
              @change="recordAction('actionEditShape')"
            />
          </ControlRow>

          <p class="hint">{{ t('curvatureHint') }}</p>
        </template>

        <ControlRow v-if="tube" :label="t('shapeWidth')">
          <template #value>{{ tubeWidth.toFixed(2) }} µm</template>
          <SliderControl
            v-model="tubeWidth"
            :min="0.05"
            :max="3"
            :step="0.01"
            :label="t('shapeWidth')"
            @change="recordAction('actionEditShape')"
          />
        </ControlRow>

        <ControlRow v-if="tube" :label="t('roundedCaps')" inline>
          <SwitchControl v-model="roundedCaps" :label="t('roundedCaps')" />
        </ControlRow>

        <p v-if="tube" class="hint">{{ t('tubeHint') }}</p>

        <template v-if="polygon">
          <p class="hint">{{ t('vertexCount', { count: polygon.points.length }) }}</p>
          <p class="hint">{{ t('polygonHint') }}</p>
        </template>
      </div>
    </section>

    <section class="section">
      <SectionToggle
        :title="t('sectionMaterial')"
        :open="materialOpen"
        @toggle="materialOpen = !materialOpen"
      />

      <div v-show="materialOpen" class="section__body">
        <ControlRow :label="t('material')" inline>
          <SelectControl
            v-model="materialId"
            :options="materialOptions"
            :label="t('material')"
          />
        </ControlRow>

        <p v-if="usageCount > 1" class="hint">
          {{ t('materialUsedBy', { count: usageCount }) }}
        </p>

        <template v-if="material">
          <ControlRow :label="t('refractiveIndex')">
            <template #value>{{ refractiveIndex.toFixed(2) }}</template>
            <SliderControl
              v-model="refractiveIndex"
              :min="0.1"
              :max="5"
              :step="0.01"
              :label="t('refractiveIndex')"
              @change="recordAction('actionEditMaterial')"
            />
          </ControlRow>

          <ControlRow :label="t('absorption')">
            <template #value>{{ absorption.toFixed(2) }}</template>
            <SliderControl
              v-model="absorption"
              :min="0"
              :max="5"
              :step="0.01"
              :label="t('absorption')"
              @change="recordAction('actionEditMaterial')"
            />
          </ControlRow>

          <ControlRow :label="t('scattering')">
            <template #value>{{ scattering.toFixed(2) }}</template>
            <SliderControl
              v-model="scattering"
              :min="0"
              :max="0.6"
              :step="0.01"
              :label="t('scattering')"
              @change="recordAction('actionEditMaterial')"
            />
          </ControlRow>

          <ControlRow :label="t('wall')" inline>
            <SwitchControl v-model="wall" :label="t('wall')" />
          </ControlRow>

          <ControlRow :label="t('color')" inline>
            <input
              v-model="materialColor"
              class="color-input"
              type="color"
              :aria-label="t('color')"
              @change="recordAction('actionEditMaterial')"
            />
          </ControlRow>

          <button class="material-add" type="button" @click="onAddMaterial">
            {{ t('newMaterial') }}
          </button>
        </template>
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

.section:last-of-type {
  border-bottom: 0;
}

.section__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 2px 2px 14px;
}

.hint {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.4;
}

.material-add,
.delete-button {
  align-self: flex-start;
  padding: 7px 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-input);
  color: var(--text-secondary);
  font-size: 11px;
  transition:
    color 160ms ease,
    background 160ms ease,
    border-color 160ms ease;
}

.material-add:hover {
  color: var(--text);
  background: var(--bg-hover);
  border-color: var(--accent-border);
}

.delete-button {
  margin-top: 12px;
  color: var(--danger);
  border-color: var(--danger-border);
}

.delete-button:hover {
  color: var(--danger-strong);
  background: var(--danger-bg);
  border-color: var(--danger);
}

.color-input {
  width: 36px;
  height: 26px;
  padding: 2px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--surface);
  cursor: pointer;
}

.color-input::-webkit-color-swatch-wrapper {
  padding: 0;
}

.color-input::-webkit-color-swatch {
  border: 0;
  border-radius: 4px;
}
</style>
