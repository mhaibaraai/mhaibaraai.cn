<script setup lang="ts">
import { z } from 'zod'
import type {
  BookmarkItemInput,
  BookmarkItemUpdate,
  StoredBookmarkCategory,
  StoredBookmarkItem
} from '~~/shared/schemas/bookmarks'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  categories: readonly StoredBookmarkCategory[]
  editing?: { categoryId: string, item: StoredBookmarkItem } | null
  defaultCategoryId?: string
  loading?: boolean
}>()

const emit = defineEmits<{
  create: [payload: BookmarkItemInput]
  update: [id: string, payload: BookmarkItemUpdate]
  delete: [id: string]
}>()

const formSchema = z.object({
  categoryId: z.string().min(1, '请选择分类'),
  title: z.string().trim().min(1, '请输入书签标题').max(120),
  url: z.url({ protocol: /^https?$/, error: '请输入有效的 http(s) 网址' }),
  description: z.string().trim().max(300).optional(),
  icon: z.string().trim().max(120).optional(),
  tags: z.array(z.string().trim().min(1)).max(20).optional(),
  unlisted: z.boolean()
})

const confirmDelete = ref(false)

const state = reactive({
  categoryId: '',
  title: '',
  url: '',
  description: '',
  icon: '',
  tags: [] as string[],
  unlisted: false
})

const categoryOptions = computed(() =>
  props.categories.map(category => ({
    label: category.title,
    value: category.id
  }))
)

const isEditing = computed(() => Boolean(props.editing))

const previewUrl = computed(() => {
  const normalized = normalizeInputUrl(state.url)
  try {
    const parsed = new URL(normalized)
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : 'https://example.com'
  } catch {
    return 'https://example.com'
  }
})

function normalizeInputUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (/^[\w-]+(?:\.[\w-]+)+/.test(trimmed)) return `https://${trimmed}`
  return trimmed
}

function resetForm() {
  confirmDelete.value = false
  if (props.editing) {
    state.categoryId = props.editing.categoryId
    state.title = props.editing.item.title
    state.url = props.editing.item.url
    state.description = props.editing.item.description ?? ''
    state.icon = props.editing.item.icon ?? ''
    state.tags = [...(props.editing.item.tags ?? [])]
    state.unlisted = Boolean(props.editing.item.unlisted)
    return
  }

  state.categoryId = props.defaultCategoryId ?? props.categories[0]?.id ?? ''
  state.title = ''
  state.url = ''
  state.description = ''
  state.icon = ''
  state.tags = []
  state.unlisted = false
}

watch([open, () => props.editing, () => props.defaultCategoryId], ([isOpen]) => {
  if (isOpen) resetForm()
}, { immediate: true })

function handleUrlBlur() {
  const normalized = normalizeInputUrl(state.url)
  if (normalized && normalized !== state.url) {
    state.url = normalized
  }
}

function handleSubmit() {
  const url = normalizeInputUrl(state.url)
  state.url = url

  if (props.editing) {
    emit('update', props.editing.item.id, {
      categoryId: state.categoryId,
      title: state.title.trim(),
      url,
      description: state.description.trim() || null,
      icon: state.icon.trim() || null,
      tags: state.tags,
      unlisted: state.unlisted
    })
  } else {
    emit('create', {
      categoryId: state.categoryId,
      title: state.title.trim(),
      url,
      description: state.description.trim() || undefined,
      icon: state.icon.trim() || undefined,
      tags: state.tags.length ? state.tags : undefined,
      unlisted: state.unlisted || undefined
    })
  }
}

function handleDelete() {
  if (!props.editing) return
  emit('delete', props.editing.item.id)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="isEditing ? '编辑书签' : '新增书签'"
    :description="isEditing ? '修改书签信息或调整所属分类' : '向当前书签库添加一个站点'"
  >
    <template #body>
      <UForm id="bookmark-item-form" :schema="formSchema" :state="state" class="space-y-4" @submit="handleSubmit">
        <div class="flex items-center gap-3 rounded-md border border-default bg-elevated/40 p-3">
          <BookmarksFavicon :url="previewUrl" :title="state.title || 'B'" :icon="state.icon || undefined" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium text-highlighted">
              {{ state.title || '书签预览' }}
            </p>
            <p class="truncate text-xs text-muted">
              {{ state.description || hostOf(previewUrl) || '输入网址后自动解析图标' }}
            </p>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="所属分类" name="categoryId" required>
            <USelect v-model="state.categoryId" :items="categoryOptions" class="w-full" />
          </UFormField>

          <UFormField label="标题" name="title" required>
            <UInput v-model="state.title" placeholder="例如：GitHub" class="w-full" />
          </UFormField>
        </div>

        <UFormField label="网址 (URL)" name="url" required>
          <UInput
            v-model="state.url"
            type="url"
            inputmode="url"
            placeholder="https://github.com"
            class="w-full"
            @blur="handleUrlBlur"
          />
        </UFormField>

        <UFormField label="简介" name="description">
          <UInput v-model="state.description" placeholder="一句话说明用途（可选）" class="w-full" />
        </UFormField>

        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="标签" name="tags" description="回车添加标签">
            <UInputTags v-model="state.tags" placeholder="如 docs, ai" class="w-full" />
          </UFormField>

          <UFormField label="自定义图标" name="icon" description="如 i-simple-icons-github（可选）">
            <UInput v-model="state.icon" placeholder="留空自动识别" class="w-full" />
          </UFormField>
        </div>

        <UFormField name="unlisted">
          <USwitch
            v-model="state.unlisted"
            label="仅在起始页显示"
            description="开启后不在公开 /bookmarks 页展示（链接本身不加密）"
          />
        </UFormField>
      </UForm>
    </template>

    <template #footer="{ close }">
      <div class="flex w-full flex-wrap items-center justify-between gap-2">
        <div v-if="isEditing">
          <UButton
            v-if="!confirmDelete"
            size="sm"
            color="error"
            variant="ghost"
            icon="i-lucide-trash"
            @click="confirmDelete = true"
          >
            删除
          </UButton>
          <div v-else class="flex items-center gap-1.5">
            <UButton size="xs" color="neutral" variant="ghost" @click="confirmDelete = false">
              取消
            </UButton>
            <UButton size="xs" color="error" :loading="loading" @click="handleDelete">
              确认删除
            </UButton>
          </div>
        </div>
        <span v-else />

        <div class="flex items-center gap-2">
          <UButton size="sm" color="neutral" variant="ghost" @click="close">
            取消
          </UButton>
          <UButton size="sm" type="submit" form="bookmark-item-form" :loading="loading">
            {{ isEditing ? '保存修改' : '添加书签' }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
