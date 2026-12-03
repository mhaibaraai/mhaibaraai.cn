<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { StoredBookmarkCategory, StoredBookmarkItem } from '~~/shared/schemas/bookmarks'

const props = defineProps<{
  category: StoredBookmarkCategory
  editMode: boolean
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

function itemActions(item: StoredBookmarkItem, index: number): DropdownMenuItem[][] {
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
        disabled: index === 0,
        onSelect: () => moveItemByStep(index, -1)
      },
      {
        label: '下移',
        icon: 'i-lucide-arrow-down',
        disabled: index === props.category.items.length - 1,
        onSelect: () => moveItemByStep(index, 1)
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
  enabled: () => props.editMode,
  watchElement: true,
  group: 'start-bookmarks',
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
  <section data-category-column :data-category-id="category.id" class="min-w-0">
    <h2 class="flex items-center gap-2 kicker text-highlighted">
      <button
        v-if="editMode"
        type="button"
        data-category-handle
        class="inline-flex cursor-grab active:cursor-grabbing touch-none items-center text-muted hover:text-highlighted"
        title="拖动调整分类顺序"
        aria-label="拖动调整分类顺序"
      >
        <UIcon name="i-lucide-grip-vertical" class="size-3.5" />
      </button>
      <UIcon :name="category.icon" class="size-3.5 shrink-0 text-primary" />
      <span class="truncate">{{ category.title }}</span>
      <UButton
        v-if="editMode"
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-plus"
        class="ms-auto -my-1"
        aria-label="在此分类新增书签"
        @click="emit('createItem', category.id)"
      />
    </h2>

    <ul
      ref="listRef"
      class="mt-3 sm:mt-4 space-y-1"
      :class="editMode && !category.items.length && 'min-h-10 rounded-sm border border-dashed border-default p-2'"
    >
      <li
        v-for="(item, index) in category.items"
        :key="item.id"
        data-bookmark-item
        :data-item-id="item.id"
        class="group/row flex items-center gap-1 rounded-sm"
      >
        <template v-if="confirmingDeleteId === item.id">
          <div class="flex w-full items-center justify-between rounded-sm border border-error/40 bg-error/5 px-2 py-1 text-xs">
            <span class="truncate text-error">删除 {{ item.title }}？</span>
            <div class="flex shrink-0 items-center gap-1">
              <UButton size="xs" color="neutral" variant="ghost" @click="emit('cancelDelete')">
                取消
              </UButton>
              <UButton size="xs" color="error" :loading="busy" @click="emit('confirmDelete', item.id)">
                确认
              </UButton>
            </div>
          </div>
        </template>
        <template v-else>
          <span
            v-if="editMode"
            data-item-handle
            class="inline-flex cursor-grab active:cursor-grabbing touch-none items-center text-muted/70 hover:text-highlighted"
            title="拖动排序或移至其他分类"
            aria-label="拖动书签"
          >
            <UIcon name="i-lucide-grip-vertical" class="size-3.5" />
          </span>
          <a
            :href="item.url"
            target="_top"
            class="group -mx-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-sm px-2 py-2 sm:py-1.5 hover:bg-elevated"
          >
            <BookmarksFavicon :url="item.url" :title="item.title" :icon="item.icon" class="size-6!" />
            <span class="truncate text-sm text-toned group-hover:text-highlighted">{{ item.title }}</span>
          </a>
          <UDropdownMenu
            v-if="editMode"
            :items="itemActions(item, index)"
            :content="{ align: 'end' }"
          >
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-ellipsis-vertical"
              class="shrink-0 opacity-70 hover:opacity-100"
              aria-label="书签操作"
            />
          </UDropdownMenu>
        </template>
      </li>

      <li
        v-if="editMode && !category.items.length"
        data-empty-placeholder
        class="pointer-events-none select-none text-xs text-muted"
      >
        暂无书签，可拖入此处
      </li>
    </ul>
  </section>
</template>
