<script setup lang="ts">
import type {
  BookmarkCategoryInput,
  BookmarkCategoryUpdate,
  BookmarkItemInput,
  BookmarkItemUpdate,
  StoredBookmarkItem
} from '~~/shared/schemas/bookmarks'

const { data: snapshot } = await useBookmarks()
const manager = useBookmarksManager(snapshot)

const query = ref('')
const active = ref<string>()

const showUnlisted = computed(() =>
  manager.editMode.value && (manager.isOwner.value || manager.storageMode.value === 'local')
)

const baseCategories = computed(() =>
  filterBookmarks(manager.activeCategories.value, {
    includeUnlisted: showUnlisted.value,
    includeEmpty: manager.editMode.value
  })
)

const visible = computed(() =>
  filterBookmarks(baseCategories.value, {
    query: query.value,
    category: active.value,
    includeUnlisted: showUnlisted.value,
    includeEmpty: manager.editMode.value
  })
)

const total = computed(() =>
  baseCategories.value.reduce((sum, category) => sum + category.items.length, 0)
)

const tabs = computed(() =>
  baseCategories.value.map(category => ({
    id: category.id,
    title: category.title,
    icon: category.icon
  }))
)

const hasQuery = computed(() => query.value.trim().length > 0)
const canDragItems = computed(() => manager.editMode.value && !hasQuery.value)
const canDragCategories = computed(() => canDragItems.value && !active.value)

const sectionsRef = useTemplateRef<HTMLElement>('sectionsRef')
const visibleCategoriesModel = computed(() => [...visible.value])

useBookmarkSortable(sectionsRef, visibleCategoriesModel, {
  enabled: canDragCategories,
  handle: '[data-category-handle]',
  draggable: '[data-category-section]',
  onUpdate: (event) => {
    restoreSortableDom(event)
    const from = event.oldDraggableIndex ?? event.oldIndex
    const to = event.newDraggableIndex ?? event.newIndex
    if (from === undefined || to === undefined || from === to) return

    nextTick(() => {
      const ids = visible.value.map(category => category.id)
      const [moved] = ids.splice(from, 1)
      if (!moved) return
      ids.splice(to, 0, moved)
      manager.reorderCategories(ids)
    })
  }
})

const itemModalLoaded = ref(false)
const itemModalOpen = ref(false)
const categoryModalLoaded = ref(false)
const categoryModalOpen = ref(false)
const editingTarget = ref<{ categoryId: string, item: StoredBookmarkItem } | null>(null)
const defaultCategoryId = ref<string>()
const confirmingDeleteId = ref<string | null>(null)

function openCreateItem(categoryId?: string) {
  editingTarget.value = null
  defaultCategoryId.value = categoryId ?? baseCategories.value[0]?.id
  itemModalLoaded.value = true
  itemModalOpen.value = true
}

function openEditItem(categoryId: string, item: StoredBookmarkItem) {
  editingTarget.value = { categoryId, item }
  defaultCategoryId.value = categoryId
  itemModalLoaded.value = true
  itemModalOpen.value = true
}

function openCategoryModal() {
  categoryModalLoaded.value = true
  categoryModalOpen.value = true
}

async function handleEnterEdit() {
  await manager.enterEditMode()
}

async function handleCreateItem(payload: BookmarkItemInput) {
  await manager.createItem(payload)
  itemModalOpen.value = false
}

async function handleUpdateItem(id: string, payload: BookmarkItemUpdate) {
  await manager.updateItem(id, payload)
  itemModalOpen.value = false
}

async function handleDeleteItem(id: string) {
  await manager.deleteItem(id)
  confirmingDeleteId.value = null
  itemModalOpen.value = false
}

async function handleCreateCategory(payload: BookmarkCategoryInput) {
  await manager.createCategory(payload)
}

async function handleUpdateCategory(id: string, payload: BookmarkCategoryUpdate) {
  await manager.updateCategory(id, payload)
}

