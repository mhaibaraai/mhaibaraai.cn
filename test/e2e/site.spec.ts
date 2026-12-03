import { expect, test } from '@playwright/test'

const featuredNote = '/docs/nuxt/nuxt-ui-component-detection'
const featuredRaw = `/raw${featuredNote}.md`

test('首页展示刊头与最近更新', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/YiXuan/)
  await expect(page.getByText('本期要目')).toBeVisible()
  const firstLine = page.locator('ol').first().getByRole('link').first()
  const href = await firstLine.getAttribute('href')
  await firstLine.click()
  await expect(page).toHaveURL(href!)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('首页展示新栏目并链接到各栏目首篇', async ({ page }) => {
  await page.goto('/')
  const section = page.locator('section').filter({ has: page.getByText('Sections / 栏目', { exact: true }) })
  const sections = [
    ['Nuxt 工程', featuredNote, 3],
    ['部署与运维', '/docs/deployment/docker', 7],
    ['平台集成', '/docs/platforms/iserver', 2],
    ['开发环境与工具', '/docs/tools/pnpm', 2]
  ] as const
  await expect(section.getByRole('link')).toHaveCount(sections.length)
  for (const [title, path, count] of sections) {
    const link = section.getByRole('link', { name: new RegExp(title) })
    await expect(link).toHaveAttribute('href', path)
    await expect(link).toContainText(`${count} 篇`)
  }
})

