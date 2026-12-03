<script setup lang="ts">
import { z } from 'zod'
import type { DropdownMenuItem, TreeItem } from '@nuxt/ui'
import type {
  BookmarkCategoryInput,
  BookmarkCategoryUpdate,
  StoredBookmarkCategory,
  StoredBookmarkItem
} from '~~/shared/schemas/bookmarks'
import { resolveBookmarkTreeDrop } from '~~/shared/utils/bookmarks-mutations'
import type { BookmarksStorageMode } from '~/composables/useBookmarksManager'

interface BookmarkTreeCategoryNode extends TreeItem {
  kind: 'category'
  id: string
  label: string
  icon: string
  category: StoredBookmarkCategory
  categoryIndex: number
  children: BookmarkTreeItemNode[]
}

interface BookmarkTreeItemNode extends TreeItem {
  kind: 'item'
  id: string
  label: string
  categoryId: string
  item: StoredBookmarkItem
}

type BookmarkTreeNode = BookmarkTreeCategoryNode | BookmarkTreeItemNode

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  categories: readonly StoredBookmarkCategory[]
  storageMode: BookmarksStorageMode
  loading?: boolean
}>()

const emit = defineEmits<{
  createCategory: [payload: BookmarkCategoryInput]
  updateCategory: [id: string, payload: BookmarkCategoryUpdate]
  deleteCategory: [id: string, moveToCategoryId?: string]
  reorderCategories: [orderedIds: string[]]
  moveItem: [itemId: string, targetCategoryId: string, targetIndex: number]
  exportJson: []
  importJson: [text: string]
  resetDefaults: []
}>()

const PRESET_ICONS = [
  'i-lucide-code-xml',
  'i-lucide-bot',
  'i-lucide-folder-git-2',
  'i-lucide-map-pin',
  'i-lucide-layers',
  'i-lucide-sparkles',
  'i-lucide-palette',
  'i-lucide-wrench',
  'i-lucide-cloud',
  'i-lucide-users',
  'i-lucide-gamepad-2',
  'i-lucide-bookmark'
]

const categorySchema = z.object({
  title: z.string().trim().min(1, '请输入分类名称').max(60),
  icon: z.string().trim().min(1, '请选择或输入图标').max(80),
  description: z.string().trim().max(200).optional()
})

const DELETE_ITEMS_VALUE = '__delete__'
const editingId = ref<string | null>(null)
const formVisible = ref(false)
const deletingId = ref<string | null>(null)
const moveToId = ref<string>(DELETE_ITEMS_VALUE)
const confirmReset = ref(false)
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const treeRef = useTemplateRef<{ $el?: HTMLElement | null }>('treeRef')
const expanded = ref<string[]>([])

const state = reactive({
  title: '',
  icon: 'i-lucide-bookmark',
  description: ''
})

const deletingCategory = computed(() =>
  props.categories.find(c => c.id === deletingId.value) ?? null
)

const migrationTargets = computed(() =>
  props.categories
    .filter(c => c.id !== deletingId.value)
    .map(c => ({ label: `迁移到「${c.title}」`, value: c.id }))
)

const treeItems = computed<BookmarkTreeNode[]>(() =>
  props.categories.map((category, categoryIndex) => ({
    kind: 'category',
    id: category.id,
    label: category.title,
    icon: category.icon,
    category,
    categoryIndex,
    children: category.items.map(item => ({
      kind: 'item',
      id: item.id,
      label: item.title,
      categoryId: category.id,
      item
    }))
  }))
)

const allExpanded = computed(() =>
  props.categories.length > 0 && expanded.value.length >= props.categories.length
)

function toggleExpandAll() {
  expanded.value = allExpanded.value ? [] : props.categories.map(c => c.id)
}

function preventSelect(e: Event) {
  e.preventDefault()
}

useBookmarkSortable(() => treeRef.value?.$el ?? null, treeItems, {
  enabled: () => open.value && !props.loading,
  watchElement: true,
  handle: '[data-tree-handle]',
  onUpdate: (event) => {
    restoreSortableDom(event)
    const oldIndex = event.oldIndex
    const newIndex = event.newIndex
    if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return

    nextTick(() => {
      const action = resolveBookmarkTreeDrop(props.categories, expanded.value, oldIndex, newIndex)
      if (!action) return
      if (action.type === 'reorder-categories') {
        emit('reorderCategories', action.orderedIds)
      } else {
        emit('moveItem', action.itemId, action.targetCategoryId, action.targetIndex)
      }
    })
  }
})

watch(open, (isOpen) => {
  if (!isOpen) {
    editingId.value = null
    formVisible.value = false
    deletingId.value = null
    confirmReset.value = false
    expanded.value = []
  }
})

