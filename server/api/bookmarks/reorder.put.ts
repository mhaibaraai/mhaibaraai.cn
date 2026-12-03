import { bookmarksReorderSchema } from '~~/shared/schemas/bookmarks'
import { moveBookmarkItem, reorderCategories, reorderCategoryItems } from '~~/shared/utils/bookmarks-mutations'
import { requireBookmarksOwner } from '../../utils/bookmarks-auth'
import { mutateBookmarks } from '../../utils/bookmarks-store'

export default defineEventHandler(async (event) => {
  await requireBookmarksOwner(event)
  const body = await readValidatedBody(event, bookmarksReorderSchema.parse)

  return await mutateBookmarks(event, (categories) => {
    if (body.type === 'categories') {
      return reorderCategories(categories, body.orderedIds)
    }
    if (body.type === 'move-item') {
      return moveBookmarkItem(categories, body.itemId, body.targetCategoryId, body.targetIndex)
    }
    return reorderCategoryItems(categories, body.categoryId, body.orderedIds)
  })
})