async function handleDeleteCategory(id: string, moveToCategoryId?: string) {
  await manager.deleteCategory(id, moveToCategoryId)
}

async function handleReorderCategories(orderedIds: string[]) {
  await manager.reorderCategories(orderedIds)
}

async function handleReorderItems(categoryId: string, orderedIds: string[]) {
  await manager.reorderItems(categoryId, orderedIds)
}

async function handleMoveItem(itemId: string, targetCategoryId: string, targetIndex: number) {
  await manager.moveItem(itemId, targetCategoryId, targetIndex)
}

useSeoMeta({
  title: '书签',
  description: '按主题整理的常用站点，涵盖开发、AI、设计、工具与日常阅读。'
})
</script>

<template>
  <UContainer class="py-10 sm:py-12 lg:py-16">
    <PageMasthead
      kicker="Bookmarks / 书签"
      title="书签"
      :description="`${total} 个常用站点，按主题归档，也是我的浏览器起始页。`"
    >
      <div class="flex flex-wrap items-center gap-2">
        <BookmarksManageBar
          :edit-mode="manager.editMode.value"
          :storage-mode="manager.storageMode.value"
          :is-owner="manager.isOwner.value"
          :logged-in="manager.loggedIn.value"
          :user-login="manager.user.value?.login"
          :oauth-configured="manager.oauthConfigured.value"
          @enter-edit="handleEnterEdit"
          @exit-edit="manager.exitEditMode"
          @add-item="openCreateItem()"
          @manage-categories="openCategoryModal"
          @login-github="manager.loginWithGithub"
          @logout="manager.logout"
        />
        <UButton
          to="/start"
          size="sm"
          color="neutral"
          variant="outline"
          trailing-icon="i-lucide-arrow-up-right"
          class="shrink-0"
        >
          打开起始页
        </UButton>
      </div>
    </PageMasthead>

    <BookmarksFilterBar
      v-model:query="query"
      v-model:active="active"
      :tabs="tabs"
      :edit-mode="manager.editMode.value"
      @reorder-categories="handleReorderCategories"
    />

    <div ref="sectionsRef" class="mt-2 sm:mt-4">
      <BookmarksCategorySection
        v-for="(category, index) in visible"
        :key="category.id"
        :category="category"
        :index="index"
        :edit-mode="manager.editMode.value"
        :can-drag-categories="canDragCategories"
        :can-drag-items="canDragItems"
        :confirming-delete-id="confirmingDeleteId"
        :busy="manager.busy.value"
        @create-item="openCreateItem"
        @edit-item="openEditItem"
        @request-delete="confirmingDeleteId = $event"
        @cancel-delete="confirmingDeleteId = null"
        @confirm-delete="handleDeleteItem"
        @reorder-items="handleReorderItems"
        @move-item="handleMoveItem"
      />
    </div>

    <p v-if="!visible.length" class="py-24 text-center text-muted">
      没有找到与「{{ query }}」相关的书签。
    </p>

    <LazyBookmarksItemModal
      v-if="itemModalLoaded"
      v-model:open="itemModalOpen"
      :categories="manager.activeCategories.value"
      :editing="editingTarget"
      :default-category-id="defaultCategoryId"
      :loading="manager.busy.value"
      @create="handleCreateItem"
      @update="handleUpdateItem"
      @delete="handleDeleteItem"
    />

    <LazyBookmarksCategoryModal
      v-if="categoryModalLoaded"
      v-model:open="categoryModalOpen"
      :categories="manager.activeCategories.value"
      :storage-mode="manager.storageMode.value"
      :loading="manager.busy.value"
      @create-category="handleCreateCategory"
      @update-category="handleUpdateCategory"
      @delete-category="handleDeleteCategory"
      @reorder-categories="handleReorderCategories"
      @move-item="handleMoveItem"
      @export-json="manager.exportJson"
      @import-json="manager.importJson"
      @reset-defaults="manager.resetBookmarks"
    />
  </UContainer>
</template>
