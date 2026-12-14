<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    inline?: boolean
  }>(),
  {
    inline: false,
  },
)
</script>

<template>
  <div class="control" :class="{ 'control--inline': inline }">
    <template v-if="inline">
      <span class="control__label">{{ label }}</span>
      <div class="control__field">
        <slot />
      </div>
    </template>

    <template v-else>
      <div class="control__row">
        <span class="control__label">{{ label }}</span>
        <span v-if="$slots.value" class="control__value">
          <slot name="value" />
        </span>
      </div>
      <div class="control__field">
        <slot />
      </div>
    </template>
  </div>
</template>

<style scoped>
.control {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.control--inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.control__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.control__label {
  color: var(--text-secondary);
  font-size: 12px;
}

.control__value {
  color: var(--text);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.control__field {
  display: flex;
  min-width: 0;
}

.control:not(.control--inline) .control__field {
  width: 100%;
}

.control--inline .control__field {
  flex: 0 0 auto;
}
</style>
