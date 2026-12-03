<script setup lang="ts">
const props = defineProps<{
  url: string
  title: string
  icon?: string
}>()

const failedHosts = new Set<string>()
const host = computed(() => hostOf(props.url))
const resolvedIcon = computed(() => resolveBookmarkIcon(props.url, props.icon))
const src = computed(() => faviconUrl(props.url))
const mounted = ref(false)
const failed = ref(false)

onMounted(() => {
  mounted.value = true
})

watch(host, (value) => {
  failed.value = import.meta.client && value ? failedHosts.has(value) : false
}, { immediate: true })

function handleError() {
  failed.value = true
  if (import.meta.client && host.value) {
    failedHosts.add(host.value)
  }
}
</script>

<template>
  <span class="inline-flex size-8 shrink-0 items-center justify-center rounded-sm bg-elevated overflow-hidden">
    <UIcon v-if="resolvedIcon" :name="resolvedIcon" class="size-4.5 text-highlighted" />
    <img
      v-else-if="mounted && !failed && src"
      :src="src"
      alt=""
      width="18"
      height="18"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      class="size-4.5"
      @error="handleError"
    >
    <span v-else class="font-display text-sm font-bold text-primary">{{ title.slice(0, 1) }}</span>
  </span>
</template>
