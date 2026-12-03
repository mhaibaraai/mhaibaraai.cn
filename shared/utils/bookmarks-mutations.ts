import type {
  BookmarkCategory,
  BookmarkCategoryInput,
  BookmarkCategoryUpdate,
  BookmarkItemInput,
  BookmarkItemUpdate,
  StoredBookmarkCategory,
  StoredBookmarkItem
} from '../schemas/bookmarks'

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function uniqueId(prefix: string, seed: string, used: Set<string>): string {
  const base = slugify(seed) || prefix
  let candidate = `${prefix}-${base}`
  let suffix = 2
  while (used.has(candidate)) {
    candidate = `${prefix}-${base}-${suffix}`
    suffix++
  }
  used.add(candidate)
  return candidate
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

function cleanOptional(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

function normalizeTags(tags: readonly string[] | undefined): string[] | undefined {
  if (!tags?.length) return undefined
  const cleaned = [...new Set(tags.map(tag => tag.trim()).filter(Boolean))]
  return cleaned.length ? cleaned : undefined
}

function normalizeOrders(categories: readonly StoredBookmarkCategory[]): StoredBookmarkCategory[] {
  return categories.map((category, index) => ({
    ...category,
    order: index + 1
  }))
}

function reorderByIds<T extends { id: string }>(list: readonly T[], orderedIds: readonly string[]): T[] {
  const map = new Map(list.map(entry => [entry.id, entry]))
  const seen = new Set<string>()
  const ordered: T[] = []

  for (const id of orderedIds) {
    const entry = map.get(id)
    if (entry && !seen.has(id)) {
      ordered.push(entry)
      seen.add(id)
    }
  }

  for (const entry of list) {
    if (!seen.has(entry.id)) ordered.push(entry)
  }

  return ordered
}

/** 将内容集合（YAML）或导入数据规范化为带稳定 ID 的书签结构 */
export function normalizeSeedCategories(
  categories: readonly (BookmarkCategory | StoredBookmarkCategory)[]
): StoredBookmarkCategory[] {
  const usedCatIds = new Set<string>()
  const usedItemIds = new Set<string>()

  const normalized = [...categories]
    .sort((a, b) => a.order - b.order)
    .map((category) => {
      const existingCatId = 'id' in category && typeof category.id === 'string' ? category.id : ''
      const catId = existingCatId && !usedCatIds.has(existingCatId)
        ? (usedCatIds.add(existingCatId), existingCatId)
        : uniqueId('cat', category.title, usedCatIds)

      const items: StoredBookmarkItem[] = category.items.map((item) => {
        const existingItemId = 'id' in item && typeof item.id === 'string' ? item.id : ''
        const itemId = existingItemId && !usedItemIds.has(existingItemId)
          ? (usedItemIds.add(existingItemId), existingItemId)
          : uniqueId('bm', `${item.title}-${item.url}`, usedItemIds)

        return {
          ...item,
          id: itemId,
          tags: normalizeTags(item.tags),
          description: cleanOptional(item.description),
          icon: cleanOptional(item.icon),
          unlisted: item.unlisted ? true : undefined
        }
      })

      return {
        id: catId,
        title: category.title,
        icon: category.icon,
        order: category.order,
        description: cleanOptional(category.description),
        items
      }
    })

  return normalizeOrders(normalized)
}

export function addBookmarkItem(
  categories: readonly StoredBookmarkCategory[],
  input: BookmarkItemInput
): StoredBookmarkCategory[] {
  const targetExists = categories.some(category => category.id === input.categoryId)
  if (!targetExists) {
    throw new Error(`分类不存在：${input.categoryId}`)
  }

  const newItem: StoredBookmarkItem = {
    id: createId('bm'),
    title: input.title.trim(),
    url: input.url.trim(),
    description: cleanOptional(input.description),
    icon: cleanOptional(input.icon),
    tags: normalizeTags(input.tags),
    unlisted: input.unlisted ? true : undefined
  }

  return categories.map(category => category.id === input.categoryId
    ? { ...category, items: [...category.items, newItem] }
    : category
  )
}

export function updateBookmarkItem(
  categories: readonly StoredBookmarkCategory[],
  itemId: string,
  patch: BookmarkItemUpdate
): StoredBookmarkCategory[] {
  let sourceCategoryId = ''
  let currentItem: StoredBookmarkItem | undefined

  for (const category of categories) {
    const found = category.items.find(item => item.id === itemId)
    if (found) {
      sourceCategoryId = category.id
      currentItem = found
      break
    }
  }

  if (!currentItem) {
    throw new Error(`书签不存在：${itemId}`)
  }

  const targetCategoryId = patch.categoryId ?? sourceCategoryId
  if (!categories.some(category => category.id === targetCategoryId)) {
    throw new Error(`目标分类不存在：${targetCategoryId}`)
  }

  const updatedItem: StoredBookmarkItem = {
    ...currentItem,
    title: patch.title !== undefined ? patch.title.trim() : currentItem.title,
    url: patch.url !== undefined ? patch.url.trim() : currentItem.url,
    description: patch.description !== undefined ? cleanOptional(patch.description) : currentItem.description,
    icon: patch.icon !== undefined ? cleanOptional(patch.icon) : currentItem.icon,
    tags: patch.tags !== undefined ? normalizeTags(patch.tags) : currentItem.tags,
    unlisted: patch.unlisted !== undefined ? (patch.unlisted ? true : undefined) : currentItem.unlisted
  }

  if (targetCategoryId === sourceCategoryId) {
    return categories.map(category => category.id === sourceCategoryId
      ? { ...category, items: category.items.map(item => item.id === itemId ? updatedItem : item) }
      : category
    )
  }

  return categories.map((category) => {
    if (category.id === sourceCategoryId) {
      return { ...category, items: category.items.filter(item => item.id !== itemId) }
    }
    if (category.id === targetCategoryId) {
      return { ...category, items: [...category.items, updatedItem] }
    }
    return category
  })
}

export function deleteBookmarkItem(
  categories: readonly StoredBookmarkCategory[],
  itemId: string
): StoredBookmarkCategory[] {
  let found = false
  const next = categories.map((category) => {
    if (!category.items.some(item => item.id === itemId)) return category
    found = true
    return { ...category, items: category.items.filter(item => item.id !== itemId) }
  })

  if (!found) {
    throw new Error(`书签不存在：${itemId}`)
  }

  return next
}

export function addBookmarkCategory(
  categories: readonly StoredBookmarkCategory[],
  input: BookmarkCategoryInput
): StoredBookmarkCategory[] {
  const nextCategory: StoredBookmarkCategory = {
    id: createId('cat'),
    title: input.title.trim(),
    icon: input.icon.trim() || 'i-lucide-bookmark',
    order: categories.length + 1,
    description: cleanOptional(input.description),
    items: []
  }

  return normalizeOrders([...categories, nextCategory])
}

export function updateBookmarkCategory(
  categories: readonly StoredBookmarkCategory[],
  categoryId: string,
  patch: BookmarkCategoryUpdate
): StoredBookmarkCategory[] {
  if (!categories.some(category => category.id === categoryId)) {
    throw new Error(`分类不存在：${categoryId}`)
  }

  return categories.map(category => category.id === categoryId
    ? {
        ...category,
        title: patch.title !== undefined ? patch.title.trim() : category.title,
        icon: patch.icon !== undefined ? patch.icon.trim() : category.icon,
        description: patch.description !== undefined ? cleanOptional(patch.description) : category.description
      }
    : category
  )
}

export function deleteBookmarkCategory(
  categories: readonly StoredBookmarkCategory[],
  categoryId: string,
  moveToCategoryId?: string
): StoredBookmarkCategory[] {
  const target = categories.find(category => category.id === categoryId)
  if (!target) {
    throw new Error(`分类不存在：${categoryId}`)
  }

  if (moveToCategoryId !== undefined) {
    if (moveToCategoryId === categoryId) {
      throw new Error('目标分类不能与待删除分类相同')
    }
    if (!categories.some(category => category.id === moveToCategoryId)) {
      throw new Error(`迁移目标分类不存在：${moveToCategoryId}`)
    }
  }

  const movedItems = moveToCategoryId ? target.items : []
  const remaining = categories
    .filter(category => category.id !== categoryId)
    .map(category => category.id === moveToCategoryId && movedItems.length
      ? { ...category, items: [...category.items, ...movedItems] }
      : category
    )

  return normalizeOrders(remaining)
}

export function reorderCategories(
  categories: readonly StoredBookmarkCategory[],
  orderedIds: readonly string[]
): StoredBookmarkCategory[] {
  return normalizeOrders(reorderByIds(categories, orderedIds))
}

export function reorderCategoryItems(
  categories: readonly StoredBookmarkCategory[],
  categoryId: string,
  orderedItemIds: readonly string[]
): StoredBookmarkCategory[] {
  if (!categories.some(category => category.id === categoryId)) {
    throw new Error(`分类不存在：${categoryId}`)
  }

  return categories.map(category => category.id === categoryId
    ? { ...category, items: reorderByIds(category.items, orderedItemIds) }
    : category
  )
}

function clampIndex(index: number, max: number): number {
  if (!Number.isFinite(index)) return 0
  return Math.max(0, Math.min(Math.trunc(index), max))
}

export function moveBookmarkItem(
  categories: readonly StoredBookmarkCategory[],
  itemId: string,
  targetCategoryId: string,
  targetIndex: number
): StoredBookmarkCategory[] {
  let sourceCategoryId = ''
  let movingItem: StoredBookmarkItem | undefined

  for (const category of categories) {
    const found = category.items.find(item => item.id === itemId)
    if (found) {
      sourceCategoryId = category.id
      movingItem = found
      break
    }
  }

  if (!movingItem) {
    throw new Error(`书签不存在：${itemId}`)
  }

  if (!categories.some(category => category.id === targetCategoryId)) {
    throw new Error(`目标分类不存在：${targetCategoryId}`)
  }

  if (sourceCategoryId === targetCategoryId) {
    return categories.map((category) => {
      if (category.id !== sourceCategoryId) return category
      const remaining = category.items.filter(item => item.id !== itemId)
      const insertAt = clampIndex(targetIndex, remaining.length)
      remaining.splice(insertAt, 0, movingItem)
      return { ...category, items: remaining }
    })
  }

  return categories.map((category) => {
    if (category.id === sourceCategoryId) {
      return { ...category, items: category.items.filter(item => item.id !== itemId) }
    }
    if (category.id === targetCategoryId) {
      const nextItems = [...category.items]
      const insertAt = clampIndex(targetIndex, nextItems.length)
      nextItems.splice(insertAt, 0, movingItem)
      return { ...category, items: nextItems }
    }
    return category
  })
}

export type BookmarkTreeDropAction
  = | { type: 'reorder-categories', orderedIds: string[] }
    | { type: 'move-item', itemId: string, targetCategoryId: string, targetIndex: number }
    | null

type FlatTreeNode
  = | { kind: 'category', categoryId: string }
    | { kind: 'item', categoryId: string, itemId: string }

/** 将拖拽前后的 UTree 扁平索引映射为分类重排或书签跨分类移动动作 */
export function resolveBookmarkTreeDrop(
  categories: readonly StoredBookmarkCategory[],
  expandedCategoryIds: readonly string[],
  oldIndex: number,
  newIndex: number
): BookmarkTreeDropAction {
  const expandedSet = new Set(expandedCategoryIds)
  const flat: FlatTreeNode[] = []

  for (const category of categories) {
    flat.push({ kind: 'category', categoryId: category.id })
    if (expandedSet.has(category.id) && category.items.length > 0) {
      for (const item of category.items) {
        flat.push({ kind: 'item', categoryId: category.id, itemId: item.id })
      }
    }
  }

  if (
    oldIndex === newIndex
    || oldIndex < 0
    || oldIndex >= flat.length
    || newIndex < 0
    || newIndex >= flat.length
  ) {
    return null
  }

  const source = flat[oldIndex]
  if (!source) return null

  const withoutSource = flat.filter((_, idx) => idx !== oldIndex)
  const prev = newIndex > 0 ? withoutSource[newIndex - 1] : undefined

  if (source.kind === 'category') {
    const currentIds = categories.map(c => c.id)
    const remainingIds = currentIds.filter(id => id !== source.categoryId)

    let orderedIds: string[]
    if (!prev) {
      orderedIds = [source.categoryId, ...remainingIds]
    } else if (prev.categoryId === source.categoryId) {
      return null
    } else {
      const prevCategoryIndex = remainingIds.indexOf(prev.categoryId)
      if (prevCategoryIndex === -1) return null
      orderedIds = [...remainingIds]
      orderedIds.splice(prevCategoryIndex + 1, 0, source.categoryId)
    }

    if (orderedIds.every((id, idx) => id === currentIds[idx])) {
      return null
    }

    return { type: 'reorder-categories', orderedIds }
  }

  if (!prev) {
    return null
  }

  if (prev.kind === 'category') {
    const targetCategory = categories.find(c => c.id === prev.categoryId)
    if (!targetCategory) return null
    if (prev.categoryId === source.categoryId && targetCategory.items[0]?.id === source.itemId) {
      return null
    }
    return {
      type: 'move-item',
      itemId: source.itemId,
      targetCategoryId: prev.categoryId,
      targetIndex: 0
    }
  }

  const targetCategory = categories.find(c => c.id === prev.categoryId)
  if (!targetCategory) return null

  const remaining = targetCategory.items.filter(item => item.id !== source.itemId)
  const prevItemIndex = remaining.findIndex(item => item.id === prev.itemId)
  if (prevItemIndex === -1) return null

  const targetIndex = prevItemIndex + 1
  if (prev.categoryId === source.categoryId) {
    const currentIndex = targetCategory.items.findIndex(item => item.id === source.itemId)
    if (currentIndex === targetIndex) return null
  }

  return {
    type: 'move-item',
    itemId: source.itemId,
    targetCategoryId: prev.categoryId,
    targetIndex
  }
}
