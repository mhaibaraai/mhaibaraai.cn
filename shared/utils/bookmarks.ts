import type { BookmarkCategory, BookmarkItem } from '../schemas/bookmarks'

export interface BookmarkFilter {
  query?: string
  category?: string
  /** 起始页展示 unlisted 条目，公开书签页不展示 */
  includeUnlisted?: boolean
  /** 编辑模式下保留暂无书签的空分类 */
  includeEmpty?: boolean
}

const HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** 校验是否为合法的公网域名，防止 SSRF 与非法参数 */
export function isValidFaviconHost(host: string): boolean {
  const normalized = host.trim().toLowerCase()
  if (!normalized || IPV4_RE.test(normalized)) return false
  if (normalized === 'localhost' || normalized.endsWith('.local') || normalized.endsWith('.internal')) return false
  return HOSTNAME_RE.test(normalized)
}

export function faviconUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    if (!isValidFaviconHost(hostname)) return ''
    return `/api/favicon?host=${encodeURIComponent(hostname)}`
  } catch {
    return ''
  }
}

function matches(item: BookmarkItem, query: string): boolean {
  const haystack = [item.title, item.description, hostOf(item.url), ...(item.tags ?? [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return haystack.includes(query)
}

/** 按分类、关键词过滤书签并按 order 排序，返回新数组 */
export function filterBookmarks<T extends { title: string, order: number, items: BookmarkCategory['items'] }>(
  categories: readonly T[],
  filter: BookmarkFilter = {}
): T[] {
  const query = filter.query?.trim().toLowerCase() ?? ''

  return [...categories]
    .filter(category => !filter.category || category.title === filter.category)
    .sort((a, b) => a.order - b.order)
    .map(category => ({
      ...category,
      items: category.items.filter(item =>
        (filter.includeUnlisted || !item.unlisted) && (!query || matches(item, query))
      )
    }))
    .filter(category => (filter.includeEmpty && !query) || category.items.length > 0)
}
