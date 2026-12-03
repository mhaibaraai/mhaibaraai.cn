import { getBookmarksSnapshot } from '../../utils/bookmarks-store'

/** 供 Chrome 新标签页扩展离线缓存，包含 unlisted 条目 */
export default defineEventHandler(async (event) => {
  const snapshot = await getBookmarksSnapshot(event)

  setResponseHeader(event, 'Access-Control-Allow-Origin', '*')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=60, stale-while-revalidate=300')

  return {
    updatedAt: snapshot.updatedAt,
    categories: filterBookmarks(snapshot.categories, { includeUnlisted: true })
  }
})
