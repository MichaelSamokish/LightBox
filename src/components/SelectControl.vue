<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import type { FlagCode } from '../flags'
import AppIcon from './AppIcon.vue'
import FlagIcon from './FlagIcon.vue'

export interface SelectOption {
  value: string
  label: string
  flag?: FlagCode
}

const props = withDefaults(
  defineProps<{
    options: SelectOption[]
    label?: string
    variant?: 'default' | 'toolbar'
  }>(),
  {
    variant: 'default',
  },
)

const model = defineModel<string>({ required: true })

const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const open = ref(false)
const activeIndex = ref(0)
const popupStyle = ref<Record<string, string>>({})
const listId = useId()

const selectedOption = computed(() =>
  props.options.find((option) => option.value === model.value),
)

const selectedLabel = computed(() => selectedOption.value?.label ?? '')

const activeDescendant = computed(() =>
  open.value && activeIndex.value >= 0
    ? `${listId}-option-${activeIndex.value}`
    : undefined,
)

function updatePosition() {
  const rect = trigger.value?.getBoundingClientRect()
  if (!rect) {
    return
  }

  const width = Math.max(
    rect.width,
    props.options.some((option) => option.flag) ? 168 : 140,
  )
  const estimatedHeight = props.options.length * 30 + 10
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
  const selectedIndex = props.options.findIndex(
    (option) => option.value === model.value,
  )
  activeIndex.value = selectedIndex >= 0 ? selectedIndex : 0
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

function selectOption(option: SelectOption) {
  model.value = option.value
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
    const delta = event.key === 'ArrowDown' ? 1 : -1
    activeIndex.value =
      (activeIndex.value + delta + props.options.length) % props.options.length
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    if (!open.value) {
      openMenu()
      return
    }
    const option = props.options[activeIndex.value]
    if (option) {
      selectOption(option)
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
  <div class="select-control" :class="{ 'select-control--toolbar': variant === 'toolbar' }">
    <button
      ref="trigger"
      type="button"
      class="select-trigger"
      :class="{ 'is-open': open }"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="activeDescendant"
      :aria-label="label"
      @click="toggleMenu"
      @keydown="onKeydown"
    >
      <FlagIcon
        v-if="selectedOption?.flag"
        :code="selectedOption.flag"
        :size="variant === 'toolbar' ? 18 : 16"
      />
      <span v-if="variant !== 'toolbar'" class="select-trigger__label">{{ selectedLabel }}</span>
      <AppIcon
        name="chevron"
        :size="variant === 'toolbar' ? 10 : 12"
        class="select-trigger__chevron"
        :class="{ 'is-open': open }"
      />
      <span
        v-if="variant === 'toolbar' && label"
        class="select-trigger__tooltip"
        role="tooltip"
      >{{ label }}</span>
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        :id="listId"
        ref="menu"
        class="select-menu"
        role="listbox"
        :aria-label="label"
        :style="popupStyle"
      >
        <div
          v-for="(option, index) in options"
          :id="`${listId}-option-${index}`"
          :key="option.value"
          class="select-option"
          :class="{
            'is-active': index === activeIndex,
            'is-selected': option.value === model,
          }"
          role="option"
          :aria-selected="option.value === model"
          @mouseenter="activeIndex = index"
          @click="selectOption(option)"
        >
          <span class="select-option__main">
            <FlagIcon v-if="option.flag" :code="option.flag" :size="16" />
            <span class="select-option__label">{{ option.label }}</span>
          </span>
          <AppIcon
            v-if="option.value === model"
            name="check"
            :size="12"
            class="select-option__check"
          />
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.select-control {
  position: relative;
  display: inline-flex;
  min-width: 116px;
}

.select-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-width: 116px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-input);
  background: var(--surface-2);
  color: var(--text);
  font-size: 12px;
  cursor: pointer;
  transition: border-color 160ms ease;
}

.select-trigger:hover,
.select-trigger.is-open {
  border-color: var(--border-strong);
}

.select-trigger.is-open {
  border-color: var(--accent-border);
}

.select-trigger__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select-trigger__chevron {
  flex: 0 0 auto;
  color: var(--text-secondary);
  transition: transform 160ms ease;
}

.select-trigger__chevron.is-open {
  transform: rotate(180deg);
}

.select-menu {
  position: fixed;
  z-index: 200;
  max-height: 220px;
  padding: 4px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-input);
  background: var(--tooltip-bg);
  box-shadow: var(--shadow-menu);
  overflow-y: auto;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.select-option {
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
    background 120ms ease;
}

.select-option.is-active:not(.is-selected) {
  color: var(--text);
  background: var(--bg-hover);
}

.select-option.is-selected {
  color: var(--text);
  background: var(--bg-active);
}

.select-option__main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.select-option__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select-option__check {
  flex: 0 0 auto;
  color: var(--accent-primary);
}

.select-control--toolbar {
  min-width: 0;
}

.select-control--toolbar .select-trigger {
  position: relative;
  justify-content: center;
  gap: 4px;
  width: 44px;
  min-width: 44px;
  height: 36px;
  padding: 0 6px;
  border-color: transparent;
  background: transparent;
  color: var(--text-secondary);
}

.select-control--toolbar .select-trigger:hover {
  color: var(--text);
  border-color: transparent;
  background: var(--bg-hover);
}

.select-control--toolbar .select-trigger.is-open {
  color: var(--text);
  border-color: var(--accent-border);
  background: var(--bg-active);
}

.select-control--toolbar .select-trigger__chevron {
  color: inherit;
}

.select-trigger__tooltip {
  display: none;
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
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
  transform: translateY(-3px);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.select-control--toolbar .select-trigger:hover .select-trigger__tooltip,
.select-control--toolbar .select-trigger:focus-visible .select-trigger__tooltip {
  display: block;
  animation: select-tooltip-in 120ms ease 250ms both;
}

.select-control--toolbar .select-trigger.is-open .select-trigger__tooltip {
  display: none;
}

@keyframes select-tooltip-in {
  from {
    opacity: 0;
    transform: translateY(-3px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
