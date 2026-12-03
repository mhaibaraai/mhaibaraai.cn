import { describe, expect, it } from 'vitest'
import type { BookmarkCategory, StoredBookmarkCategory } from '~~/shared/schemas/bookmarks'
import {
  addBookmarkCategory,
  addBookmarkItem,
  deleteBookmarkCategory,
  deleteBookmarkItem,
  moveBookmarkItem,
  normalizeSeedCategories,
  reorderCategories,
  reorderCategoryItems,
  resolveBookmarkTreeDrop,
  updateBookmarkCategory,
  updateBookmarkItem
} from '~~/shared/utils/bookmarks-mutations'

const rawSeed: BookmarkCategory[] = [
  {
    title: '工具',
    icon: 'i-lucide-wrench',
    order: 2,
    items: [
      { title: 'Regex101', url: 'https://regex101.com', tags: ['regex', 'regex', ' '] }
    ]
  },
  {
    title: '开发',
    icon: 'i-lucide-code-xml',
    order: 1,
    description: '开发文档',
    items: [
      { title: 'GitHub', url: 'https://github.com', unlisted: false },
      { title: 'GitHub', url: 'https://github.com/explore' }
    ]
  }
]

describe('normalizeSeedCategories', () => {
  it('按 order 排序并生成唯一稳定 id，规范化 tags 与可选字段', () => {
    const normalized = normalizeSeedCategories(rawSeed)
    expect(normalized.map(c => c.title)).toEqual(['开发', '工具'])
    expect(normalized.map(c => c.order)).toEqual([1, 2])
    expect(normalized[0]!.items[0]!.id).not.toBe(normalized[0]!.items[1]!.id)
    expect(normalized[1]!.items[0]!.tags).toEqual(['regex'])
    expect(normalized[0]!.items[0]!.unlisted).toBeUndefined()
  })

  it('保留已有不重复的 id', () => {
    const existing: StoredBookmarkCategory[] = [
      {
        id: 'cat-custom',
        title: '自定义',
        icon: 'i-lucide-bookmark',
        order: 5,
        items: [{ id: 'bm-custom', title: 'Example', url: 'https://example.com' }]
      }
    ]
    const normalized = normalizeSeedCategories(existing)
    expect(normalized[0]!.id).toBe('cat-custom')
    expect(normalized[0]!.order).toBe(1)
    expect(normalized[0]!.items[0]!.id).toBe('bm-custom')
  })
})

describe('书签条目增删改与排序', () => {
  it('新增、编辑、跨分类移动与删除条目且不修改原数组', () => {
    const initial = normalizeSeedCategories(rawSeed)
    const snapshot = structuredClone(initial)

    const added = addBookmarkItem(initial, {
      categoryId: initial[0]!.id,
      title: 'Nuxt',
      url: 'https://nuxt.com',
      description: '  Vue 全栈框架  ',
      tags: ['nuxt', 'vue'],
      unlisted: true
    })
    const created = added[0]!.items.at(-1)!
    expect(created.title).toBe('Nuxt')
    expect(created.description).toBe('Vue 全栈框架')
    expect(created.unlisted).toBe(true)

    const updated = updateBookmarkItem(added, created.id, {
      categoryId: initial[1]!.id,
      title: 'Nuxt Docs',
      description: null,
      unlisted: false
    })
    expect(updated[0]!.items.some(i => i.id === created.id)).toBe(false)
    const moved = updated[1]!.items.find(i => i.id === created.id)!
    expect(moved.title).toBe('Nuxt Docs')
    expect(moved.description).toBeUndefined()
    expect(moved.unlisted).toBeUndefined()

    const updatedSameCategory = updateBookmarkItem(updated, created.id, { title: 'Nuxt 4' })
    expect(updatedSameCategory[1]!.items.find(i => i.id === created.id)?.title).toBe('Nuxt 4')

    const deleted = deleteBookmarkItem(updatedSameCategory, created.id)
    expect(deleted[1]!.items.some(i => i.id === created.id)).toBe(false)
    expect(initial).toEqual(snapshot)
  })

  it('分类内条目重排保留未列出的条目在末尾', () => {
    const initial = normalizeSeedCategories(rawSeed)
    const firstCat = initial[0]!
    const reordered = reorderCategoryItems(initial, firstCat.id, [firstCat.items[1]!.id])
    expect(reordered[0]!.items.map(i => i.id)).toEqual([firstCat.items[1]!.id, firstCat.items[0]!.id])
  })

  it('操作不存在的分类或条目时抛出明确错误', () => {
    const initial = normalizeSeedCategories(rawSeed)
    expect(() => addBookmarkItem(initial, { categoryId: 'missing', title: 'a', url: 'https://a.com' })).toThrow()
    expect(() => updateBookmarkItem(initial, 'missing', { title: 'x' })).toThrow()
    expect(() => updateBookmarkItem(initial, initial[0]!.items[0]!.id, { categoryId: 'missing' })).toThrow()
    expect(() => deleteBookmarkItem(initial, 'missing')).toThrow()
    expect(() => reorderCategoryItems(initial, 'missing', [])).toThrow()
  })
})