test('笔记页渲染正文与目录', async ({ page }) => {
  await page.goto(featuredNote)
  await expect(page.getByRole('heading', { level: 1, name: 'Nuxt UI componentDetection 漏检' })).toBeVisible()
  await expect(page.getByText('本文目录').filter({ visible: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Nuxt UI 官方文档' })).toHaveAttribute('href', /^https:\/\/ui\.nuxt\.com\//)
})

test('笔记入口重定向到首篇笔记', async ({ page }) => {
  await page.goto('/docs')
  await expect(page).toHaveURL(featuredNote)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('旧正文和原文地址跳转到同一篇文章', async ({ request }) => {
  const oldPath = '/docs/tools/managers/pnpm'
  const newPath = '/docs/tools/pnpm'
  for (const [from, to] of [[oldPath, newPath], [`/raw${oldPath}.md`, `/raw${newPath}.md`]] as const) {
    const response = await request.get(from, { maxRedirects: 0 })
    expect(response.status()).toBe(301)
    expect(response.headers().location).toBe(to)
    expect((await request.get(to, { maxRedirects: 0 })).ok()).toBe(true)
  }
  expect((await request.get('/docs/nuxt/seo')).status()).toBe(404)
})

test('书签页按关键词筛选', async ({ page }) => {
  await page.goto('/bookmarks')
  await page.waitForLoadState('networkidle')
  await page.getByRole('textbox', { name: '搜索书签' }).fill('regex')
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: /Regex101/ })).toBeVisible()
  await expect(main.getByRole('link', { name: /GitHub/ })).toHaveCount(0)
})

test('起始页回车跳转到搜索引擎', async ({ page }) => {
  await page.route('https://www.google.com/**', route => route.fulfill({ body: 'ok' }))
  await page.goto('/start')
  await page.waitForLoadState('networkidle')
  const input = page.getByRole('textbox', { name: '搜索或输入网址' })
  await input.fill('nuxt content')
  await input.press('Enter')
  await expect(page).toHaveURL('https://www.google.com/search?q=nuxt%20content')
})

test('快捷键打开全站搜索', async ({ page }) => {
  await page.goto(featuredNote)
  await page.waitForLoadState('networkidle')
  // Desktop Chrome 预设为 Windows UA，Nuxt UI 据此将 meta_k 映射为 Ctrl+K
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('Surge 一键安装链接指向模板', async ({ page }) => {
  await page.goto('/config/surge')
  await expect(page.getByRole('link', { name: /一键安装配置/ })).toHaveAttribute('href', /^surge:\/\/\/install-config\?url=https%3A%2F%2Fmhaibaraai\.me%2Fproxy%2Fsurge%2Ftemplate\.conf$/)
})

test('起始页允许被扩展内嵌', async ({ request }) => {
  const response = await request.get('/start')
  expect(response.headers()['content-security-policy']).toContain('chrome-extension:')
})

test('笔记提供 Markdown 原文', async ({ request }) => {
  const response = await request.get(featuredRaw)
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('text/markdown')
  const body = await response.text()
  expect(body).toContain('# Nuxt UI componentDetection 漏检')
  expect(body).toContain(`canonical_url: "https://mhaibaraai.me${featuredNote}"`)
})

test('Markdown 发现入口包含现存笔记与配置页', async ({ request }) => {
  const index = await request.get('/llms.txt')
  expect(index.ok()).toBe(true)
  expect(await index.text()).toContain('/llms-full.txt')

  const sitemap = await request.get('/sitemap.md')
  expect(sitemap.ok()).toBe(true)
  const body = await sitemap.text()
  expect(body).toContain(featuredRaw)
  expect(body).not.toContain('/raw/docs/nuxt/seo.md')
  expect(body).toContain('/raw/config/surge.md')
})

test('站点地图列出新文章地址', async ({ request }) => {
  const response = await request.get('/sitemap.xml')
  expect(response.ok()).toBe(true)
  const body = await response.text()
  expect(body).toContain(featuredNote)
  expect(body).toContain('/docs/nuxt/self-hosted-oauth-500')
  expect(body).toContain('/docs/tools/pnpm</loc>')
  expect(body).not.toContain('/docs/work-summary')
  expect(body).not.toContain('/docs/nuxt/seo')
})

test('RSS 输出最近的笔记', async ({ request }) => {
  const response = await request.get('/rss.xml')
  expect(response.headers()['content-type']).toContain('application/rss+xml')
  const body = await response.text()
  expect(body).toContain('<title>YiXuan</title>')
  expect(body.match(/<item>/g)?.length).toBeGreaterThan(0)
  expect(body).toMatch(/<link>https:\/\/mhaibaraai\.me\/docs\//)
  expect(body).toMatch(/<guid[^>]*>https:\/\/mhaibaraai\.cn\/docs\//)
})

test('未知路径显示 404 页面', async ({ page }) => {
  const response = await page.goto('/not-exist-page')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('此页已被撕去')
})

test('书签接口支持 ETag 缓存、鉴权拦截与合法域名校验', async ({ request }) => {
  const res = await request.get('/api/bookmarks')
  expect(res.ok()).toBe(true)
  const etag = res.headers().etag
  expect(etag).toBeTruthy()
  const data = await res.json()
  expect(Array.isArray(data.categories)).toBe(true)
  expect(data.categories.length).toBeGreaterThan(0)

  const notModified = await request.get('/api/bookmarks', {
    headers: { 'if-none-match': etag! }
  })
  expect(notModified.status()).toBe(304)

  const legacy = await request.get('/api/bookmarks.json')
  expect(legacy.ok()).toBe(true)
  const legacyData = await legacy.json()
  expect(Array.isArray(legacyData.categories)).toBe(true)

  const unauth = await request.post('/api/bookmarks/items', {
    data: { categoryId: 'cat-1', title: 'Test', url: 'https://example.com' }
  })
  expect(unauth.status()).toBe(401)

  const invalidHost = await request.get('/api/favicon?host=127.0.0.1')
  expect(invalidHost.status()).toBe(400)
})

test('起始页与书签页支持本地新增并跨页同步与恢复默认', async ({ page }) => {
  await page.goto('/start')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: '管理书签' }).click()
  await page.getByRole('menuitem', { name: '开启编辑模式' }).click()

  await page.getByRole('button', { name: '新增书签', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()

  await dialog.getByLabel('标题').fill('Playwright Test')
  await dialog.getByLabel('网址 (URL)').fill('https://playwright.dev')
  await dialog.getByRole('button', { name: '添加书签' }).click()

  await expect(page.getByRole('link', { name: /Playwright Test/ })).toBeVisible()

  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: /Playwright Test/ })).toBeVisible()

  await page.goto('/bookmarks')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: /Playwright Test/ })).toBeVisible()

  await page.getByRole('button', { name: '管理书签' }).click()
  await page.getByRole('menuitem', { name: '管理分类与备份' }).click()
  const catDialog = page.getByRole('dialog')
  await expect(catDialog).toBeVisible()
  await catDialog.getByRole('button', { name: '恢复默认' }).click()
  await catDialog.getByRole('button', { name: '确定重置' }).click()

  await expect(page.getByRole('link', { name: /Playwright Test/ })).toHaveCount(0)
})

