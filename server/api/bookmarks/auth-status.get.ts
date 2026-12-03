export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event) as {
    oauth?: { github?: { clientId?: string, clientSecret?: string } }
  }
  const github = config.oauth?.github
  return {
    oauthConfigured: Boolean(github?.clientId && github?.clientSecret)
  }
})
