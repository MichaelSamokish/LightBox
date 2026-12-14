<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { locales, useI18n } from '../i18n'
import {
  canRedo,
  loadProject,
  markProjectSaved,
  newProject,
  playing,
  projectDirty,
  redoAction,
  resetSimulation,
  serializeProject,
  undoAction,
} from '../simulation'
import { useTheme } from '../theme'
import AppIcon from './AppIcon.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import HistoryMenu from './HistoryMenu.vue'
import SelectControl from './SelectControl.vue'
import ToolbarButton from './ToolbarButton.vue'

const { t, locale, setLocale } = useI18n()
const { theme, toggleTheme } = useTheme()

type PendingProjectAction = 'new' | 'load'

const pendingAction = ref<PendingProjectAction | null>(null)
const loadError = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const dialogOpen = computed(() => pendingAction.value !== null || loadError.value)

const dialogTitle = computed(() =>
  loadError.value ? t('loadErrorTitle') : t('unsavedTitle'),
)

const dialogMessage = computed(() =>
  loadError.value ? t('loadError') : t('unsavedMessage'),
)

const dialogConfirmLabel = computed(() =>
  loadError.value ? undefined : t('save'),
)

const dialogDiscardLabel = computed(() =>
  loadError.value ? undefined : t('discard'),
)

const dialogCancelLabel = computed(() =>
  loadError.value ? t('close') : t('cancel'),
)

function downloadProject(): void {
  const json = serializeProject()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'lightbox-project.json'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  markProjectSaved(json)
}

function saveProject(): void {
  downloadProject()
}

function openFilePicker(): void {
  fileInput.value?.click()
}

function requestNewProject(): void {
  if (projectDirty.value) {
    pendingAction.value = 'new'
    return
  }
  newProject()
}

function requestLoadProject(): void {
  if (projectDirty.value) {
    pendingAction.value = 'load'
    return
  }
  openFilePicker()
}

function closeDialog(): void {
  pendingAction.value = null
  loadError.value = false
}

function onDialogConfirm(): void {
  const action = pendingAction.value
  saveProject()
  pendingAction.value = null
  if (action === 'new') {
    newProject()
  } else if (action === 'load') {
    openFilePicker()
  }
}

function onDialogDiscard(): void {
  const action = pendingAction.value
  pendingAction.value = null
  if (action === 'new') {
    newProject()
  } else if (action === 'load') {
    openFilePicker()
  }
}

async function onFileSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) {
    return
  }
  try {
    const text = await file.text()
    loadProject(text)
  } catch {
    loadError.value = true
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) {
    return false
  }
  if (element.isContentEditable || element.tagName === 'TEXTAREA') {
    return true
  }
  if (element.tagName !== 'INPUT') {
    return false
  }
  const type = (element as HTMLInputElement).type
  return type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'color'
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) {
    return
  }
  const key = event.key.toLowerCase()
  const isZ = key === 'z' || event.code === 'KeyZ'
  const isY = key === 'y' || event.code === 'KeyY'
  const isS = key === 's' || event.code === 'KeyS'
  if (isS && !event.shiftKey) {
    event.preventDefault()
    saveProject()
    return
  }
  if (!isZ && !isY) {
    return
  }
  if (isEditableTarget(event.target)) {
    return
  }
  if (isY || (isZ && event.shiftKey)) {
    event.preventDefault()
    redoAction()
    return
  }
  if (isZ) {
    event.preventDefault()
    undoAction()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeyDown)
})

const languageOptions = computed(() =>
  locales.map(({ id, label, flag }) => ({ value: id, label, flag })),
)

const language = computed<string>({
  get: () => locale.value,
  set: (next) => {
    const match = locales.find((item) => item.id === next)
    if (match) {
      setLocale(match.id)
    }
  },
})
</script>

<template>
  <header class="toolbar glass-surface">
    <div class="toolbar__brand">
      
      <span class="toolbar__mark" aria-hidden="true">
        <AppIcon name="wave" :size="28" :stroke-width="2" />
      </span>
      <span class="toolbar__name">
        <span>Light</span>
        <span class="toolbar__name-dot" aria-hidden="true" />
        <span>Box</span>
      </span>

      <div class="toolbar__file-actions">
        <ToolbarButton
          icon="filePlus"
          :label="t('newProject')"
          tooltip-align="start"
          @click="requestNewProject"
        />
        <ToolbarButton
          icon="save"
          :label="t('save')"
          tooltip-align="start"
          @click="saveProject"
        />
        <ToolbarButton
          icon="load"
          :label="t('load')"
          tooltip-align="start"
          @click="requestLoadProject"
        />
        <input
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          hidden
          @change="onFileSelected"
        />
      </div>
    </div>

    <div class="toolbar__group">
      <HistoryMenu />
      <ToolbarButton
        icon="redo"
        :label="t('redo')"
        :disabled="!canRedo"
        @click="redoAction"
      />
      <span class="toolbar__divider" aria-hidden="true" />
      <ToolbarButton
        :icon="playing ? 'pause' : 'play'"
        :label="playing ? t('pause') : t('play')"
        :active="playing"
        @click="playing = !playing"
      />
      <ToolbarButton icon="reset" :label="t('reset')" @click="resetSimulation" />
    </div>

    <div class="toolbar__group toolbar__group--end">
      <SelectControl
        v-model="language"
        :options="languageOptions"
        :label="t('language')"
        variant="toolbar"
      />
      <ToolbarButton
        :icon="theme === 'dark' ? 'sun' : 'moon'"
        :label="theme === 'dark' ? t('switchToLight') : t('switchToDark')"
        tooltip-align="end"
        @click="toggleTheme"
      />
    </div>

    <ConfirmDialog
      :open="dialogOpen"
      :title="dialogTitle"
      :message="dialogMessage"
      :cancel-label="dialogCancelLabel"
      :confirm-label="dialogConfirmLabel"
      :discard-label="dialogDiscardLabel"
      @cancel="closeDialog"
      @confirm="onDialogConfirm"
      @discard="onDialogDiscard"
    />
  </header>
</template>

<style scoped>
.toolbar {
  position: relative;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 12px;
  height: var(--toolbar-h);
  padding: 0 12px;
}

.toolbar__brand {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.toolbar__mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  border-radius: 12px;
  background: var(--accent-gradient);
  box-shadow: 0 0 18px rgba(var(--accent-primary-rgb), 0.35);
  color: rgba(11, 10, 9, 0.9);
}

.toolbar__mark svg {
  display: block;
}

.toolbar__name {
  display: inline-flex;
  align-items: center;
  color: var(--text);
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.toolbar__name-dot {
  width: 4px;
  height: 4px;
  flex: 0 0 auto;
  margin: 0 6px;
  border-radius: 50%;
  background: var(--accent-primary);
  box-shadow: 0 0 6px rgba(var(--accent-primary-rgb), 0.5);
}

.toolbar__file-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px;
  padding-left: 8px;
  border-left: 1px solid var(--border-strong);
}

.toolbar__group {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px;
}

.toolbar__group--end {
  flex: 1 1 0;
  justify-content: flex-end;
}

.toolbar__divider {
  width: 1px;
  height: 20px;
  margin: 0 8px;
  background: var(--border-strong);
}

.toolbar__divider--brand {
  margin: 0;
}
</style>
