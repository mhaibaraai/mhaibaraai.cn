import { requireBookmarksOwner } from '../../utils/bookmarks-auth'
import { resetBookmarksToSeed } from '../../utils/bookmarks-store'

export default defineEventHandler(async (event) => {
  await requireBookmarksOwner(event)
  return await resetBookmarksToSeed(event)
})
