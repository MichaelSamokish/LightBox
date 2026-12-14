<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{
  open: boolean
  title: string
  message: string
  cancelLabel: string
  confirmLabel?: string
  discardLabel?: string
}>()

const emit = defineEmits<{
  cancel: []
  confirm: []
  discard: []
}>()

const cancelButton = ref<HTMLButtonElement | null>(null)

watch(
  () => props.open,
  (open) => {
    if (open) {
      void nextTick(() => cancelButton.value?.focus())
    }
  },
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="dialog-backdrop"
      @pointerdown.self="emit('cancel')"
    >
      <div
        class="dialog"
        role="alertdialog"
        aria-modal="true"
        :aria-label="title"
        @keydown.esc.prevent="emit('cancel')"
      >
        <h2 class="dialog__title">{{ title }}</h2>
        <p class="dialog__message">{{ message }}</p>
        <div class="dialog__actions">
          <button
            ref="cancelButton"
            type="button"
            class="dialog__button"
            @click="emit('cancel')"
          >
            {{ cancelLabel }}
          </button>
          <button
            v-if="discardLabel"
            type="button"
            class="dialog__button dialog__button--danger"
            @click="emit('discard')"
          >
            {{ discardLabel }}
          </button>
          <button
            v-if="confirmLabel"
            type="button"
            class="dialog__button dialog__button--primary"
            @click="emit('confirm')"
          >
            {{ confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 400;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(8, 6, 4, 0.48);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.dialog {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(420px, 100%);
  padding: 18px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-panel);
  background: var(--tooltip-bg);
  box-shadow: var(--shadow-menu);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
}

.dialog__title {
  color: var(--text);
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.dialog__message {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.dialog__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.dialog__button {
  padding: 7px 12px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-input);
  color: var(--text-secondary);
  font-size: 12px;
  transition:
    color 160ms ease,
    background 160ms ease,
    border-color 160ms ease;
}

.dialog__button:hover {
  color: var(--text);
  background: var(--bg-hover);
  border-color: var(--accent-border);
}

.dialog__button--danger {
  color: var(--danger);
  border-color: var(--danger-border);
}

.dialog__button--danger:hover {
  color: var(--danger-strong);
  background: var(--danger-bg);
  border-color: var(--danger);
}

.dialog__button--primary {
  color: rgba(11, 10, 9, 0.92);
  border-color: transparent;
  background: var(--accent-gradient);
  font-weight: 600;
}

.dialog__button--primary:hover {
  color: rgba(11, 10, 9, 0.92);
  background: var(--accent-gradient);
  border-color: transparent;
  filter: brightness(1.06);
}
</style>
