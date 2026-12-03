import { describe, expect, it } from 'vitest'
import { bookmarkCategorySchema } from '~~/shared/schemas/bookmarks'
import type { BookmarkCategory } from '~~/shared/schemas/bookmarks'
import { faviconUrl, filterBookmarks, hostOf, isValidFaviconHost } from '~~/shared/utils/bookmarks'

const categories: BookmarkCategory[] = [
  {
    title: '学习',
    icon: 'i-lucide-graduation-cap',
    order: 2,
    items: [
      { title: 'MDN', url: 'https://developer.mozilla.org', description: 'Web 文档', tags: ['docs'] },
      { title: '内部课程', url: 'https://example.com/course', unlisted: true }
    ]
  },
  {
    title: '娱乐',
    icon: 'i-lucide-tv',
    order: 1,
    items: [{ title: 'Bilibili', url: 'https://www.bilibili.com', tags: ['video'] }]
  }
]

describe('filterBookmarks', () => {
  it('按 order 排序并隐藏 unlisted 项', () => {
    const result = filterBookmarks(categories)
    expect(result.map(c => c.title)).toEqual(['娱乐', '学习'])
    expect(result[1]!.items.map(i => i.title)).toEqual(['MDN'])
  })

  it('includeUnlisted 时保留全部条目', () => {
    const result = filterBookmarks(categories, { includeUnlisted: true })
    expect(result[1]!.items).toHaveLength(2)
  })

  it('includeEmpty 且无搜索词时保留空分类', () => {
    const withEmpty = [
      ...categories,
      { title: '空分类', icon: 'i-lucide-folder', order: 3, items: [] }
    ]
    expect(filterBookmarks(withEmpty, { includeEmpty: true }).map(c => c.title)).toEqual(['娱乐', '学习', '空分类'])
    expect(filterBookmarks(withEmpty, { includeEmpty: true, query: 'mdn' }).map(c => c.title)).toEqual(['学习'])
  })

  it('按标题、描述、标签、域名模糊匹配，并移除空分类', () => {
    expect(filterBookmarks(categories, { query: 'web' }).flatMap(c => c.items.map(i => i.title))).toEqual(['MDN'])
    expect(filterBookmarks(categories, { query: 'VIDEO' }).map(c => c.title)).toEqual(['娱乐'])
    expect(filterBookmarks(categories, { query: 'mozilla' })).toHaveLength(1)
    expect(filterBookmarks(categories, { query: '不存在' })).toEqual([])
  })

  it('按分类过滤', () => {
    expect(filterBookmarks(categories, { category: '学习' }).map(c => c.title)).toEqual(['学习'])
  })

  it('不修改输入', () => {
    const snapshot = structuredClone(categories)
    filterBookmarks(categories, { query: 'mdn' })
    expect(categories).toEqual(snapshot)
  })
})

describe('hostOf / isValidFaviconHost / faviconUrl', () => {
  it('提取去掉 www 的主机名', () => {
    expect(hostOf('https://www.bilibili.com/v/popular')).toBe('bilibili.com')
    expect(hostOf('not a url')).toBe('')
  })

  it('校验合法的公网域名并拦截内网地址', () => {
    expect(isValidFaviconHost('github.com')).toBe(true)
    expect(isValidFaviconHost('docs.nuxt.com')).toBe(true)
    expect(isValidFaviconHost('localhost')).toBe(false)
    expect(isValidFaviconHost('127.0.0.1')).toBe(false)
    expect(isValidFaviconHost('nas.local')).toBe(false)
    expect(isValidFaviconHost('api.internal')).toBe(false)
    expect(isValidFaviconHost('')).toBe(false)
  })

  it('生成同源 favicon 代理地址', () => {
    expect(faviconUrl('https://github.com/nuxt')).toBe('/api/favicon?host=github.com')
    expect(faviconUrl('http://127.0.0.1:3000')).toBe('')
    expect(faviconUrl('not a url')).toBe('')
  })
})

describe('bookmarkCategorySchema', () => {
  it('拒绝非 http(s) 链接与空分类', () => {
    expect(bookmarkCategorySchema.safeParse({ ...categories[0], items: [{ title: 'x', url: 'javascript:alert(1)' }] }).success).toBe(false)
    expect(bookmarkCategorySchema.safeParse({ ...categories[0], items: [] }).success).toBe(false)
    expect(bookmarkCategorySchema.safeParse(categories[0]).success).toBe(true)
  })
})
