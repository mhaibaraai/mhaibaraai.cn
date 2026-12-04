import type { Ref } from 'vue'
import type {
  BookmarkCategoryInput,
  BookmarkCategoryUpdate,
  BookmarkItemInput,
  BookmarkItemUpdate,
  BookmarksSnapshot,
  StoredBookmarkCategory
} from '~~/shared/schemas/bookmarks'
import { bookmarksImportSchema } from '~~/shared/schemas/bookmarks'
import {
  addBookmarkCategory,
  addBookmarkItem,
  deleteBookmarkCategory,
  deleteBookmarkItem,
  moveBookmarkItem,
  normalizeSeedCategories,
  reorderCategories as reorderCategoryList,
  reorderCategoryItems,
  updateBookmarkCategory,
  updateBookmarkItem
} from '~~/shared/utils/bookmarks-mutations'

const LOCAL_STORAGE_KEY = 'bookmarks:local:v1'

export type BookmarksStorageMode = 'cloud' | 'local' | 'readonly'

export function notifyParentBookmarksSync(categories: readonly StoredBookmarkCategory[], updatedAt: string) {
  if (!import.meta.client || window.parent === window) return
  window.parent.postMessage({
    type: 'yixuan:bookmarks-sync',
    updatedAt,
    categories: filterBookmarks(categories, { includeUnlisted: true })
  }, '*')
}