describe('分类增删改与排序', () => {
  it('新增、编辑、排序、迁移并删除分类', () => {
    const initial = normalizeSeedCategories(rawSeed)
    const added = addBookmarkCategory(initial, {
      title: '阅读',
      icon: 'i-lucide-book-open',
      description: '好文章'
    })
    const reading = added.at(-1)!
    expect(reading.items).toEqual([])
    expect(reading.order).toBe(3)

    const edited = updateBookmarkCategory(added, reading.id, {
      title: '技术阅读',
      description: null
    })
    expect(edited.at(-1)!.title).toBe('技术阅读')
    expect(edited.at(-1)!.description).toBeUndefined()

    const reordered = reorderCategories(edited, [reading.id, edited[0]!.id])
    expect(reordered.map(c => c.id)).toEqual([reading.id, edited[0]!.id, edited[1]!.id])
    expect(reordered.map(c => c.order)).toEqual([1, 2, 3])

    const migrated = deleteBookmarkCategory(reordered, edited[1]!.id, reading.id)
    expect(migrated.find(c => c.id === edited[1]!.id)).toBeUndefined()
    expect(migrated.find(c => c.id === reading.id)!.items).toHaveLength(1)
    expect(migrated.map(c => c.order)).toEqual([1, 2])
  })

  it('非法分类操作抛出错误', () => {
    const initial = normalizeSeedCategories(rawSeed)
    expect(() => updateBookmarkCategory(initial, 'missing', { title: 'x' })).toThrow()
    expect(() => deleteBookmarkCategory(initial, 'missing')).toThrow()
    expect(() => deleteBookmarkCategory(initial, initial[0]!.id, initial[0]!.id)).toThrow()
    expect(() => deleteBookmarkCategory(initial, initial[0]!.id, 'missing')).toThrow()
  })
})

describe('moveBookmarkItem 跨分类与同分类移动', () => {
  it('支持同分类移动、跨分类插入、空分类移入及越界索引裁剪', () => {
    const withEmpty = addBookmarkCategory(normalizeSeedCategories(rawSeed), {
      title: '空分类',
      icon: 'i-lucide-bookmark'
    })
    const snapshot = structuredClone(withEmpty)
    const dev = withEmpty[0]!
    const tools = withEmpty[1]!
    const empty = withEmpty[2]!
    const firstDevItem = dev.items[0]!
    const secondDevItem = dev.items[1]!

    // 同分类移动：index 1 -> index 0
    const sameCategory = moveBookmarkItem(withEmpty, secondDevItem.id, dev.id, 0)
    expect(sameCategory[0]!.items.map(i => i.id)).toEqual([secondDevItem.id, firstDevItem.id])

    // 跨分类插入并裁剪负索引 / 超大索引
    const crossInsert = moveBookmarkItem(sameCategory, firstDevItem.id, tools.id, 99)
    expect(crossInsert[0]!.items.map(i => i.id)).toEqual([secondDevItem.id])
    expect(crossInsert[1]!.items.map(i => i.id)).toEqual([tools.items[0]!.id, firstDevItem.id])

    // 移入空分类
    const toEmpty = moveBookmarkItem(crossInsert, secondDevItem.id, empty.id, -5)
    expect(toEmpty[0]!.items).toHaveLength(0)
    expect(toEmpty[2]!.items.map(i => i.id)).toEqual([secondDevItem.id])

    // 不修改原数组
    expect(withEmpty).toEqual(snapshot)
  })

  it('书签或目标分类不存在时抛出错误', () => {
    const initial = normalizeSeedCategories(rawSeed)
    expect(() => moveBookmarkItem(initial, 'missing-item', initial[0]!.id, 0)).toThrow()
    expect(() => moveBookmarkItem(initial, initial[0]!.items[0]!.id, 'missing-cat', 0)).toThrow()
  })
})

