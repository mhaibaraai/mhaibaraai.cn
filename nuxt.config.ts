import pkg from './package.json'

const SITE_URL = pkg.homepage
const SITE_NAME = 'YiXuan'
const localD1Id = '00000000-0000-0000-0000-000000000000'
const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID || localD1Id

const movedNotes = {
  'nuxt/troubleshooting/nuxt-ui-component-detection': 'nuxt/nuxt-ui-component-detection',
  'nuxt/troubleshooting/self-hosted-oauth-500': 'nuxt/self-hosted-oauth-500',
  'guides/deployment/docker': 'deployment/docker',
  'guides/deployment/database': 'deployment/database',
  'guides/deployment/ssl-certificate': 'deployment/ssl-certificate',
  'guides/deployment/github-actions': 'deployment/github-actions',
  'guides/deployment/github-ci-mirror-acceleration': 'deployment/github-ci-mirror-acceleration',
  'guides/platforms/gitlab-ci': 'deployment/gitlab-ci',
  'guides/platforms/iserver': 'platforms/iserver',
  'guides/platforms/dingtalk': 'platforms/dingtalk',
  'tools/managers/pnpm': 'tools/pnpm'
}

const movedNoteRedirects = Object.fromEntries(
  Object.entries(movedNotes).flatMap(([from, to]) => [
    [`/docs/${from}`, { redirect: { to: `/docs/${to}`, statusCode: 301 }, prerender: false }],
    [`/raw/docs/${from}.md`, { redirect: { to: `/raw/docs/${to}.md`, statusCode: 301 }, prerender: false }]
  ])
)

export default defineNuxtConfig({
  extends: ['@movk/nuxt-docs'],

  modules: [
    '@nuxt/eslint',
    'nuxt-auth-utils'
  ],

  $production: {
    site: {
      url: SITE_URL
    },
    content: {
      database: { type: 'd1', bindingName: 'DB' }
    },
    runtimeConfig: {
      session: {
        cookie: {
          sameSite: 'none',
          secure: true
        }
      }
    },
    nitro: {
      preset: 'cloudflare_module',
      cloudflare: {
        deployConfig: true,
        nodeCompat: true,
        wrangler: {
          d1_databases: [{
            binding: 'DB',
            database_name: 'me-content',
            database_id: databaseId
          }]
        }
      },
      // Cloudflare merges matching headers. Set these cache headers in public/_headers in override order.
      routeRules: {
        '/_nuxt/**': { cache: { maxAge: 0 } },
        '/_nuxt/builds/**': { cache: { maxAge: 0 } },
        '/_nuxt/builds/meta/**': { cache: { maxAge: 0 } }
      }
    },
    hooks: {
      'nitro:build:before'() {
        if (process.env.WORKERS_CI === '1' && databaseId === localD1Id) {
          throw new Error('Set CLOUDFLARE_D1_DATABASE_ID in Workers Builds before deploying.')
        }
      }
    },
    ogImage: {
      buildCache: { base: 'node_modules/.cache/nuxt/og-image' }
    }
  },

  devtools: { enabled: true },

  app: {
    head: {
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/icon.svg' },
        { rel: 'alternate', type: 'application/rss+xml', title: SITE_NAME, href: '/rss.xml' }
      ]
    }
  },

  site: { name: SITE_NAME },

  content: {
    build: {
      markdown: {
        toc: { depth: 3 },
        highlight: {
          langs: ['bash', 'sh', 'shell', 'diff', 'json', 'jsonc', 'js', 'ts', 'tsx', 'html', 'css', 'scss', 'vue', 'mdc', 'md', 'yaml', 'toml', 'ini', 'java', 'xml', 'sql', 'dockerfile', 'nginx', 'properties']
        }
      }
    }
  },

  ui: {
    eslint: true,
    experimental: { componentDetection: true }
  },

  runtimeConfig: {
    bookmarksOwnerGithub: 'mhaibaraai',
    session: {
      maxAge: 60 * 60 * 24 * 30
    },
    public: {
      version: pkg.version,
      siteUrl: SITE_URL
    }
  },

  routeRules: {
    '/bookmarks': { prerender: false },
    '/start': { prerender: false, headers: { 'Content-Security-Policy': 'frame-ancestors \'self\' chrome-extension:' }, robots: false },
    ...movedNoteRedirects,
    '/docs': { redirect: '/docs/nuxt/nuxt-ui-component-detection', prerender: false },
    '/docs/nuxt': { redirect: '/docs/nuxt/nuxt-ui-component-detection', prerender: false },
    '/docs/deployment': { redirect: '/docs/deployment/docker', prerender: false },
    '/docs/platforms': { redirect: '/docs/platforms/iserver', prerender: false },
    '/docs/tools': { redirect: '/docs/tools/pnpm', prerender: false },
    '/docs/nuxt/troubleshooting': { redirect: '/docs/nuxt/nuxt-ui-component-detection', prerender: false },
    '/docs/guides': { redirect: '/docs/deployment/docker', prerender: false },
    '/docs/guides/deployment': { redirect: '/docs/deployment/docker', prerender: false },
    '/docs/guides/platforms': { redirect: '/docs/platforms/iserver', prerender: false },
    '/docs/tools/managers': { redirect: '/docs/tools/pnpm', prerender: false },
    '/config': { redirect: '/config/surge', prerender: false }
  },

  compatibilityDate: '2026-06-30',

  nitro: {
    prerender: {
      routes: ['/rss.xml']
    }
  },

  aiChat: {
    enabled: false
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  llms: {
    domain: SITE_URL,
    title: SITE_NAME,
    description: 'YiXuan 的个人站：工程笔记、开源项目、常用书签与日常配置。',
    full: {
      title: SITE_NAME,
      description: 'YiXuan 的个人站。内容涵盖 Nuxt 工程、部署与运维、平台集成、开发环境与工具等实战笔记，以及 Movk 系列开源项目、个人配置与常用书签。'
    },
    notes: ['Nuxt 工程', '部署与运维', '开源项目', '开发工具']
  },

  mcp: {
    name: 'mhaibaraai.me',
    browserRedirect: '/docs'
  },

  robots: {
    disallow: ['/start', '/api/bookmarks/', '/api/favicon', '/auth/']
  },

  sitemap: {
    exclude: ['/start']
  }
})
