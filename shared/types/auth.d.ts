declare module '#auth-utils' {
  interface User {
    id: number
    login: string
    name: string | null
    avatarUrl: string | null
    role: 'owner' | 'visitor'
  }

  interface UserSession {
    loggedInAt?: number
  }
}

export {}
