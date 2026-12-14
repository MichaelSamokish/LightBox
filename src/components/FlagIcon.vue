<script setup lang="ts">
import { flagSources, type FlagCode } from '../flags'

withDefaults(
  defineProps<{
    code: FlagCode
    size?: number
  }>(),
  {
    size: 16,
  },
)
</script>

<template>
  <img
    class="flag-icon"
    :src="flagSources[code]"
    :width="size"
    :height="size"
    alt=""
    aria-hidden="true"
    draggable="false"
  />
</template>

<style scoped>
.flag-icon {
  display: block;
  flex: 0 0 auto;
  border-radius: 50%;
}
</style>
