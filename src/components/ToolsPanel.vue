<script setup lang="ts">
import { useI18n, type MessageKey } from '../i18n'
import type { ToolId } from '../simulation'
import Panel from './Panel.vue'
import ToolTile from './ToolTile.vue'
import { type IconName } from './AppIcon.vue'

interface Tool {
  id: ToolId
  labelKey: MessageKey
  icon: IconName
}

interface ToolGroup {
  labelKey: MessageKey
  tools: Tool[]
}

const groups: ToolGroup[] = [
  {
    labelKey: 'toolGroupNavigation',
    tools: [
      { id: 'select', labelKey: 'toolSelect', icon: 'cursor' },
      { id: 'pan', labelKey: 'toolPan', icon: 'hand' },
    ],
  },
  {
    labelKey: 'toolGroupSources',
    tools: [
      { id: 'source', labelKey: 'toolSource', icon: 'waves' },
      { id: 'planeSource', labelKey: 'toolPlaneSource', icon: 'plane' },
    ],
  },
  {
    labelKey: 'toolGroupSensors',
    tools: [
      { id: 'sensorPoint', labelKey: 'toolSensorPoint', icon: 'target' },
      { id: 'sensorLine', labelKey: 'toolSensorLine', icon: 'sensorLine' },
    ],
  },
  {
    labelKey: 'toolGroupOptics',
    tools: [
      { id: 'slit', labelKey: 'toolSlit', icon: 'slit' },
      { id: 'barrier', labelKey: 'toolBarrier', icon: 'barrier' },
      { id: 'lens', labelKey: 'toolLens', icon: 'lens' },
      { id: 'concaveLens', labelKey: 'toolConcaveLens', icon: 'concaveLens' },
    ],
  },
  {
    labelKey: 'toolGroupShapes',
    tools: [
      { id: 'circle', labelKey: 'toolCircle', icon: 'circle' },
      { id: 'triangle', labelKey: 'toolTriangle', icon: 'triangle' },
      { id: 'polygon', labelKey: 'toolPolygon', icon: 'polygon' },
      { id: 'tube', labelKey: 'toolTube', icon: 'tube' },
    ],
  },
  {
    labelKey: 'toolGroupUtilities',
    tools: [
      { id: 'measure', labelKey: 'toolMeasure', icon: 'ruler' },
      { id: 'erase', labelKey: 'toolErase', icon: 'eraser' },
    ],
  },
]

const { t } = useI18n()
const active = defineModel<ToolId>('active', { default: 'select' })
</script>

<template>
  <Panel :title="t('panelTools')" icon="wrench">
    <div class="tools-groups">
      <section v-for="group in groups" :key="group.labelKey" class="tools-group">
        <h3 class="tools-group__title">{{ t(group.labelKey) }}</h3>
        <div class="tools-grid">
          <ToolTile
            v-for="tool in group.tools"
            :key="tool.id"
            :icon="tool.icon"
            :label="t(tool.labelKey)"
            :active="active === tool.id"
            @select="active = tool.id"
          />
        </div>
      </section>
    </div>
  </Panel>
</template>

<style scoped>
.tools-groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tools-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tools-group + .tools-group {
  padding-top: 12px;
  border-top: 1px solid var(--divider);
}

.tools-group__title {
  margin: 0;
  padding: 0 2px;
  color: var(--text-muted);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
</style>
