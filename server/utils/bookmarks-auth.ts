import type { H3Event } from 'h3'

export function isOwnerGithubLogin(login: string, ownerLogin: string): boolean {
  const normalizedLogin = login.trim().toLowerCase()
  const normalizedOwner = ownerLogin.trim().toLowerCase()
  return Boolean(normalizedLogin && normalizedOwner && normalizedLogin === normalizedOwner)
}

/** 仅允许已通过 GitHub 登录且为站长账号的请求修改云端 D1 书签 */
export async function requireBookmarksOwner(event: H3Event) {
  const config = useRuntimeConfig(event) as {
    appSecret?: string
    session?: { name?: string }
  }
  const cookieName = config.session?.name || USER_SESSION_COOKIE_NAME
  if (!getCookie(event, cookieName) || !config.appSecret) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  const session = await requireUserSession(event)
  if (session.user.role !== 'owner') {
    throw createError({
      statusCode: 403,
      statusMessage: '当前账号无权修改站长云端书签，请使用本地自定义模式'
    })
  }
  return session
}