export function useBookmarksManager(remoteSnapshot: Ref<BookmarksSnapshot | null | undefined>, options: { includeUnlisted?: boolean } = {}) {
  const toast = useToast()
  const { loggedIn, user, fetch: fetchSession, clear: clearSession } = useUserSession()

  const editMode = useState('bookmarks:edit-mode', () => false)
  const localEnabled = useState('bookmarks:local-enabled', () => false)
  const clientReady = useState('bookmarks:client-ready', () => false)
  const busy = ref(false)
  const cloudEditableSnapshot = ref<BookmarksSnapshot | null>(null)
  const oauthConfigured = useState<boolean | null>('bookmarks:oauth-configured', () => null)

  const localSnapshot = ref<BookmarksSnapshot | null>(null)

  function readLocalStorage(): BookmarksSnapshot | null {
    if (!import.meta.client) return null
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as BookmarksSnapshot
      if (!Array.isArray(parsed?.categories)) return null
      return parsed
    } catch {
      return null
    }
  }

  function writeLocalStorage(snapshot: BookmarksSnapshot | null) {
    localSnapshot.value = snapshot
    if (!import.meta.client) return
    try {
      if (snapshot) localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot))
      else localStorage.removeItem(LOCAL_STORAGE_KEY)
    } catch {
      toast.add({ title: '本地存储写入失败', color: 'error' })
    }
  }

  onMounted(async () => {
    clientReady.value = true
    localSnapshot.value = readLocalStorage()

    if (oauthConfigured.value === null) {
      $fetch<{ oauthConfigured: boolean }>('/api/bookmarks/auth-status')
        .then((res) => {
          oauthConfigured.value = res.oauthConfigured
        })
        .catch(() => {
          oauthConfigured.value = false
        })
    }
  })

  const isOwner = computed(() => Boolean(loggedIn.value && user.value?.role === 'owner'))

  const storageMode = computed<BookmarksStorageMode>(() => {
    if (isOwner.value) return 'cloud'
    if (clientReady.value && (localEnabled.value || localSnapshot.value !== null)) return 'local'
    return 'readonly'
  })

  const activeCategories = computed<StoredBookmarkCategory[]>(() => {
    if (storageMode.value === 'cloud' && cloudEditableSnapshot.value) {
      return cloudEditableSnapshot.value.categories
    }
    if (storageMode.value === 'local' && localSnapshot.value) {
      return localSnapshot.value.categories
    }
    return remoteSnapshot.value?.categories ?? []
  })

  async function ensureCloudEditableLoaded() {
    if (!isOwner.value) return
    const data = await $fetch<BookmarksSnapshot>('/api/bookmarks', {
      query: { includeUnlisted: '1', includeEmpty: '1' }
    })
    cloudEditableSnapshot.value = data
  }

  function syncRemoteCaches(snapshot: BookmarksSnapshot) {
    cloudEditableSnapshot.value = snapshot
    const publicCache = useNuxtData<BookmarksSnapshot>('bookmarks:public')
    if (publicCache.data.value) {
      publicCache.data.value = {
        ...snapshot,
        categories: filterBookmarks(snapshot.categories)
      }
    }
    const allCache = useNuxtData<BookmarksSnapshot>('bookmarks:all')
    if (allCache.data.value) {
      allCache.data.value = {
        ...snapshot,
        categories: filterBookmarks(snapshot.categories, { includeUnlisted: true })
      }
    }
    notifyParentBookmarksSync(snapshot.categories, snapshot.updatedAt)
  }

  async function ensureLocalSeed(): Promise<BookmarksSnapshot> {
    if (localSnapshot.value) return localSnapshot.value
    const base = await $fetch<BookmarksSnapshot>('/api/bookmarks', {
      query: options.includeUnlisted ? { includeUnlisted: '1' } : undefined
    }).catch(() => remoteSnapshot.value ?? { version: 1, updatedAt: new Date().toISOString(), categories: [] })

    const seeded: BookmarksSnapshot = {
      version: 1,
      updatedAt: new Date().toISOString(),
      categories: structuredClone(toRaw(base.categories))
    }
    writeLocalStorage(seeded)
    return seeded
  }

  async function runCloudMutation(fn: () => Promise<BookmarksSnapshot>, successMessage: string) {
    busy.value = true
    try {
      const next = await fn()
      syncRemoteCaches(next)
      toast.add({ title: successMessage, color: 'success' })
      return next
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '操作失败'
      toast.add({ title: '云端保存失败', description: message, color: 'error' })
      throw error
    } finally {
      busy.value = false
    }
  }

  async function runLocalMutation(
    mutator: (categories: StoredBookmarkCategory[]) => StoredBookmarkCategory[],
    successMessage?: string
  ) {
    busy.value = true
    try {
      const current = await ensureLocalSeed()
      const nextCategories = mutator(current.categories)
      const next: BookmarksSnapshot = {
        version: current.version + 1,
        updatedAt: new Date().toISOString(),
        categories: nextCategories
      }
      writeLocalStorage(next)
      localEnabled.value = true
      notifyParentBookmarksSync(next.categories, next.updatedAt)
      if (successMessage) {
        toast.add({ title: successMessage, color: 'success' })
      }
      return next
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '操作失败'
      toast.add({ title: '本地保存失败', description: message, color: 'error' })
      throw error
    } finally {
      busy.value = false
    }
  }

  let reorderQueue: Promise<void> = Promise.resolve()
  let pendingReorderCount = 0
  let lastConfirmedCloudSnapshot: BookmarksSnapshot | null = null

  async function runOptimisticReorder(
    mutator: (categories: StoredBookmarkCategory[]) => StoredBookmarkCategory[],
    cloudRequest: () => Promise<BookmarksSnapshot>
  ) {
    if (!isOwner.value) {
      return await runLocalMutation(mutator)
    }

    const baseSnapshot = cloudEditableSnapshot.value ?? remoteSnapshot.value ?? {
      version: 0,
      updatedAt: new Date().toISOString(),
      categories: activeCategories.value
    }

    if (pendingReorderCount === 0) {
      lastConfirmedCloudSnapshot = baseSnapshot
    }

    let nextCategories: StoredBookmarkCategory[]
    try {
      nextCategories = mutator(baseSnapshot.categories)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '排序参数无效'
      toast.add({ title: '排序失败', description: message, color: 'error' })
      return baseSnapshot
    }

    const optimisticSnapshot: BookmarksSnapshot = {
      version: baseSnapshot.version + 1,
      updatedAt: new Date().toISOString(),
      categories: nextCategories
    }
    syncRemoteCaches(optimisticSnapshot)

    pendingReorderCount++
    const task = reorderQueue.then(async () => {
      try {
        const serverSnapshot = await cloudRequest()
        lastConfirmedCloudSnapshot = serverSnapshot
        if (pendingReorderCount === 1) {
          syncRemoteCaches(serverSnapshot)
        }
      } catch (error: unknown) {
        const rollback = lastConfirmedCloudSnapshot
        if (rollback) {
          syncRemoteCaches(rollback)
        }
        const message = error instanceof Error ? error.message : '操作失败'
        toast.add({ title: '云端排序保存失败', description: message, color: 'error' })
      } finally {
        pendingReorderCount = Math.max(0, pendingReorderCount - 1)
      }
    })

    reorderQueue = task
    return optimisticSnapshot
  }

  async function enterEditMode() {
    if (isOwner.value) {
      await ensureCloudEditableLoaded()
      editMode.value = true
      return
    }
    await ensureLocalSeed()
    localEnabled.value = true
    editMode.value = true
  }

  function exitEditMode() {
    editMode.value = false
  }

  async function createItem(input: BookmarkItemInput) {
    if (isOwner.value) {
      return await runCloudMutation(
        () => $fetch('/api/bookmarks/items', { method: 'POST', body: input }),
        '已添加书签（已同步云端）'
      )
    }
    return await runLocalMutation(cats => addBookmarkItem(cats, input), '已添加书签（本地保存）')
  }

  async function updateItem(itemId: string, patch: BookmarkItemUpdate) {
    if (isOwner.value) {
      return await runCloudMutation(
        () => $fetch(`/api/bookmarks/items/${encodeURIComponent(itemId)}`, { method: 'PATCH', body: patch }),
        '已更新书签'
      )
    }
    return await runLocalMutation(cats => updateBookmarkItem(cats, itemId, patch), '已更新书签')
  }

  async function deleteItem(itemId: string) {
    if (isOwner.value) {
      return await runCloudMutation(
        () => $fetch(`/api/bookmarks/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' }),
        '已删除书签'
      )
    }
    return await runLocalMutation(cats => deleteBookmarkItem(cats, itemId), '已删除书签')
  }

  async function createCategory(input: BookmarkCategoryInput) {
    if (isOwner.value) {
      return await runCloudMutation(
        () => $fetch('/api/bookmarks/categories', { method: 'POST', body: input }),
        '已新增分类'
      )
    }
    return await runLocalMutation(cats => addBookmarkCategory(cats, input), '已新增分类')
  }

  async function updateCategory(categoryId: string, patch: BookmarkCategoryUpdate) {
    if (isOwner.value) {
      return await runCloudMutation(
        () => $fetch(`/api/bookmarks/categories/${encodeURIComponent(categoryId)}`, { method: 'PATCH', body: patch }),
        '已更新分类'
      )
    }
    return await runLocalMutation(cats => updateBookmarkCategory(cats, categoryId, patch), '已更新分类')
  }

  async function deleteCategory(categoryId: string, moveToCategoryId?: string) {
    if (isOwner.value) {
      return await runCloudMutation(
        () => $fetch(`/api/bookmarks/categories/${encodeURIComponent(categoryId)}`, {
          method: 'DELETE',
          query: moveToCategoryId ? { moveToCategoryId } : undefined
        }),
        '已删除分类'
      )
    }
    return await runLocalMutation(
      cats => deleteBookmarkCategory(cats, categoryId, moveToCategoryId),
      '已删除分类'
    )
  }

  async function reorderCategories(orderedIds: string[]) {
    return await runOptimisticReorder(
      cats => reorderCategoryList(cats, orderedIds),
      () => $fetch('/api/bookmarks/reorder', { method: 'PUT', body: { type: 'categories', orderedIds } })
    )
  }

  async function reorderItems(categoryId: string, orderedIds: string[]) {
    return await runOptimisticReorder(
      cats => reorderCategoryItems(cats, categoryId, orderedIds),
      () => $fetch('/api/bookmarks/reorder', { method: 'PUT', body: { type: 'items', categoryId, orderedIds } })
    )
  }

  async function moveItem(itemId: string, targetCategoryId: string, targetIndex: number) {
    return await runOptimisticReorder(
      cats => moveBookmarkItem(cats, itemId, targetCategoryId, targetIndex),
      () => $fetch('/api/bookmarks/reorder', {
        method: 'PUT',
        body: { type: 'move-item', itemId, targetCategoryId, targetIndex }
      })
    )
  }

  async function resetBookmarks() {
    if (isOwner.value) {
      return await runCloudMutation(
        () => $fetch('/api/bookmarks/reset', { method: 'POST' }),
        '已恢复为仓库默认书签'
      )
    }
    writeLocalStorage(null)
    localEnabled.value = false
    editMode.value = false
    if (remoteSnapshot.value) {
      notifyParentBookmarksSync(remoteSnapshot.value.categories, remoteSnapshot.value.updatedAt)
    }
    toast.add({ title: '已清除本地自定义，恢复为站点默认书签', color: 'success' })
    return remoteSnapshot.value ?? null
  }

  function exportJson() {
    if (!import.meta.client) return
    const payload = {
      exportedAt: new Date().toISOString(),
      categories: activeCategories.value
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `bookmarks-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function importJson(fileText: string) {
    if (isOwner.value) {
      toast.add({ title: '云端模式暂不支持整包覆盖导入，请在本地模式使用或单独编辑', color: 'warning' })
      return
    }
    const raw = JSON.parse(fileText) as unknown
    const parsed = bookmarksImportSchema.parse(raw)
    const normalized = normalizeSeedCategories(parsed.categories)
    return await runLocalMutation(() => normalized, '已导入本地书签配置')
  }

  let activeMessageListener: ((event: MessageEvent) => void) | undefined
  let activeStorageListener: ((event: StorageEvent) => void) | undefined

  function cleanupAuthListeners() {
    if (!import.meta.client) return
    if (activeMessageListener) {
      window.removeEventListener('message', activeMessageListener)
      activeMessageListener = undefined
    }
    if (activeStorageListener) {
      window.removeEventListener('storage', activeStorageListener)
      activeStorageListener = undefined
    }
  }

  onScopeDispose(cleanupAuthListeners)

  async function handleAuthComplete() {
    cleanupAuthListeners()
    await fetchSession()
    if (isOwner.value) {
      await ensureCloudEditableLoaded()
      editMode.value = true
      toast.add({ title: `欢迎回来，${user.value?.login}`, description: '已切换到云端 D1 同步模式', color: 'success' })
    } else if (loggedIn.value) {
      toast.add({ title: `已登录 @${user.value?.login}`, description: '你可使用浏览器本地自定义书签', color: 'info' })
    }
  }

  function loginWithGithub() {
    if (oauthConfigured.value === false) {
      toast.add({
        title: 'GitHub OAuth 未配置',
        description: '当前环境未设置 GitHub OAuth 密钥，已为你保留本地自定义管理能力。',
        color: 'warning'
      })
      return
    }

    cleanupAuthListeners()
    activeMessageListener = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if ((event.data as { type?: string } | null)?.type !== AUTH_COMPLETE_MESSAGE_TYPE) return
      void handleAuthComplete()
    }
    activeStorageListener = (event: StorageEvent) => {
      if (event.key !== AUTH_POPUP_STORAGE_KEY) return
      void handleAuthComplete()
    }

    window.addEventListener('message', activeMessageListener)
    window.addEventListener('storage', activeStorageListener)

    const popup = openAuthPopup('/auth/github')
    if (!popup) {
      cleanupAuthListeners()
      toast.add({
        title: '登录弹窗已被浏览器拦截',
        description: '请允许当前站点弹出窗口后重试。',
        color: 'warning'
      })
    }
  }

  async function logout() {
    await clearSession()
    cloudEditableSnapshot.value = null
    if (storageMode.value === 'readonly') editMode.value = false
    toast.add({ title: '已退出 GitHub 登录', color: 'neutral' })
  }

  return {
    loggedIn,
    user,
    isOwner,
    oauthConfigured,
    storageMode,
    editMode,
    busy,
    activeCategories,
    enterEditMode,
    exitEditMode,
    createItem,
    updateItem,
    deleteItem,
    createCategory,
    updateCategory,
    deleteCategory,
    reorderCategories,
    reorderItems,
    moveItem,
    resetBookmarks,
    exportJson,
    importJson,
    loginWithGithub,
    logout
  }
}