function startCreate() {
  editingId.value = null
  state.title = ''
  state.icon = 'i-lucide-bookmark'
  state.description = ''
  formVisible.value = true
}

function startEdit(category: StoredBookmarkCategory) {
  editingId.value = category.id
  state.title = category.title
  state.icon = category.icon
  state.description = category.description ?? ''
  formVisible.value = true
}

function submitCategory() {
  if (editingId.value) {
    emit('updateCategory', editingId.value, {
      title: state.title.trim(),
      icon: state.icon.trim(),
      description: state.description.trim() || null
    })
  } else {
    emit('createCategory', {
      title: state.title.trim(),
      icon: state.icon.trim(),
      description: state.description.trim() || undefined
    })
  }
  formVisible.value = false
  editingId.value = null
}

function moveCategory(index: number, step: -1 | 1) {
  const targetIndex = index + step
  if (targetIndex < 0 || targetIndex >= props.categories.length) return
  const ids = props.categories.map(c => c.id)
  const [moved] = ids.splice(index, 1)
  if (!moved) return
  ids.splice(targetIndex, 0, moved)
  emit('reorderCategories', ids)
}

function categoryActions(category: StoredBookmarkCategory, index: number): DropdownMenuItem[][] {
  return [
    [
      {
        label: '编辑',
        icon: 'i-lucide-pencil',
        onSelect: () => startEdit(category)
      },
      {
        label: '上移',
        icon: 'i-lucide-arrow-up',
        disabled: index === 0 || props.loading,
        onSelect: () => moveCategory(index, -1)
      },
      {
        label: '下移',
        icon: 'i-lucide-arrow-down',
        disabled: index === props.categories.length - 1 || props.loading,
        onSelect: () => moveCategory(index, 1)
      }
    ],
    [
      {
        label: '删除',
        icon: 'i-lucide-trash',
        color: 'error',
        disabled: props.categories.length <= 1,
        onSelect: () => requestDelete(category)
      }
    ]
  ]
}

function requestDelete(category: StoredBookmarkCategory) {
  deletingId.value = category.id
  const firstOther = props.categories.find(c => c.id !== category.id)
  moveToId.value = category.items.length > 0 && firstOther ? firstOther.id : DELETE_ITEMS_VALUE
}

function confirmDelete() {
  if (!deletingId.value) return
  const targetId = moveToId.value && moveToId.value !== DELETE_ITEMS_VALUE ? moveToId.value : undefined
  emit('deleteCategory', deletingId.value, targetId)
  deletingId.value = null
}

function triggerImport() {
  fileInput.value?.click()
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const text = await file.text()
  emit('importJson', text)
  input.value = ''
}

