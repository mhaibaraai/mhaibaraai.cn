import type { H3Event } from 'h3'
import { queryCollection } from '@nuxt/content/server'
import { z } from 'zod'
import type { BookmarksSnapshot, StoredBookmarkCategory } from '~~/shared/schemas/bookmarks'
import { bookmarksSnapshotSchema, storedBookmarkCategorySchema } from '~~/shared/schemas/bookmarks'
import { normalizeSeedCategories } from '~~/shared/utils/bookmarks-mutations'

interface D1PreparedStatementLike {
  bind: (...values: unknown[]) => D1PreparedStatementLike
  first: <T = Record<string, unknown>>() => Promise<T | null>
  run: () => Promise<{ success: boolean, meta?: { changes?: number } }>
}

interface D1DatabaseLike {
  prepare: (query: string) => D1PreparedStatementLike
}

interface StoredRow {
  data: string
  version: number
  updated_at: string
}

const DEFAULT_OWNER_ID = 'site'
const STORAGE_PREFIX = 'bookmarks'
const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS bookmark_store (
  owner_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
)
`.trim()

let schemaInitPromise: Promise<void> | undefined

function getD1Database(event: H3Event): D1DatabaseLike | undefined {
  const ctxCloudflare = (event.context as { cloudflare?: { env?: { DB?: D1DatabaseLike } } }).cloudflare
  const reqRuntime = (event as { req?: { runtime?: { cloudflare?: { env?: { DB?: D1DatabaseLike } } } } }).req?.runtime?.cloudflare
  const globalEnv = (globalThis as { __env__?: { DB?: D1DatabaseLike } }).__env__
  return ctxCloudflare?.env?.DB ?? reqRuntime?.env?.DB ?? globalEnv?.DB
}

async function ensureTable(db: D1DatabaseLike): Promise<void> {
  if (!schemaInitPromise) {
    schemaInitPromise = db.prepare(CREATE_TABLE_SQL).run().then(() => undefined).catch((error) => {
      schemaInitPromise = undefined
      throw error
    })
  }
  await schemaInitPromise
}

async function seedFromContent(event: H3Event): Promise<StoredBookmarkCategory[]> {
  const rows = await queryCollection(event, 'bookmarks').all()
  const categories = rows.map(({ title, icon, order, description, items }) => ({
    title,
    icon,
    order,
    description,
    items
  }))
  return normalizeSeedCategories(categories)
}

function parseRow(row: StoredRow): BookmarksSnapshot {
  const parsedCategories = z.array(storedBookmarkCategorySchema).parse(JSON.parse(row.data))
  return bookmarksSnapshotSchema.parse({
    version: row.version,
    updatedAt: row.updated_at,
    categories: parsedCategories
  })
}

async function readD1Snapshot(event: H3Event, db: D1DatabaseLike, ownerId: string): Promise<BookmarksSnapshot> {
  await ensureTable(db)

  const existing = await db
    .prepare('SELECT data, version, updated_at FROM bookmark_store WHERE owner_id = ?')
    .bind(ownerId)
    .first<StoredRow>()

  if (existing) {
    return parseRow(existing)
  }

  const seeded = await seedFromContent(event)
  const now = new Date().toISOString()
  await db
    .prepare('INSERT OR IGNORE INTO bookmark_store (owner_id, data, version, updated_at) VALUES (?, ?, 1, ?)')
    .bind(ownerId, JSON.stringify(seeded), now)
    .run()

  const inserted = await db
    .prepare('SELECT data, version, updated_at FROM bookmark_store WHERE owner_id = ?')
    .bind(ownerId)
    .first<StoredRow>()

  if (!inserted) {
    throw createError({ statusCode: 500, statusMessage: '初始化书签数据失败' })
  }

  return parseRow(inserted)
}

async function readStorageSnapshot(event: H3Event, ownerId: string): Promise<BookmarksSnapshot> {
  const storage = useStorage('data')
  const key = `${STORAGE_PREFIX}:${ownerId}`
  const existing = await storage.getItem<BookmarksSnapshot>(key)

  if (existing) {
    const parsed = bookmarksSnapshotSchema.safeParse(existing)
    if (parsed.success) return parsed.data
  }

  const seeded = await seedFromContent(event)
  const snapshot: BookmarksSnapshot = {
    version: 1,
    updatedAt: new Date().toISOString(),
    categories: seeded
  }
  await storage.setItem(key, snapshot)
  return snapshot
}

/** 获取书签快照（生产走 Cloudflare D1，本地 nitro dev 降级到 useStorage） */
export async function getBookmarksSnapshot(event: H3Event, ownerId = DEFAULT_OWNER_ID): Promise<BookmarksSnapshot> {
  const db = getD1Database(event)
  if (db) {
    return await readD1Snapshot(event, db, ownerId)
  }
  return await readStorageSnapshot(event, ownerId)
}

/** 基于当前快照执行纯函数变更并持久化，带 D1 乐观锁重试 */
export async function mutateBookmarks(
  event: H3Event,
  mutator: (categories: StoredBookmarkCategory[]) => StoredBookmarkCategory[],
  ownerId = DEFAULT_OWNER_ID
): Promise<BookmarksSnapshot> {
  const db = getD1Database(event)

  if (!db) {
    const current = await readStorageSnapshot(event, ownerId)
    let nextCategories: StoredBookmarkCategory[]
    try {
      nextCategories = z.array(storedBookmarkCategorySchema).parse(mutator(current.categories))
    } catch (error) {
      throw createError({
        statusCode: 400,
        statusMessage: error instanceof Error ? error.message : '书签变更参数无效'
      })
    }

    const nextSnapshot: BookmarksSnapshot = {
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
      categories: nextCategories
    }
    await useStorage('data').setItem(`${STORAGE_PREFIX}:${ownerId}`, nextSnapshot)
    return nextSnapshot
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const current = await readD1Snapshot(event, db, ownerId)
    let nextCategories: StoredBookmarkCategory[]
    try {
      nextCategories = z.array(storedBookmarkCategorySchema).parse(mutator(current.categories))
    } catch (error) {
      throw createError({
        statusCode: 400,
        statusMessage: error instanceof Error ? error.message : '书签变更参数无效'
      })
    }

    const now = new Date().toISOString()
    const result = await db
      .prepare('UPDATE bookmark_store SET data = ?, version = ?, updated_at = ? WHERE owner_id = ? AND version = ?')
      .bind(JSON.stringify(nextCategories), current.version + 1, now, ownerId, current.version)
      .run()

    if ((result.meta?.changes ?? 0) > 0) {
      return {
        version: current.version + 1,
        updatedAt: now,
        categories: nextCategories
      }
    }
  }

  throw createError({ statusCode: 409, statusMessage: '书签已被其他操作更新，请重试' })
}

/** 恢复为仓库 YAML 默认书签 */
export async function resetBookmarksToSeed(event: H3Event, ownerId = DEFAULT_OWNER_ID): Promise<BookmarksSnapshot> {
  const seeded = await seedFromContent(event)
  const db = getD1Database(event)

  if (!db) {
    const current = await readStorageSnapshot(event, ownerId)
    const nextSnapshot: BookmarksSnapshot = {
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
      categories: seeded
    }
    await useStorage('data').setItem(`${STORAGE_PREFIX}:${ownerId}`, nextSnapshot)
    return nextSnapshot
  }

  const current = await readD1Snapshot(event, db, ownerId)
  const now = new Date().toISOString()
  await db
    .prepare('UPDATE bookmark_store SET data = ?, version = ?, updated_at = ? WHERE owner_id = ?')
    .bind(JSON.stringify(seeded), current.version + 1, now, ownerId)
    .run()

  return {
    version: current.version + 1,
    updatedAt: now,
    categories: seeded
  }
}
