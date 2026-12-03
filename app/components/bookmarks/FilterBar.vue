<script setup lang="ts">
export interface BookmarkFilterTab {
  id: string
  title: string
  icon: string
}

const props = defineProps<{
  tabs: readonly BookmarkFilterTab[]
  editMode: boolean
}>()

const query = defineModel<string>('query', { default: '' })
const active = defineModel<string | undefined>('active')

const emit = defineEmits<{
  reorderCategories: [orderedIds: string[]]
}>()

const tabListRef = useTemplateRef<HTMLElement>('tabListRef')
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const preferredMotion = usePreferredReducedMotion()

const canDragTabs = computed(() => props.editMode && !query.value.trim())
const tabListModel = computed(() => [...props.tabs])

function updateScrollState() {
  const el = tabListRef.value
  if (!el) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  canScrollLeft.value = el.scrollLeft > 4
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}

useResizeObserver(tabListRef, updateScrollState)

watch(() => props.tabs, () => {
  nextTick(updateScrollState)
})

watch(active, (title) => {
  nextTick(() => {
    const container = tabListRef.value
    if (!container) return
    const selector = title ? '[data-tab-title]' : '[data-fixed-tab]'
    const target = title
      ? [...container.querySelectorAll<HTMLElement>(selector)].find(el => el.dataset.tabTitle === title)
      : container.querySelector<HTMLElement>(selector)
    target?.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
      behavior: preferredMotion.value === 'reduce' ? 'auto' : 'smooth'
    })
  })
})

onMounted(updateScrollState)

useBookmarkSortable(tabListRef, tabListModel, {
  enabled: canDragTabs,
  draggable: '[data-sortable-tab]',
  filter: '[data-fixed-tab]',
  preventOnFilter: false,
  delay: 150,
  delayOnTouchOnly: true,
  touchStartThreshold: 5,
  onUpdate: (event) => {
    restoreSortableDom(event)
    const from = event.oldDraggableIndex ?? event.oldIndex
    const to = event.newDraggableIndex ?? event.newIndex
    if (from === undefined || to === undefined || from === to) return

    nextTick(() => {
      const ids = props.tabs.map(tab => tab.id)
      const [moved] = ids.splice(from, 1)
      if (!moved) return
      ids.splice(to, 0, moved)
      emit('reorderCategories', ids)
    })
  }
})
</script>

<template>
  <div class="sticky top-(--ui-header-height) z-10 -mx-4 px-4 py-2.5 sm:py-3.5 bg-default/90 backdrop-blur-sm border-b border-default flex flex-col gap-2.5 sm:gap-3.5 lg:flex-row lg:items-center">
    <UInput
      v-model="query"
      icon="i-lucide-search"
      placeholder="搜索标题、域名或标签…"
      variant="none"
      class="w-full lg:w-64 xl:w-72 shrink-0 border-b border-inverted"
      aria-label="搜索书签"
    >
      <template v-if="query" #trailing>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          aria-label="清空搜索"
          @click="query = ''"
        />
      </template>
    </UInput>

    <div class="relative min-w-0 flex-1">
      <div
        v-show="canScrollLeft"
        aria-hidden="true"
        class="pointer-events-none absolute inset-y-0 start-0 z-1 w-6 bg-gradient-to-r from-default to-transparent"
      />
      <div
        v-show="canScrollRight"
        aria-hidden="true"
        class="pointer-events-none absolute inset-y-0 end-0 z-1 w-6 bg-gradient-to-l from-default to-transparent"
      />

      <div
        ref="tabListRef"
        class="flex flex-nowrap items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none py-0.5"
        role="tablist"
        aria-label="书签分类"
        @scroll.passive="updateScrollState"
      >
        <UButton
          :variant="active ? 'ghost' : 'solid'"
          color="neutral"
          size="sm"
          role="tab"
          data-fixed-tab
          :aria-selected="!active"
          class="shrink-0 whitespace-nowrap"
          @click="active = undefined"
        >
          全部
        </UButton>
        <UButton
          v-for="tab in tabs"
          :key="tab.id"
          :icon="tab.icon"
          :variant="active === tab.title ? 'solid' : 'ghost'"
          color="neutral"
          size="sm"
          role="tab"
          data-sortable-tab
          :data-category-id="tab.id"
          :data-tab-title="tab.title"
          :aria-selected="active === tab.title"
          class="shrink-0 whitespace-nowrap"
          :class="canDragTabs && 'cursor-grab active:cursor-grabbing'"
          @click="active = active === tab.title ? undefined : tab.title"
        >
          {{ tab.title }}
        </UButton>
      </div>
    </div>

    <p v-if="editMode && query.trim()" class="text-xs text-muted shrink-0">
      清空搜索后可拖拽排序
    </p>
  </div>
</template>
