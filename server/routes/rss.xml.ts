import { queryCollection } from '@nuxt/content/server'
import { Feed } from 'feed'

// Keep existing GUIDs stable so subscribers do not see old entries as new.
const FEED_ID = 'https://mhaibaraai.cn'

export default defineEventHandler(async (event) => {
  const { siteUrl } = useRuntimeConfig(event).public
  const notes = await queryCollection(event, 'docs')
    .where('path', 'NOT LIKE', '%/.navigation')
    .select('path', 'title', 'description', 'meta')
    .all()
    .then(data => sortNotesByDate(data).slice(0, 30))

  const feed = new Feed({
    id: FEED_ID,
    link: siteUrl,
    title: 'YiXuan',
    description: 'YiXuan 的工程笔记：Nuxt 工程、部署运维、平台集成与开发工具。',
    language: 'zh-CN',
    copyright: `© ${new Date().getFullYear()} YiXuan`,
    favicon: `${siteUrl}/favicon.ico`,
    author: { name: 'YiXuan', link: siteUrl }
  })

  for (const note of notes) {
    feed.addItem({
      id: `${FEED_ID}${note.path}`,
      link: `${siteUrl}${note.path}`,
      title: note.title,
      description: note.description,
      date: new Date(noteDate(note) ?? Date.now())
    })
  }

  setResponseHeader(event, 'Content-Type', 'application/rss+xml; charset=utf-8')
  return feed.rss2()
})