describe('resolveBookmarkTreeDrop 树形拖拽目标解析', () => {
  it('解析折叠/展开状态下的分类重排与无意义拖拽', () => {
    const base = normalizeSeedCategories(rawSeed)
    const cats = addBookmarkCategory(base, { title: '空分类', icon: 'i-lucide-bookmark' })
    const [dev, tools, empty] = cats

    // 全部折叠：[dev(0), tools(1), empty(2)]，将 empty 拖到首位
    expect(resolveBookmarkTreeDrop(cats, [], 2, 0)).toEqual({
      type: 'reorder-categories',
      orderedIds: [empty!.id, dev!.id, tools!.id]
    })

    // 展开 dev：[dev(0), devItem0(1), devItem1(2), tools(3), empty(4)]
    // 把 dev 拖到自己的子节点之间（newIndex=1），应返回 null
    expect(resolveBookmarkTreeDrop(cats, [dev!.id], 0, 1)).toBeNull()

    // 把 dev 拖到 tools 后面（newIndex=3 -> withoutSource 后为 [devItem0, devItem1, tools, empty]，prev 是 tools）
    expect(resolveBookmarkTreeDrop(cats, [dev!.id], 0, 3)).toEqual({
      type: 'reorder-categories',
      orderedIds: [tools!.id, dev!.id, empty!.id]
    })
  })

  it('解析同分类及跨分类书签拖拽与边界约束', () => {
    const base = normalizeSeedCategories(rawSeed)
    const cats = addBookmarkCategory(base, { title: '空分类', icon: 'i-lucide-bookmark' })
    const [dev, tools, empty] = cats
    const devItem0 = dev!.items[0]!
    const devItem1 = dev!.items[1]!
    const toolsItem0 = tools!.items[0]!

    // 全部展开：[dev(0), devItem0(1), devItem1(2), tools(3), toolsItem0(4), empty(5)]
    const expanded = [dev!.id, tools!.id, empty!.id]

    // 不能把书签拖到第一个分类上面
    expect(resolveBookmarkTreeDrop(cats, expanded, 1, 0)).toBeNull()

    // devItem1(2) 拖到 dev(0) 下方第一位(1) -> targetIndex = 0
    expect(resolveBookmarkTreeDrop(cats, expanded, 2, 1)).toEqual({
      type: 'move-item',
      itemId: devItem1.id,
      targetCategoryId: dev!.id,
      targetIndex: 0
    })

    // devItem0(1) 拖到 devItem0 自己原位 / 已经第一位 -> null
    expect(resolveBookmarkTreeDrop(cats, expanded, 1, 1)).toBeNull()

    // devItem0(1) 跨分类拖到 toolsItem0(4) 之后 (newIndex = 4)
    expect(resolveBookmarkTreeDrop(cats, expanded, 1, 4)).toEqual({
      type: 'move-item',
      itemId: devItem0.id,
      targetCategoryId: tools!.id,
      targetIndex: 1
    })

    // toolsItem0(4) 拖到折叠分类 tools 或空分类 empty(5) 下方 -> 插入目标分类首位
    expect(resolveBookmarkTreeDrop(cats, expanded, 1, 5)).toEqual({
      type: 'move-item',
      itemId: devItem0.id,
      targetCategoryId: empty!.id,
      targetIndex: 0
    })

    // dev 折叠，tools 展开：[dev(0), tools(1), toolsItem0(2), empty(3)] -> 把 toolsItem0(2) 拖到 dev 下方(newIndex=1)
    expect(resolveBookmarkTreeDrop(cats, [tools!.id], 2, 1)).toEqual({
      type: 'move-item',
      itemId: toolsItem0.id,
      targetCategoryId: dev!.id,
      targetIndex: 0
    })
  })
})
