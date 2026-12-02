const nav = [
  { label: '笔记', to: '/docs', icon: 'i-lucide-notebook-pen' },
  { label: '书签', to: '/bookmarks', icon: 'i-lucide-bookmark' },
  { label: '配置', to: '/config', icon: 'i-lucide-sliders-horizontal' },
  { label: '项目', to: '/projects', icon: 'i-lucide-folder-git-2' }
]

const navMore = [
  { label: 'Now', to: '/now', icon: 'i-lucide-radio', description: '最近在做什么' },
  { label: 'Uses', to: '/uses', icon: 'i-lucide-laptop', description: '装备与软件' },
  { label: '书影音', to: '/shelf', icon: 'i-lucide-library', description: '读过、看过、听过' },
  { label: '友链', to: '/friends', icon: 'i-lucide-link', description: '朋友们的站点' },
  { label: '留言板', to: '/guestbook', icon: 'i-lucide-message-square-quote', description: '留下点什么' }
]

export default defineAppConfig({
  site: {
    author: 'YiXuan',
    since: 2024
  },
  giscus: {
    repo: 'mhaibaraai/me',
    repoId: 'R_kgDOPjxlnw',
    category: 'Guestbook',
    categoryId: ''
  },
  nav,
  navMore,
  socials: [
    { label: 'GitHub', icon: 'i-simple-icons-github', to: 'https://github.com/mhaibaraai' },
    { label: 'Email', icon: 'i-lucide-mail', to: 'mailto:hi@mhaibaraai.me' },
    { label: 'RSS', icon: 'i-lucide-rss', to: '/rss.xml' },
    { label: 'LLMs', icon: 'i-lucide-bot', to: '/llms.txt' }
  ],
  seo: {
    titleTemplate: '%s · YiXuan',
    title: 'YiXuan',
    description: 'YiXuan 的个人站：记录 Nuxt 工程、部署运维与开发工具笔记，收纳开源项目、常用书签与日常配置。'
  },
  header: {
    title: 'YiXuan',
    nav: nav.map(link => ({ ...link, activeMatch: link.to })),
    mobileNav: [...nav, ...navMore].map(({ label, to, icon }) => ({ label, to, icon }))
  },
  github: {
    dateFormat: {
      options: {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        timeZone: 'Asia/Shanghai'
      }
    }
  },
  toc: {
    title: '本文目录',
    bottom: {
      links: [
        { icon: 'i-lucide-rss', to: '/rss.xml', target: '_blank', label: 'RSS 订阅' },
        { icon: 'i-lucide-message-circle-code', to: '/llms.txt', target: '_blank', label: 'Open LLMs' }
      ]
    }
  },
  docs: {
    categories: {
      deployment: [
        { id: 'infra', title: '基础设施', icon: 'i-lucide-server' },
        { id: 'ci', title: '自动化发布', icon: 'i-lucide-workflow' }
      ]
    }
  },
  ui: {
    prose: {
      codeIcon: {
        sh: 'i-lucide:square-terminal',
        conf: 'i-lucide:file-braces-corner',
        dockerfile: 'i-vscode-icons:file-type-docker2'
      }
    }
  }
})
