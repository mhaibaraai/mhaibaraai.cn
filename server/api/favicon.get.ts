import { z } from 'zod'

const querySchema = z.object({
  host: z.string().trim().min(1).max(253)
})

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/webp',
  'image/jpeg',
  'image/gif'
])

const MAX_ICON_BYTES = 512 * 1024
const UPSTREAM_TIMEOUT_MS = 1500

interface EdgeCacheStorage {
  default?: {
    match: (req: Request) => Promise<Response | undefined>
    put: (req: Request, res: Response) => Promise<void>
  }
}

function getEdgeCache() {
  if (typeof caches === 'undefined') return undefined
  return (caches as unknown as EdgeCacheStorage).default
}

function getWaitUntil(event: Parameters<typeof getRequestURL>[0]): ((p: Promise<unknown>) => void) | undefined {
  const ctx = event.context as { waitUntil?: (p: Promise<unknown>) => void, cloudflare?: { context?: { waitUntil?: (p: Promise<unknown>) => void } } }
  return ctx.waitUntil ?? ctx.cloudflare?.context?.waitUntil
}

async function fetchUpstreamIcon(url: string): Promise<{ body: ArrayBuffer, contentType: string }> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    headers: { Accept: 'image/png,image/webp,image/x-icon,image/*;q=0.8' }
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  const rawType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? ''
  if (!ALLOWED_IMAGE_TYPES.has(rawType)) {
    throw new Error(`Unsupported MIME: ${rawType}`)
  }

  const body = await response.arrayBuffer()
  if (body.byteLength === 0 || body.byteLength > MAX_ICON_BYTES) {
    throw new Error(`Invalid body size: ${body.byteLength}`)
  }

  return { body, contentType: rawType }
}

export default defineEventHandler(async (event) => {
  const { host } = await getValidatedQuery(event, querySchema.parse)
  const normalizedHost = host.toLowerCase()

  if (!isValidFaviconHost(normalizedHost)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid favicon host' })
  }

  const edgeCache = getEdgeCache()
  const requestUrl = getRequestURL(event)
  const cacheKey = new Request(new URL(`/api/favicon?host=${encodeURIComponent(normalizedHost)}`, requestUrl.origin).toString())

  if (edgeCache) {
    const cached = await edgeCache.match(cacheKey)
    if (cached) return cached
  }

  const encodedHost = encodeURIComponent(normalizedHost)
  const upstreams = [
    `https://www.google.com/s2/favicons?domain=${encodedHost}&sz=64`,
    `https://icons.duckduckgo.com/ip3/${encodedHost}.ico`
  ]

  try {
    const icon = await Promise.any(upstreams.map(fetchUpstreamIcon))
    const response = new Response(icon.body, {
      status: 200,
      headers: {
        'Content-Type': icon.contentType,
        'Cache-Control': 'public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000',
        'X-Content-Type-Options': 'nosniff'
      }
    })

    if (edgeCache) {
      const waitUntil = getWaitUntil(event)
      const putPromise = edgeCache.put(cacheKey, response.clone())
      if (waitUntil) waitUntil(putPromise)
      else await putPromise
    }

    return response
  } catch {
    const notFound = new Response(null, {
      status: 404,
      statusText: 'Favicon not found',
      headers: { 'Cache-Control': 'public, max-age=3600' }
    })

    if (edgeCache) {
      const waitUntil = getWaitUntil(event)
      const putPromise = edgeCache.put(cacheKey, notFound.clone())
      if (waitUntil) waitUntil(putPromise)
      else await putPromise
    }

    return notFound
  }
})