function handleReset() {
  emit('resetDefaults')
  confirmReset.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="管理书签分类与备份"
    :description="storageMode === 'cloud' ? '当前为云端 D1 同步模式，修改将实时保存' : '当前为浏览器本地自定义模式，仅保存在当前设备'"
  >
    <template #body>
      <div class="space-y-4 sm:space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm font-medium text-highlighted">分类与书签（{{ categories.length }}）</span>
          <div class="flex items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              :icon="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'"
              @click="toggleExpandAll"
            >
              {{ allExpanded ? '全部折叠' : '展开全部' }}
            </UButton>
            <UButton size="xs" icon="i-lucide-folder-plus" @click="startCreate">
              新建分类
            </UButton>
          </div>
        </div>

        <UForm
          v-if="formVisible"
          :schema="categorySchema"
          :state="state"
          class="space-y-3 rounded-md border border-default bg-elevated/40 p-3"
          @submit="submitCategory"
        >
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="分类名称" name="title" required>
              <UInput v-model="state.title" placeholder="例如：AI 工具" class="w-full" />
            </UFormField>
            <UFormField label="图标" name="icon" required>
              <UInput v-model="state.icon" placeholder="i-lucide-bookmark" class="w-full" />
            </UFormField>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <UButton
              v-for="preset in PRESET_ICONS"
              :key="preset"
              size="xs"
              :color="state.icon === preset ? 'primary' : 'neutral'"
              :variant="state.icon === preset ? 'solid' : 'ghost'"
              :icon="preset"
              :aria-label="preset"
              @click="state.icon = preset"
            />
          </div>

          <UFormField label="分类说明" name="description">
            <UInput v-model="state.description" placeholder="可选" class="w-full" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton size="xs" color="neutral" variant="ghost" @click="formVisible = false">
              取消
            </UButton>
            <UButton size="xs" type="submit" :loading="loading">
              {{ editingId ? '保存分类' : '创建分类' }}
            </UButton>
          </div>
        </UForm>

        <div
          v-if="deletingCategory"
          class="space-y-3 rounded-md border border-error/40 bg-error/5 p-3"
        >
          <p class="text-sm font-medium text-highlighted">
            确认删除分类「{{ deletingCategory.title }}」？
          </p>
          <USelect
            v-if="deletingCategory.items.length > 0 && migrationTargets.length > 0"
            v-model="moveToId"
            :items="[{ label: '连同其中书签一并删除', value: DELETE_ITEMS_VALUE }, ...migrationTargets]"
            class="w-full"
          />
          <p v-else-if="deletingCategory.items.length > 0" class="text-xs text-muted">
            该分类下有 {{ deletingCategory.items.length }} 条书签，删除后将一并移除。
          </p>
          <div class="flex justify-end gap-2">
            <UButton size="xs" color="neutral" variant="ghost" @click="deletingId = null">
              取消
            </UButton>
            <UButton size="xs" color="error" :loading="loading" @click="confirmDelete">
              确认删除
            </UButton>
          </div>
        </div>

        <div class="max-h-[45dvh] overflow-y-auto rounded-md border border-default p-1.5">
          <UTree
            ref="treeRef"
            v-model:expanded="expanded"
            :items="treeItems"
            :as="{ link: 'div' }"
            :nested="false"
            :get-key="(item: BookmarkTreeNode) => item.id"
            :on-select="preventSelect"
            size="sm"
            color="neutral"
          >
            <template #item-leading="{ item }">
              <span
                data-tree-handle
                class="inline-flex cursor-grab active:cursor-grabbing touch-none items-center text-muted/70 hover:text-highlighted"
                title="拖动排序"
                aria-label="拖动排序"
                @click.stop
              >
                <UIcon name="i-lucide-grip-vertical" class="size-3.5" />
              </span>
              <UIcon
                v-if="item.kind === 'category'"
                :name="item.icon"
                class="size-4 shrink-0 text-primary"
              />
              <BookmarksFavicon
                v-else
                :url="item.item.url"
                :title="item.item.title"
                :icon="item.item.icon"
                class="size-5!"
              />
            </template>

            <template #item-label="{ item }">
              <div v-if="item.kind === 'category'" class="flex min-w-0 items-center gap-1.5">
                <span class="truncate font-medium text-highlighted">{{ item.label }}</span>
                <span class="shrink-0 text-xs text-muted">({{ item.category.items.length }})</span>
              </div>
              <div v-else class="flex min-w-0 items-center gap-1.5">
                <span class="truncate text-toned">{{ item.label }}</span>
                <UBadge v-if="item.item.unlisted" color="neutral" variant="soft" size="xs" class="shrink-0">
                  仅起始页
                </UBadge>
              </div>
            </template>

            <template #item-trailing="{ item, expanded: isExpanded }">
              <div v-if="item.kind === 'category'" class="flex items-center gap-1">
                <UIcon
                  v-if="item.children.length"
                  name="i-lucide-chevron-down"
                  class="size-4 text-muted transition-transform duration-200"
                  :class="isExpanded && 'rotate-180'"
                />
                <div @click.stop>
                  <UDropdownMenu :items="categoryActions(item.category, item.categoryIndex)" :content="{ align: 'end' }">
                    <UButton
                      size="xs"
                      color="neutral"
                      variant="ghost"
                      icon="i-lucide-ellipsis-vertical"
                      aria-label="分类操作"
                    />
                  </UDropdownMenu>
                </div>
              </div>
              <span v-else class="hidden sm:inline text-xs text-muted truncate max-w-32">
                {{ hostOf(item.item.url) }}
              </span>
            </template>
          </UTree>
        </div>

        <p class="text-xs text-muted">
          提示：点击分类行展开其中的书签，按住左侧手柄可直接拖动调整顺序或跨分类移动。
        </p>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-default pt-4">
          <div class="flex flex-wrap gap-2">
            <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-download" @click="emit('exportJson')">
              导出 JSON
            </UButton>
            <UButton
              v-if="storageMode !== 'cloud'"
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-upload"
              @click="triggerImport"
            >
              导入 JSON
            </UButton>
            <input
              ref="fileInput"
              type="file"
              accept="application/json,.json"
              class="hidden"
              @change="handleFileChange"
            >
          </div>

          <div v-if="!confirmReset">
            <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" @click="confirmReset = true">
              恢复默认
            </UButton>
          </div>
          <div v-else class="flex items-center gap-1.5">
            <span class="text-xs text-error">确认重置？</span>
            <UButton size="xs" color="neutral" variant="ghost" @click="confirmReset = false">
              取消
            </UButton>
            <UButton size="xs" color="error" :loading="loading" @click="handleReset">
              确定重置
            </UButton>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
