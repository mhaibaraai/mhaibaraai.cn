import type { BookmarksSnapshot } from '~~/shared/schemas/bookmarks'

export interface UseBookmarksOptions {
  includeUnlisted?: boolean
}

const emptySnapshot = (): BookmarksSnapshot => ({
  version: 0,
  updatedAt: '',
  categories: []
})

export function useBookmarks(options: UseBookmarksOptions = {}) {
  const includeUnlisted = options.includeUnlisted ?? false
  const key = includeUnlisted ? 'bookmarks:all' : 'bookmarks:public'

  const result = useFetch<BookmarksSnapshot>('/api/bookmarks', {
    key,
    query: includeUnlisted ? { includeUnlisted: '1' } : undefined,
    default: emptySnapshot
  })

  const categories = computed(() => result.data.value?.categories ?? [])

  return {
    ...result,
    categories
  }
}
