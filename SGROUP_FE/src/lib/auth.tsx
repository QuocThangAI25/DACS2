import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, http, onSessionExpired, tokenStore } from './api'
import { useClasses, useMe } from './queries'
import type { Me } from './types'

type AuthState = {
  user: Me | undefined
  loading: boolean
  /** ADMIN: có toàn quyền quản lý người dùng & lớp */
  isAdmin: boolean
  /** Các lớp mà user là một trong các mentor */
  mentorClassIds: Set<string>
  can: (permission: string) => boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [hasToken, setHasToken] = useState(() => !!tokenStore.get())
  const me = useMe(hasToken)
  const user = hasToken ? me.data : undefined
  const classes = useClasses(!!user && !user.must_change_password)

  const clear = useCallback(() => {
    tokenStore.set(null)
    setHasToken(false)
    qc.clear()
  }, [qc])

  useEffect(() => onSessionExpired(clear), [clear])

  const value = useMemo<AuthState>(() => {
    const permissions = user?.permissions ?? []
    const can = (p: string) => permissions.includes(p) || permissions.includes('*')
    const mentorClassIds = new Set((user && classes.data?.filter((c) => c.mentor_ids.includes(user.id)).map((c) => c.id)) || [])
    return {
      user,
      loading: hasToken && me.isLoading,
      // Backend không trả roles ở /users/me, nhưng chỉ ADMIN có users:write
      isAdmin: user?.role === 'ADMIN' || can('users:write'),
      mentorClassIds,
      can,
      login: async (email, password) => {
        const data = await api<{ accessToken: string }>({ url: '/auth/login', method: 'POST', data: { email, password } })
        tokenStore.set(data.accessToken)
        qc.clear()
        setHasToken(true)
      },
      logout: async () => {
        await http.post('/auth/logout').catch(() => undefined)
        clear()
      },
    }
  }, [user, classes.data, hasToken, me.isLoading, qc, clear])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider')
  return ctx
}
