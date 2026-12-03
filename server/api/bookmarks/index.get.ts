import { z } from 'zod'
import { getBookmarksSnapshot } from '../../utils/bookmarks-store'

const querySchema = z.object({
  includeUnlisted: z.enum(['0', '1', 'true', 'false']).optional(),
  includeEmpty: z.enum(['0', '1', 'true', 'false']).optional()
})

export default defineEventHandler(async (event) => {
  const query = await getValidatedQuery(event, querySchema.parse)
  const includeUnlisted = query.includeUnlisted === '1' || query.includeUnlisted === 'true'
  const includeEmpty = query.includeEmpty === '1' || query.includeEmpty === 'true'

  const snapshot = await getBookmarksSnapshot(event)
  const etag = `"bm-v${snapshot.version}-${includeUnlisted ? 'all' : 'pub'}-${includeEmpty ? 'empty' : 'nonempty'}"`

  setResponseHeader(event, 'ETag', etag)
  setResponseHeader(event, 'Cache-Control', 'private, no-cache')

  if (getRequestHeader(event, 'if-none-match') === etag) {
    return sendNoContent(event, 304)
  }

  return {
    version: snapshot.version,
    updatedAt: snapshot.updatedAt,
    categories: filterBookmarks(snapshot.categories, { includeUnlisted, includeEmpty })
  }
})
