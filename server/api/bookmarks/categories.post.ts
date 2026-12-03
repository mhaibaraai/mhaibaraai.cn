import { bookmarkCategoryInputSchema } from '~~/shared/schemas/bookmarks'
import { addBookmarkCategory } from '~~/shared/utils/bookmarks-mutations'
import { requireBookmarksOwner } from '../../utils/bookmarks-auth'
import { mutateBookmarks } from '../../utils/bookmarks-store'

export default defineEventHandler(async (event) => {
  await requireBookmarksOwner(event)
  const body = await readValidatedBody(event, bookmarkCategoryInputSchema.parse)
  return await mutateBookmarks(event, categories => addBookmarkCategory(categories, body))
})
