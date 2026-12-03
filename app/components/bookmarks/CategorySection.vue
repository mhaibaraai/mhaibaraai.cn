<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { StoredBookmarkCategory, StoredBookmarkItem } from '~~/shared/schemas/bookmarks'

const props = defineProps<{
  category: StoredBookmarkCategory
  index: number
  editMode: boolean
  canDragCategories: boolean
  canDragItems: boolean
  confirmingDeleteId: string | null
  busy: boolean
}>()

const emit = defineEmits<{
  createItem: [categoryId: string]
  editItem: [categoryId: string, item: StoredBookmarkItem]
  requestDelete: [itemId: string]
  cancelDelete: []
  confirmDelete: [itemId: string]
  reorderItems: [categoryId: string, orderedIds: string[]]
  moveItem: [itemId: string, targetCategoryId: string, targetIndex: number]
}>()

const listRef = useTemplateRef<HTMLElement>('listRef')
const itemsModel = computed(() => [...props.category.items])

function moveItemByStep(index: number, step: -1 | 1) {
  const targetIndex = index + step
  if (targetIndex < 0 || targetIndex >= props.category.items.length) return
  const ids = props.category.items.map(item => item.id)
  const [moved] = ids.splice(index, 1)
  if (!moved) return
  ids.splice(targetIndex, 0, moved)
  emit('reorderItems', props.category.id, ids)
}

function itemActions(item: StoredBookmarkItem, itemIndex: number): DropdownMenuItem[][] {
  return [
    [
      {
        label: '编辑',
        icon: 'i-lucide-pencil',
        onSelect: () => emit('editItem', props.category.id, item)
      },
      {
        label: '上移',
        icon: 'i-lucide-arrow-up',
        disabled: itemIndex === 0,
        onSelect: () => moveItemByStep(itemIndex, -1)
      },
      {
        label: '下移',
        icon: 'i-lucide-arrow-down',
        disabled: itemIndex === props.category.items.length - 1,
        onSelect: () => moveItemByStep(itemIndex, 1)
      }
    ],
    [
      {
        label: '删除',
        icon: 'i-lucide-trash',
        color: 'error',
        onSelect: () => emit('requestDelete', item.id)
      }
    ]
  ]
}

useBookmarkSortable(listRef, itemsModel, {
  enabled: () => props.canDragItems,
  watchElement: true,
  group: 'bookmarks-grid',
  handle: '[data-item-handle]',
  draggable: '[data-bookmark-item]',
  onUpdate: (event) => {
    restoreSortableDom(event)
    const from = event.oldDraggableIndex ?? event.oldIndex
    const to = event.newDraggableIndex ?? event.newIndex
    if (from === undefined || to === undefined || from === to) return

    nextTick(() => {
      const ids = props.category.items.map(item => item.id)
      const [moved] = ids.splice(from, 1)
      if (!moved) return
      ids.splice(to, 0, moved)
      emit('reorderItems', props.category.id, ids)
    })
  },
  onAdd: (event) => {
    const itemId = event.item.dataset.itemId
    const targetIndex = event.newDraggableIndex ?? event.newIndex ?? 0
    restoreSortableDom(event)
    if (!itemId) return

    nextTick(() => {
      emit('moveItem', itemId, props.category.id, targetIndex)
    })
  }
})
</script>

