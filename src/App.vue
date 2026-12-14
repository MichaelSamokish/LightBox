<script setup lang="ts">
import { activeTool, viewportFullscreen } from './simulation'
import Panel from './components/Panel.vue'
import PropertiesPanel from './components/PropertiesPanel.vue'
import SensorsPanel from './components/SensorsPanel.vue'
import Toolbar from './components/Toolbar.vue'
import ToolsPanel from './components/ToolsPanel.vue'
import ViewportStage from './components/ViewportStage.vue'
</script>

<template>
  <main class="editor" :class="{ 'editor--fullscreen': viewportFullscreen }">
    <Toolbar class="editor__toolbar" />
    <ToolsPanel
      v-show="!viewportFullscreen"
      v-model:active="activeTool"
      class="editor__tools"
    />

    <Panel class="editor__viewport" variant="viewport">
      <ViewportStage />
    </Panel>

    <PropertiesPanel v-show="!viewportFullscreen" class="editor__properties" />
    <SensorsPanel v-show="!viewportFullscreen" class="editor__sensors" />
  </main>
</template>

<style scoped>
.editor {
  display: grid;
  grid-template-areas:
    'toolbar toolbar toolbar'
    'tools viewport properties'
    'sensors sensors sensors';
  grid-template-columns: var(--left-w) minmax(0, 1fr) var(--right-w);
  grid-template-rows: var(--toolbar-h) minmax(0, 1fr) var(--bottom-h);
  gap: var(--gap);
  height: 100vh;
  min-width: 960px;
  padding: var(--page-pad);
}

.editor--fullscreen {
  grid-template-areas:
    'toolbar'
    'viewport';
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: var(--toolbar-h) minmax(0, 1fr);
}

.editor__toolbar {
  grid-area: toolbar;
}

.editor__tools {
  grid-area: tools;
}

.editor__viewport {
  grid-area: viewport;
}

.editor__properties {
  grid-area: properties;
}

.editor__sensors {
  grid-area: sensors;
}
</style>
