import { z } from 'zod'

export const bookmarkItemSchema = z.object({
  title: z.string().min(1),
  url: z.url({ protocol: /^https?$/ }),
  description: z.string().optional(),
  icon: z.string().optional(),
  tags: z.array(z.string()).optional(),
  /** 不在公开书签页展示，仅出现在起始页（链接仍可被公开访问，不要放敏感地址） */
  unlisted: z.boolean().optional()
})

export const bookmarkCategorySchema = z.object({
  title: z.string().min(1),
  icon: z.string(),
  order: z.number().int(),
  description: z.string().optional(),
  items: z.array(bookmarkItemSchema).min(1)
})

export const storedBookmarkItemSchema = bookmarkItemSchema.extend({
  id: z.string().min(1)
})

export const storedBookmarkCategorySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  icon: z.string().min(1),
  order: z.number().int(),
  description: z.string().optional(),
  items: z.array(storedBookmarkItemSchema)
})

export const bookmarksSnapshotSchema = z.object({
  version: z.number().int().nonnegative(),
  updatedAt: z.string(),
  categories: z.array(storedBookmarkCategorySchema)
})

const optionalTrimmedString = z.string().trim().transform(v => v || undefined).optional()

export const bookmarkItemInputSchema = z.object({
  categoryId: z.string().min(1),
  title: z.string().trim().min(1, '标题不能为空').max(120),
  url: z.url({ protocol: /^https?$/ }),
  description: optionalTrimmedString,
  icon: optionalTrimmedString,
  tags: z.array(z.string().trim().min(1)).max(20).optional(),
  unlisted: z.boolean().optional()
})

export const bookmarkItemUpdateSchema = z.object({
  categoryId: z.string().min(1).optional(),
  title: z.string().trim().min(1, '标题不能为空').max(120).optional(),
  url: z.url({ protocol: /^https?$/ }).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  icon: z.string().trim().max(120).nullable().optional(),
  tags: z.array(z.string().trim().min(1)).max(20).optional(),
  unlisted: z.boolean().optional()
})

export const bookmarkCategoryInputSchema = z.object({
  title: z.string().trim().min(1, '分类名不能为空').max(60),
  icon: z.string().trim().min(1).default('i-lucide-bookmark'),
  description: optionalTrimmedString
})

export const bookmarkCategoryUpdateSchema = z.object({
  title: z.string().trim().min(1, '分类名不能为空').max(60).optional(),
  icon: z.string().trim().min(1).optional(),
  description: z.string().trim().max(200).nullable().optional()
})

export const bookmarksReorderSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('categories'),
    orderedIds: z.array(z.string().min(1)).min(1)
  }),
  z.object({
    type: z.literal('items'),
    categoryId: z.string().min(1),
    orderedIds: z.array(z.string().min(1)).min(1)
  }),
  z.object({
    type: z.literal('move-item'),
    itemId: z.string().min(1),
    targetCategoryId: z.string().min(1),
    targetIndex: z.number().int().min(0)
  })
])

export const bookmarkDeleteCategoryQuerySchema = z.object({
  moveToCategoryId: z.string().min(1).optional()
})

export const bookmarksImportSchema = z.object({
  categories: z.array(z.union([storedBookmarkCategorySchema, bookmarkCategorySchema]))
})

export type BookmarkItem = z.infer<typeof bookmarkItemSchema>
export type BookmarkCategory = z.infer<typeof bookmarkCategorySchema>
export type StoredBookmarkItem = z.infer<typeof storedBookmarkItemSchema>
export type StoredBookmarkCategory = z.infer<typeof storedBookmarkCategorySchema>
export type BookmarksSnapshot = z.infer<typeof bookmarksSnapshotSchema>
export type BookmarkItemInput = z.infer<typeof bookmarkItemInputSchema>
export type BookmarkItemUpdate = z.infer<typeof bookmarkItemUpdateSchema>
export type BookmarkCategoryInput = z.infer<typeof bookmarkCategoryInputSchema>
export type BookmarkCategoryUpdate = z.infer<typeof bookmarkCategoryUpdateSchema>
export type BookmarksReorderPayload = z.infer<typeof bookmarksReorderSchema>
