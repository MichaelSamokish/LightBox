<script setup lang="ts">
withDefaults(
  defineProps<{
    label?: string
    disabled?: boolean
  }>(),
  {
    disabled: false,
  },
)

const model = defineModel<boolean>({ default: false })
</script>

<template>
  <label class="switch" :class="{ 'is-disabled': disabled }">
    <input
      v-model="model"
      type="checkbox"
      :aria-label="label"
      :disabled="disabled"
    />
    <span class="switch__track" />
    <span class="switch__thumb" />
  </label>
</template>

<style scoped>
.switch {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  width: 32px;
  height: 18px;
  cursor: pointer;
}

.switch.is-disabled {
  cursor: default;
  opacity: 0.5;
}

.switch input {
  position: absolute;
  inset: 0;
  margin: 0;
  cursor: pointer;
  opacity: 0;
}

.switch.is-disabled input {
  cursor: default;
}

.switch__track {
  position: absolute;
  inset: 0;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--track);
  transition:
    background 160ms ease,
    border-color 160ms ease;
}

.switch__thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--text-secondary);
  transition:
    transform 160ms ease,
    background 160ms ease;
}

.switch input:checked ~ .switch__track {
  border-color: transparent;
  background: var(--accent-gradient);
}

.switch input:checked ~ .switch__thumb {
  transform: translateX(14px);
  background: #fff;
}

.switch input:focus-visible ~ .switch__track {
  outline: 2px solid var(--accent-primary);
  outline-offset: 2px;
}
</style>
