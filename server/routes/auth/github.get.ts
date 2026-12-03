import { sendRedirect, useRuntimeConfig } from 'nuxt/server'
import { isOwnerGithubLogin } from '../../utils/bookmarks-auth'

const POPUP_COMPLETE_HTML = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>登录完成</title></head>
<body>
<script>
try {
  localStorage.setItem('temp-nuxt-auth-utils-popup', String(Date.now()));
} catch {}
if (window.opener && !window.opener.closed) {
  try {
    window.opener.postMessage({ type: 'yixuan:auth-complete' }, window.location.origin);
  } catch {}
  window.close();
} else {
  window.location.replace('/start');
}
</script>
</body>
</html>`

export default defineOAuthGitHubEventHandler({
  async onSuccess(event, { user }) {
    const { bookmarksOwnerGithub } = useRuntimeConfig()
    const isOwner = isOwnerGithubLogin(user.login, bookmarksOwnerGithub)

    await setUserSession(event, {
      user: {
        id: user.id,
        login: user.login,
        name: user.name ?? user.login,
        avatarUrl: user.avatar_url ?? null,
        role: isOwner ? 'owner' : 'visitor'
      },
      loggedInAt: Date.now()
    })

    return new Response(POPUP_COMPLETE_HTML, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    })
  },
  onError(event, error) {
    console.warn('[auth/github] GitHub OAuth 登录失败：', error.message)
    return sendRedirect(event, '/bookmarks?authError=1')
  }
})
