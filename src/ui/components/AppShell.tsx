import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { BookOpen, DatabaseBackup, FileQuestion, Home, LogOut, Upload } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'

export function Logo() {
  return (
    <Link to="/" className="text-xl font-extrabold tracking-tight text-ink">
      Quizz<span className="marker">Free</span>
    </Link>
  )
}

function UserMenu() {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  if (!user) return null
  const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[15px] hover:bg-brand-soft'
  const go = (to: string) => { setOpen(false); nav(to) }
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label="Tài khoản"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-base font-bold text-white"
      >
        {user.displayName.charAt(0).toUpperCase()}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-30 w-64 rounded-2xl border border-line bg-surface p-2 shadow-xl">
          <div className="px-3 pb-2 pt-1">
            <div className="font-semibold">{user.displayName}</div>
            <div className="text-sm text-ink-soft">@{user.username}</div>
          </div>
          <button role="menuitem" className={item} onClick={() => go('/welcome')}><BookOpen size={18} /> Hướng dẫn nhanh</button>
          <button role="menuitem" className={item} onClick={() => go('/guide')}><FileQuestion size={18} /> Định dạng file</button>
          <button role="menuitem" className={item} onClick={() => go('/backup')}><DatabaseBackup size={18} /> Sao lưu / Khôi phục</button>
          <button role="menuitem" className={`${item} text-bad`} onClick={() => { void logout().finally(() => nav('/login')) }}><LogOut size={18} /> Đăng xuất</button>
        </div>
      )}
    </div>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Logo />
          <div className="flex items-center gap-1 sm:gap-2">
            <Link to="/" aria-label="Trang chủ" className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-ink-soft hover:bg-brand-soft hover:text-ink">
              <Home size={18} aria-hidden /> <span className="hidden sm:inline">Trang chủ</span>
            </Link>
            <Link to="/import" className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-brand hover:bg-brand-soft">
              <Upload size={18} aria-hidden /> <span className="hidden sm:inline">Import</span>
            </Link>
            <UserMenu />
          </div>
        </div>
      </header>
      {children}
    </div>
  )
}
