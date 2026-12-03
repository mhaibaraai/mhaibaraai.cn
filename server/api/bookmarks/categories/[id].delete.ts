import { z } from 'zod'
import { bookmarkDeleteCategoryQuerySchema } from '~~/shared/schemas/bookmarks'
import { deleteBookmarkCategory } from '~~/shared/utils/bookmarks-mutations'
import { requireBookmarksOwner } from '../../../utils/bookmarks-auth'
import { mutateBookmarks } from '../../../utils/bookmarks-store'

const paramsSchema = z.object({
  id: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  await requireBookmarksOwner(event)
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const { moveToCategoryId } = await getValidatedQuery(event, bookmarkDeleteCategoryQuerySchema.parse)
  return await mutateBookmarks(event, categories => deleteBookmarkCategory(categories, id, moveToCategoryId))
})
