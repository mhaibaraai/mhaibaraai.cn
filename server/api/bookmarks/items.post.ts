import { bookmarkItemInputSchema } from '~~/shared/schemas/bookmarks'
import { addBookmarkItem } from '~~/shared/utils/bookmarks-mutations'
import { requireBookmarksOwner } from '../../utils/bookmarks-auth'
import { mutateBookmarks } from '../../utils/bookmarks-store'

export default defineEventHandler(async (event) => {
  await requireBookmarksOwner(event)
  const body = await readValidatedBody(event, bookmarkItemInputSchema.parse)
  return await mutateBookmarks(event, categories => addBookmarkItem(categories, body))
})
