<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from '../i18n'
import {
  canUndo,
  historyActions,
  historyAtInitial,
  jumpToHistoryAction,
  jumpToHistoryStart,
  undoAction,
} from '../simulation'
import AppIcon from './AppIcon.vue'
import ToolbarButton from './ToolbarButton.vue'

interface MenuItem {
  key: string
  label: string
  /** `null` for the initial-state entry, otherwise the action index. */
  actionIndex: number | null
  current: boolean
  future: boolean
}

const { t } = useI18n()

const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const open = ref(false)
const activeIndex = ref(0)
const popupStyle = ref<Record<string, string>>({})

const hasHistory = computed(() => historyActions.value.length > 0)

const items = computed<MenuItem[]>(() => [
  {
    key: 'initial',
    label: t('historyInitial'),
    actionIndex: null,
    current: historyAtInitial.value,
    future: false,
  },
  ...historyActions.value.map((action) => ({
    key: String(action.id),
    label: t(action.label),
    actionIndex: action.index,
    current: action.current,
    future: !action.applied,
  })),
])

function updatePosition() {
  const rect = trigger.value?.getBoundingClientRect()
  if (!rect) {
    return
  }
  const width = Math.min(Math.max(240, rect.width), window.innerWidth - 16)
  const estimatedHeight = Math.min(items.value.length * 32 + 10, 270)
  const opensUp = rect.bottom + 6 + estimatedHeight > window.innerHeight - 8
  const top = opensUp
    ? Math.max(8, rect.top - estimatedHeight - 6)
    : rect.bottom + 6
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
  popupStyle.value = {
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
  }
}

function openMenu() {
  if (!hasHistory.value) {
    return
  }
  const currentIndex = items.value.findIndex((item) => item.current)
  activeIndex.value = currentIndex >= 0 ? currentIndex : items.value.length - 1
  updatePosition()
  open.value = true
}

function closeMenu() {
  open.value = false
}

function toggleMenu() {
  if (open.value) {
    closeMenu()
  } else {
    openMenu()
  }
}

function choose(item: MenuItem) {
  if (item.actionIndex === null) {
    jumpToHistoryStart()
  } else {
    jumpToHistoryAction(item.actionIndex)
  }
  closeMenu()
  trigger.value?.focus()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    if (!open.value) {
      openMenu()
      return
    }
    const count = items.value.length
    if (count === 0) {
      return
    }
    const delta = event.key === 'ArrowDown' ? 1 : -1
    activeIndex.value = (activeIndex.value + delta + count) % count
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    if (!open.value) {
      openMenu()
      return
    }
    const item = items.value[activeIndex.value]
    if (item) {
      choose(item)
    }
  } else if (event.key === 'Escape') {
    if (open.value) {
      event.preventDefault()
      closeMenu()
    }
  } else if (event.key === 'Tab') {
    closeMenu()
  }
}

function onPointerDown(event: PointerEvent) {
  if (!open.value) {
    return
  }
  const target = event.target as Node | null
  if (target && (trigger.value?.contains(target) || menu.value?.contains(target))) {
    return
  }
  closeMenu()
}

function onReposition() {
  if (open.value) {
    updatePosition()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('resize', onReposition)
  window.addEventListener('scroll', onReposition, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  window.removeEventListener('resize', onReposition)
  window.removeEventListener('scroll', onReposition, true)
})
</script>

<template>
  <div class="history-menu">
    <div class="history-menu__undo">
      <ToolbarButton
        icon="undo"
        :label="t('undo')"
        :disabled="!canUndo"
        @click="undoAction"
      />
      <button
        ref="trigger"
        type="button"
        class="history-menu__trigger"
        :class="{ 'is-open': open }"
        :disabled="!hasHistory"
        role="combobox"
        aria-haspopup="listbox"
        :aria-expanded="open"
        :aria-label="t('history')"
        @click="toggleMenu"
        @keydown="onKeydown"
      >
        <AppIcon name="chevron" :size="10" />
        <span class="history-menu__tooltip" role="tooltip">{{ t('history') }}</span>
      </button>
    </div>
    <Teleport to="body">
      <div
        v-if="open"
        ref="menu"
        class="history-menu__popup"
        role="listbox"
        :aria-label="t('history')"
        :style="popupStyle"
      >
        <div
          v-for="(item, index) in items"
          :key="item.key"
          class="history-menu__item"
          :class="{
            'is-active': index === activeIndex,
            'is-current': item.current,
            'is-future': item.future,
            'is-initial': item.actionIndex === null,
          }"
          role="option"
          :aria-selected="item.current"
          @mouseenter="activeIndex = index"
          @click="choose(item)"
        >
          <span class="history-menu__label">{{ item.label }}</span>
          <AppIcon
            v-if="item.current"
            name="check"
            :size="12"
            class="history-menu__check"
          />
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.history-menu {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.history-menu__undo {
  display: inline-flex;
  align-items: center;
  gap: 1px;
}

.history-menu__trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 36px;
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  color: var(--text-secondary);
  transition:
    color 160ms ease,
    background 160ms ease,
    border-color 160ms ease;
}

.history-menu__trigger:hover {
  color: var(--text);
  background: var(--bg-hover);
}

.history-menu__trigger.is-open {
  color: var(--text);
  background: var(--bg-active);
  border-color: var(--accent-border);
}

.history-menu__trigger:disabled {
  cursor: default;
  opacity: 0.4;
}

.history-menu__trigger:disabled:hover {
  color: var(--text-secondary);
  background: transparent;
}

.history-menu__tooltip {
  --tooltip-x: -50%;

  display: none;
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  z-index: 50;
  padding: 6px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-input);
  background: var(--tooltip-bg);
  color: var(--text);
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: translate(var(--tooltip-x), -3px);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.history-menu__trigger:hover .history-menu__tooltip,
.history-menu__trigger:focus-visible .history-menu__tooltip {
  display: block;
  animation: history-tooltip-in 120ms ease 250ms both;
}

.history-menu__trigger.is-open .history-menu__tooltip {
  display: none;
}

@keyframes history-tooltip-in {
  from {
    opacity: 0;
    transform: translate(var(--tooltip-x), -3px);
  }

  to {
    opacity: 1;
    transform: translate(var(--tooltip-x), 0);
  }
}

.history-menu__popup {
  position: fixed;
  z-index: 200;
  max-height: 270px;
  padding: 4px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-input);
  background: var(--tooltip-bg);
  box-shadow: var(--shadow-menu);
  overflow-y: auto;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.history-menu__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 30px;
  padding: 6px 8px;
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition:
    color 120ms ease,
    background 120ms ease,
    opacity 120ms ease;
}

.history-menu__item.is-initial {
  margin-bottom: 4px;
  border-bottom: 1px solid var(--divider);
  border-radius: 6px 6px 0 0;
}

.history-menu__item.is-future {
  opacity: 0.55;
}

.history-menu__item.is-active {
  color: var(--text);
  background: var(--bg-hover);
  opacity: 1;
}

.history-menu__item.is-current {
  color: var(--text);
  background: var(--bg-active);
}

.history-menu__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-menu__check {
  flex: 0 0 auto;
  color: var(--accent-primary);
}
</style>