test('书签页与起始页在移动端与平板视口无横向溢出且分类标签不折行', async ({ page }) => {
  for (const viewport of [{ width: 375, height: 812 }, { width: 820, height: 900 }]) {
    await page.setViewportSize(viewport)

    await page.goto('/bookmarks')
    await page.waitForLoadState('networkidle')

    const bookmarksOverflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > window.innerWidth
    )
    expect(bookmarksOverflow).toBe(false)

    const tablist = page.getByRole('tablist', { name: '书签分类' })
    const tabHeights = await tablist.getByRole('tab').evaluateAll(els =>
      els.map(el => el.getBoundingClientRect().height)
    )
    expect(tabHeights.length).toBeGreaterThan(1)
    for (const height of tabHeights) {
      expect(height).toBeLessThanOrEqual(42)
    }

    await page.goto('/start')
    await page.waitForLoadState('networkidle')
    const startOverflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > window.innerWidth
    )
    expect(startOverflow).toBe(false)
  }
})

test('分类管理弹窗使用树形展示并支持展开查看书签与拖拽排序', async ({ page }) => {
  await page.goto('/bookmarks')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: '编辑书签' }).click()

  // 在书签页直接拖拽前两个书签排序并验证刷新后保留
  const firstSection = page.locator('[data-category-section]').first()
  const items = firstSection.locator('[data-bookmark-item]')
  const firstTitle = (await items.nth(0).locator('a span.truncate').first().innerText()).trim()
  const secondTitle = (await items.nth(1).locator('a span.truncate').first().innerText()).trim()

  const firstHandle = items.nth(0).locator('[data-item-handle]')
  const secondItemBox = await items.nth(1).boundingBox()
  expect(secondItemBox).toBeTruthy()
  const firstHandleBox = await firstHandle.boundingBox()
  expect(firstHandleBox).toBeTruthy()

  await page.mouse.move(firstHandleBox!.x + firstHandleBox!.width / 2, firstHandleBox!.y + firstHandleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(secondItemBox!.x + secondItemBox!.width * 0.75, secondItemBox!.y + secondItemBox!.height / 2, { steps: 12 })
  await page.mouse.up()

  await page.reload()
  await page.waitForLoadState('networkidle')
  const reloadedItems = page.locator('[data-category-section]').first().locator('[data-bookmark-item]')
  await expect(reloadedItems.nth(0)).toContainText(secondTitle)
  await expect(reloadedItems.nth(1)).toContainText(firstTitle)

  // 打开 UTree 分类管理弹窗，展开查看书签并恢复默认
  await page.getByRole('button', { name: '编辑书签' }).click()
  await page.getByRole('button', { name: '管理分类', exact: true }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()

  await dialog.getByRole('button', { name: '展开全部' }).click()
  await expect(dialog.getByRole('tree').getByText('GitHub', { exact: true })).toBeVisible()
  await expect(dialog.getByText('全部折叠')).toBeVisible()

  await dialog.getByRole('button', { name: '恢复默认' }).click()
  await dialog.getByRole('button', { name: '确定重置' }).click()
})
