import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { User } from '../types'
import { UNAUTHORIZED_EVENT, backend } from '../data/backend'

interface AuthValue {
  user: User | null
  /** True until the first "who am I" answer from the server. */
  loading: boolean
  /** The session ended while the app was open. */
  expired: boolean
  login: (username: string, password: string) => Promise<User>
  register: (input: { username: string; displayName: string; password: string }) => Promise<User>
  logout: () => Promise<void>
  finishOnboarding: () => Promise<void>
}

const Ctx = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [expired, setExpired] = useState(false)

  useEffect(() => {
    let alive = true
    backend().me()
      .then((u) => { if (alive) setUser(u) })
      .catch(() => { if (alive) setUser(null) })
      .finally(() => { if (alive) setLoading(false) })
    const onUnauthorized = () => { setUser((u) => { if (u) setExpired(true); return null }) }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => { alive = false; window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized) }
  }, [])

  const login = useCallback(async (n: string, p: string) => {
    const u = await backend().login(n, p)
    setExpired(false); setUser(u)
    return u
  }, [])
  const register = useCallback(async (i: { username: string; displayName: string; password: string }) => {
    const u = await backend().register(i)
    setExpired(false); setUser(u)
    return u
  }, [])
  const logout = useCallback(async () => {
    // Offline or server down: still sign out on this device.
    try { await backend().logout() } catch { /* ignore */ } finally { setUser(null) }
  }, [])
  const finishOnboarding = useCallback(async () => {
    setUser((u) => (u ? { ...u, onboarded: true } : u))
    setUser(await backend().markOnboarded())
  }, [])

  return <Ctx.Provider value={{ user, loading, expired, login, register, logout, finishOnboarding }}>{children}</Ctx.Provider>
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}
