/* global chrome */
const START_ORIGIN = 'https://mhaibaraai.me'
const START_URL = `${START_ORIGIN}/start`
const BOOKMARKS_URL = `${START_ORIGIN}/api/bookmarks.json`
const CACHE_KEY = 'bookmarks'
const TIMEOUT_MS = 3000

const frame = document.getElementById('start')
const fallback = document.getElementById('fallback')
const container = document.getElementById('categories')

let ready = false
let fallbackTimer

function isHttpUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

function renderFallback(data) {
  const categories = Array.isArray(data?.categories) ? data.categories : []
  const sections = categories.map((category) => {
    const section = document.createElement('section')
    const heading = document.createElement('h2')
    heading.textContent = String(category.title ?? '')
    const list = document.createElement('ul')

    for (const item of category.items ?? []) {
      if (!isHttpUrl(item.url)) continue
      const li = document.createElement('li')
      const link = document.createElement('a')
      link.href = item.url
      link.textContent = String(item.title ?? item.url)
      li.append(link)
      list.append(li)
    }

    section.append(heading, list)
    return section
  })

  container.replaceChildren(...sections)
  frame.hidden = true
  fallback.hidden = false
}

function showFrame() {
  ready = true
  if (fallbackTimer) {
    clearTimeout(fallbackTimer)
    fallbackTimer = undefined
  }
  fallback.hidden = true
  frame.hidden = false
}

async function fetchBookmarks() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(BOOKMARKS_URL, { signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

async function showOfflineFallback() {
  if (ready) return
  const cached = await chrome.storage.local.get(CACHE_KEY)
  if (cached[CACHE_KEY]) {
    renderFallback(cached[CACHE_KEY])
    return
  }

  try {
    const data = await fetchBookmarks()
    await chrome.storage.local.set({ [CACHE_KEY]: data })
    if (!ready) renderFallback(data)
  } catch (error) {
    console.warn('[newtab] 站点不可用且无本地缓存：', error)
    renderFallback({ categories: [] })
  }
}

window.addEventListener('message', (event) => {
  if (event.origin !== START_ORIGIN) return
  const payload = event.data
  if (!payload || typeof payload !== 'object') return

  if (payload.type === 'yixuan:start-ready') {
    showFrame()
    return
  }

  if (payload.type === 'yixuan:bookmarks-sync' && Array.isArray(payload.categories)) {
    showFrame()
    chrome.storage.local.set({
      [CACHE_KEY]: {
        updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : new Date().toISOString(),
        categories: payload.categories
      }
    }).catch((error) => {
      console.warn('[newtab] 缓存书签失败：', error)
    })
  }
})

frame.addEventListener('error', () => {
  showOfflineFallback()
})

fallbackTimer = setTimeout(() => {
  showOfflineFallback()
}, TIMEOUT_MS)

frame.src = START_URL
