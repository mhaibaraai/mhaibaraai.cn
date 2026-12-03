import { z } from 'zod'
import { deleteBookmarkItem } from '~~/shared/utils/bookmarks-mutations'
import { requireBookmarksOwner } from '../../../utils/bookmarks-auth'
import { mutateBookmarks } from '../../../utils/bookmarks-store'

const paramsSchema = z.object({
  id: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  await requireBookmarksOwner(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  return await mutateBookmarks(event, categories => deleteBookmarkItem(categories, id))
})
