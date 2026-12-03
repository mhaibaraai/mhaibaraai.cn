const KNOWN_HOST_ICONS: Record<string, string> = {
  'github.com': 'i-simple-icons-github',
  'vuejs.org': 'i-simple-icons-vuedotjs',
  'nuxt.com': 'i-simple-icons-nuxt',
  'tailwindcss.com': 'i-simple-icons-tailwindcss',
  'unocss.dev': 'i-simple-icons-unocss',
  'element-plus.org': 'i-simple-icons-element',
  'vitepress.dev': 'i-simple-icons-vitepress',
  'zod.dev': 'i-simple-icons-zod',
  'developer.mozilla.org': 'i-simple-icons-mdnwebdocs',
  'npmjs.com': 'i-simple-icons-npm',
  'gitee.com': 'i-simple-icons-gitee',
  'v2ex.com': 'i-simple-icons-v2ex',
  'bilibili.com': 'i-simple-icons-bilibili',
  'youtube.com': 'i-simple-icons-youtube',
  'claude.ai': 'i-simple-icons-claude',
  'anthropic.com': 'i-simple-icons-anthropic',
  'chatgpt.com': 'i-simple-icons-openai',
  'openai.com': 'i-simple-icons-openai',
  'gemini.google.com': 'i-simple-icons-googlegemini',
  'openrouter.ai': 'i-simple-icons-openrouter',
  'mapbox.com': 'i-simple-icons-mapbox',
  'arcgis.com': 'i-simple-icons-arcgis',
  'threejs.org': 'i-simple-icons-threedotjs',
  'lottiefiles.com': 'i-simple-icons-lottiefiles',
  'mail.google.com': 'i-simple-icons-gmail',
  'google.com': 'i-simple-icons-google',
  'apple.com': 'i-simple-icons-apple',
  'cloudflare.com': 'i-simple-icons-cloudflare',
  'vercel.com': 'i-simple-icons-vercel',
  'aliyun.com': 'i-simple-icons-alibabacloud',
  'digitalocean.com': 'i-simple-icons-digitalocean',
  'motion.dev': 'i-simple-icons-framer',
  'icones.js.org': 'i-simple-icons-iconify',
  'figma.com': 'i-simple-icons-figma',
  'docker.com': 'i-simple-icons-docker',
  'typescriptlang.org': 'i-simple-icons-typescript',
  'mhaibaraai.me': 'i-lucide-sparkles'
}

/** 优先使用显式图标，否则按域名匹配内置图标，减少第三方 favicon 网络请求 */
export function resolveBookmarkIcon(url: string, explicitIcon?: string): string | undefined {
  const custom = explicitIcon?.trim()
  if (custom) return custom

  let hostname: string
  try {
    hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return undefined
  }

  if (KNOWN_HOST_ICONS[hostname]) {
    return KNOWN_HOST_ICONS[hostname]
  }

  const parts = hostname.split('.')
  if (parts.length > 2) {
    const rootDomain = parts.slice(-2).join('.')
    if (KNOWN_HOST_ICONS[rootDomain]) {
      return KNOWN_HOST_ICONS[rootDomain]
    }
  }

  return undefined
}
