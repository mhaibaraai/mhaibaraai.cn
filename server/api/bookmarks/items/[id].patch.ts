import { z } from 'zod'
import { bookmarkItemUpdateSchema } from '~~/shared/schemas/bookmarks'
import { updateBookmarkItem } from '~~/shared/utils/bookmarks-mutations'
import { requireBookmarksOwner } from '../../../utils/bookmarks-auth'
import { mutateBookmarks } from '../../../utils/bookmarks-store'

const paramsSchema = z.object({
  id: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  await requireBookmarksOwner(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const body = await readValidatedBody(event, bookmarkItemUpdateSchema.parse)
  return await mutateBookmarks(event, categories => updateBookmarkItem(categories, id, body))
})
