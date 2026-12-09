import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import * as auth from './auth'
import { setActiveUser } from '../data/repo'

interface AuthValue {
  user: auth.User | null
  login: (username: string, password: string) => Promise<auth.User>
  register: (input: { username: string; displayName: string; password: string }) => Promise<auth.User>
  logout: () => void
  finishOnboarding: () => void
}

const Ctx = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<auth.User | null>(() => {
    const u = auth.currentUser()
    setActiveUser(u?.id ?? null)
    return u
  })
  const apply = (u: auth.User | null) => { setActiveUser(u?.id ?? null); setUser(u) }

  const login = useCallback(async (n: string, p: string) => { const u = await auth.login(n, p); apply(u); return u }, [])
  const register = useCallback(async (i: Parameters<typeof auth.register>[0]) => { const u = await auth.register(i); apply(u); return u }, [])
  const logout = useCallback(() => { auth.logout(); apply(null) }, [])
  const finishOnboarding = useCallback(() => {
    const u = auth.currentUser()
    if (u) { auth.markOnboarded(u.id); apply({ ...u, onboarded: true }) }
  }, [])

  return <Ctx.Provider value={{ user, login, register, logout, finishOnboarding }}>{children}</Ctx.Provider>
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}
