<script setup lang="ts">
import type {
  BookmarkCategoryInput,
  BookmarkCategoryUpdate,
  BookmarkItemInput,
  BookmarkItemUpdate,
  StoredBookmarkItem
} from '~~/shared/schemas/bookmarks'
import { notifyParentBookmarksSync } from '~/composables/useBookmarksManager'

definePageMeta({ header: false, footer: false })

const appConfig = useAppConfig()
const { data: snapshot } = await useBookmarks({ includeUnlisted: true })
const manager = useBookmarksManager(snapshot, { includeUnlisted: true })

const visible = computed(() =>
  filterBookmarks(manager.activeCategories.value, {
    includeUnlisted: true,
    includeEmpty: manager.editMode.value
  })
)

const columnsRef = useTemplateRef<HTMLElement>('columnsRef')
const visibleCategoriesModel = computed(() => [...visible.value])

useBookmarkSortable(columnsRef, visibleCategoriesModel, {
  enabled: () => manager.editMode.value,
  handle: '[data-category-handle]',
  draggable: '[data-category-column]',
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

const now = useNow({ scheduler: cb => useIntervalFn(cb, 1000) })
const time = computed(() => now.value.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }))
const greeting = computed(() => {
  const hour = now.value.getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})
const issue = computed(() => getIssue(now.value, appConfig.site.since))

const itemModalLoaded = ref(false)
const itemModalOpen = ref(false)
const categoryModalLoaded = ref(false)
const categoryModalOpen = ref(false)
const editingTarget = ref<{ categoryId: string, item: StoredBookmarkItem } | null>(null)
const defaultCategoryId = ref<string>()
const confirmingDeleteId = ref<string | null>(null)

onMounted(() => {
  if (window.parent !== window) {
    window.parent.postMessage({ type: 'yixuan:start-ready' }, '*')
    notifyParentBookmarksSync(manager.activeCategories.value, snapshot.value?.updatedAt ?? '')
  }
})

function openCreateItem(categoryId?: string) {
  editingTarget.value = null
  defaultCategoryId.value = categoryId ?? visible.value[0]?.id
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

useSeoMeta({ title: '起始页', description: '个人浏览器起始页，集成快捷搜索与常用书签。', robots: 'noindex, nofollow' })
</script>

<template>
  <div class="relative min-h-dvh overflow-x-clip">
    <ClientOnly>
      <HomeCoverCanvas class="absolute inset-x-0 top-0 h-[60vh] opacity-60" />
    </ClientOnly>

    <UContainer class="relative flex min-h-dvh flex-col py-5 sm:py-8">
      <header class="flex flex-wrap items-center justify-between gap-2 sm:gap-3 kicker">
        <NuxtLink to="/" target="_top" class="font-display text-lg normal-case tracking-normal italic font-black text-highlighted shrink-0">
          YiXuan<span class="text-primary">.</span>
        </NuxtLink>
        <div class="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 normal-case tracking-normal">
          <ClientOnly>
            <span class="kicker hidden md:inline">{{ issue.label }}</span>
          </ClientOnly>
          <BookmarksManageBar
            compact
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
          <UColorModeButton size="sm" />
        </div>
      </header>

      <section class="mt-6 sm:mt-[8vh] lg:mt-[12vh] grid gap-6 sm:gap-10 lg:grid-cols-12 lg:items-end">
        <div class="lg:col-span-5">
          <ClientOnly>
            <p class="font-display font-black leading-none text-highlighted text-[clamp(3.25rem,13vw,9.5rem)] tabular-nums tracking-tighter">
              {{ time }}
            </p>
            <p class="mt-2 sm:mt-3 text-base sm:text-lg text-toned">
              {{ greeting }}，{{ formatLongDate(now) }}
            </p>
            <template #fallback>
              <p class="text-[clamp(3.25rem,13vw,9.5rem)] leading-none">
                &nbsp;
              </p>
            </template>
          </ClientOnly>
        </div>

        <div class="lg:col-span-7">
          <StartSearchBox />
        </div>
      </section>

      <section
        ref="columnsRef"
        class="mt-10 sm:mt-16 grid gap-x-8 gap-y-8 sm:gap-y-10 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 border-t border-inverted pt-6 sm:pt-8"
      >
        <StartCategoryColumn
          v-for="category in visible"
          :key="category.id"
          :category="category"
          :edit-mode="manager.editMode.value"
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
      </section>

      <footer class="mt-auto pt-12 flex justify-between kicker">
        <NuxtLink to="/bookmarks" target="_top" class="link-wipe">
          管理书签
        </NuxtLink>
        <span>mhaibaraai.me/start</span>
      </footer>
    </UContainer>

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
  </div>
</template>
