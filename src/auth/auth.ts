/**
 * Local accounts (stage 1): stored in this browser's localStorage, password hashed with PBKDF2-SHA256.
 * This separates data between people sharing one browser; it is NOT server-grade security and does not sync.
 * Replace with a real backend (Render + DB) later — keep the same function signatures.
 */
export interface User { id: string; username: string; displayName: string; createdAt: number; onboarded: boolean }
interface StoredUser extends User { salt: string; hash: string }

export type AuthErrorCode = 'username-taken' | 'invalid-username' | 'weak-password' | 'wrong-credentials'
export class AuthError extends Error {
  constructor(public code: AuthErrorCode) { super(code); this.name = 'AuthError' }
}

export const AUTH_MESSAGES: Record<AuthErrorCode, string> = {
  'username-taken': 'Tên đăng nhập đã có người dùng.',
  'invalid-username': 'Tên đăng nhập 3–32 ký tự, chỉ gồm chữ không dấu, số và . _ -',
  'weak-password': 'Mật khẩu cần ít nhất 6 ký tự.',
  'wrong-credentials': 'Sai tên đăng nhập hoặc mật khẩu.',
}

const USERS_KEY = 'qf:users'
const SESSION_KEY = 'qf:session'
const ITERATIONS = 100_000

const loadUsers = (): StoredUser[] => {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]') } catch { return [] }
}
const saveUsers = (u: StoredUser[]) => localStorage.setItem(USERS_KEY, JSON.stringify(u))
const publicUser = ({ salt: _s, hash: _h, ...u }: StoredUser): User => u

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer)))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: ITERATIONS }, key, 256)
  return b64(bits)
}

export async function register(input: { username: string; displayName: string; password: string }): Promise<User> {
  const username = input.username.trim().toLowerCase()
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new AuthError('invalid-username')
  if (input.password.length < 6) throw new AuthError('weak-password')
  const users = loadUsers()
  if (users.some((u) => u.username === username)) throw new AuthError('username-taken')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const user: StoredUser = {
    id: crypto.randomUUID(), username, displayName: input.displayName.trim() || username, createdAt: Date.now(),
    onboarded: false, salt: b64(salt), hash: await hashPassword(input.password, salt),
  }
  saveUsers([...users, user])
  localStorage.setItem(SESSION_KEY, user.id)
  return publicUser(user)
}

export async function login(username: string, password: string): Promise<User> {
  const u = loadUsers().find((x) => x.username === username.trim().toLowerCase())
  if (!u || (await hashPassword(password, unb64(u.salt))) !== u.hash) throw new AuthError('wrong-credentials')
  localStorage.setItem(SESSION_KEY, u.id)
  return publicUser(u)
}

export function logout() { localStorage.removeItem(SESSION_KEY) }

export function currentUser(): User | null {
  const id = localStorage.getItem(SESSION_KEY)
  const u = id ? loadUsers().find((x) => x.id === id) : undefined
  return u ? publicUser(u) : null
}

export function markOnboarded(userId: string) {
  saveUsers(loadUsers().map((u) => (u.id === userId ? { ...u, onboarded: true } : u)))
}