<template>
  <section
    data-category-section
    :data-category-id="category.id"
    class="pt-8 sm:pt-12"
    :class="!editMode && 'bookmark-section'"
  >
    <header class="flex items-baseline gap-3 sm:gap-4 border-b border-inverted pb-3">
      <button
        v-if="canDragCategories"
        type="button"
        data-category-handle
        class="inline-flex cursor-grab active:cursor-grabbing touch-none items-center self-center text-muted hover:text-highlighted"
        title="拖动调整分类顺序"
        aria-label="拖动调整分类顺序"
      >
        <UIcon name="i-lucide-grip-vertical" class="size-4" />
      </button>
      <span class="font-mono text-xs text-primary shrink-0">{{ String(index + 1).padStart(2, '0') }}</span>
      <h2 class="font-display text-2xl sm:text-3xl font-black text-highlighted min-w-0 truncate">
        {{ category.title }}
      </h2>
      <span class="text-sm text-muted hidden sm:inline truncate">{{ category.description }}</span>
      <div class="ms-auto flex shrink-0 items-center gap-2">
        <UButton
          v-if="editMode"
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-plus"
          @click="emit('createItem', category.id)"
        >
          添加
        </UButton>
        <span class="kicker">{{ category.items.length }}</span>
      </div>
    </header>

    <ul
      v-if="category.items.length || editMode"
      ref="listRef"
      :class="category.items.length
        ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 border-s border-default'
        : 'relative min-h-16 border border-dashed border-default bg-elevated/30 p-4 text-sm text-muted'"
    >
      <li
        v-for="(item, itemIndex) in category.items"
        :key="item.id"
        data-bookmark-item
        :data-item-id="item.id"
        class="relative border-e border-b border-default bg-default"
      >
        <div
          v-if="confirmingDeleteId === item.id"
          class="flex h-full flex-col justify-between gap-3 bg-error/5 p-3 sm:p-4"
        >
          <p class="text-sm font-medium text-highlighted">
            确认删除「{{ item.title }}」？
          </p>
          <div class="flex justify-end gap-2">
            <UButton size="xs" color="neutral" variant="ghost" @click="emit('cancelDelete')">
              取消
            </UButton>
            <UButton size="xs" color="error" :loading="busy" @click="emit('confirmDelete', item.id)">
              确认删除
            </UButton>
          </div>
        </div>

        <div v-else class="flex h-full items-stretch">
          <span
            v-if="canDragItems"
            data-item-handle
            class="flex cursor-grab active:cursor-grabbing touch-none items-center ps-2.5 text-muted/70 hover:text-highlighted"
            title="拖动排序或移至其他分类"
            aria-label="拖动书签"
          >
            <UIcon name="i-lucide-grip-vertical" class="size-4" />
          </span>

          <a
            :href="item.url"
            target="_blank"
            rel="noopener"
            class="group flex min-w-0 flex-1 items-center gap-3 transition-colors duration-300 hover:bg-elevated"
            :class="canDragItems ? 'py-3 pe-2 ps-2 sm:py-4' : 'p-3 sm:p-4'"
          >
            <BookmarksFavicon :url="item.url" :title="item.title" :icon="item.icon" />
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-1 font-medium text-highlighted">
                <span class="truncate">{{ item.title }}</span>
                <UBadge v-if="item.unlisted" color="neutral" variant="soft" size="xs" class="shrink-0">
                  仅起始页
                </UBadge>
                <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-0 -translate-x-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-x-0" />
              </span>
              <span class="block text-xs text-muted truncate">{{ item.description ?? hostOf(item.url) }}</span>
            </span>
          </a>

          <div v-if="editMode" class="flex items-start p-1.5 sm:p-2">
            <UDropdownMenu :items="itemActions(item, itemIndex)" :content="{ align: 'end' }">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-ellipsis-vertical"
                aria-label="书签操作"
              />
            </UDropdownMenu>
          </div>
        </div>
      </li>

      <li
        v-if="!category.items.length"
        data-empty-placeholder
        class="pointer-events-none select-none text-xs text-muted"
      >
        该分类暂无书签，可直接拖入书签或点击右上角「添加」。
      </li>
    </ul>

    <p v-else class="border-b border-default py-6 text-sm text-muted">
      该分类暂无书签，点击右上角「添加」即可创建。
    </p>
  </section>
</template>

<style scoped>
.bookmark-section {
  content-visibility: auto;
  contain-intrinsic-size: auto 320px;
}
</style>
