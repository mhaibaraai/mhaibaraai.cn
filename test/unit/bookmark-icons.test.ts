import { describe, expect, it } from 'vitest'
import { resolveBookmarkIcon } from '~/utils/bookmark-icons'

describe('resolveBookmarkIcon', () => {
  it('优先返回显式指定的图标', () => {
    expect(resolveBookmarkIcon('https://github.com', 'i-lucide-star')).toBe('i-lucide-star')
  })

  it('精确匹配常见域名与 www 前缀域名', () => {
    expect(resolveBookmarkIcon('https://github.com/nuxt/nuxt')).toBe('i-simple-icons-github')
    expect(resolveBookmarkIcon('https://www.bilibili.com')).toBe('i-simple-icons-bilibili')
    expect(resolveBookmarkIcon('https://developer.mozilla.org/zh-CN')).toBe('i-simple-icons-mdnwebdocs')
  })

  it('子域名回退匹配主域名', () => {
    expect(resolveBookmarkIcon('https://cn.vuejs.org')).toBe('i-simple-icons-vuedotjs')
    expect(resolveBookmarkIcon('https://ui.nuxt.com')).toBe('i-simple-icons-nuxt')
    expect(resolveBookmarkIcon('https://docs.mapbox.com')).toBe('i-simple-icons-mapbox')
    expect(resolveBookmarkIcon('https://dash.cloudflare.com')).toBe('i-simple-icons-cloudflare')
    expect(resolveBookmarkIcon('https://nuxt.mhaibaraai.me')).toBe('i-lucide-sparkles')
  })

  it('未命中或非法 URL 返回 undefined', () => {
    expect(resolveBookmarkIcon('https://unknown-example-domain.org')).toBeUndefined()
    expect(resolveBookmarkIcon('not-a-url')).toBeUndefined()
  })
})
