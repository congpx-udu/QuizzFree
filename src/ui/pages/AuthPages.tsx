import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../../data/backend'
import { useAuth } from '../../auth/AuthContext'
import { Button, Field } from '../components/ui'

function AuthLayout({ title, children, footer }: { title: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <div className="text-3xl font-extrabold tracking-tight">Quizz<span className="marker">Free</span></div>
        <p className="mt-2 text-ink-soft">Biến file Word, PDF thành bài trắc nghiệm và thẻ ghi nhớ.</p>
      </div>
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-[0_1px_0_0_var(--color-line)]">
        <h1 className="mb-5 text-2xl font-bold">{title}</h1>
        {children}
      </section>
      <p className="mt-6 text-center text-[15px] text-ink-soft">{footer}</p>
    </main>
  )
}

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra, hãy thử lại.')

export function LoginPage() {
  const { login, expired } = useAuth()
  const nav = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const u = await login(username, password)
      nav(u.onboarded ? '/' : '/welcome', { replace: true })
    } catch (err) { setError(msg(err)) } finally { setBusy(false) }
  }
  return (
    <AuthLayout title="Đăng nhập" footer={<>Chưa có tài khoản? <Link className="font-semibold text-brand" to="/register">Tạo tài khoản</Link></>}>
      {expired && <p role="status" className="mb-4 rounded-xl bg-warn-soft p-3 text-[15px] text-warn">Phiên đăng nhập đã hết, hãy đăng nhập lại.</p>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Tên đăng nhập" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        <Field label="Mật khẩu" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</Button>
      </form>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const nav = useNavigate()
  const [f, setF] = useState({ displayName: '', username: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (f.password !== f.confirm) { setError('Mật khẩu nhập lại không khớp.'); return }
    setBusy(true)
    try {
      await register({ username: f.username, displayName: f.displayName, password: f.password })
      nav('/welcome', { replace: true })
    } catch (err) { setError(msg(err)) } finally { setBusy(false) }
  }
  return (
    <AuthLayout title="Tạo tài khoản" footer={<>Đã có tài khoản? <Link className="font-semibold text-brand" to="/login">Đăng nhập</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Tên hiển thị" autoComplete="nickname" value={f.displayName} onChange={on('displayName')} placeholder="Ví dụ: Lan" />
        <Field label="Tên đăng nhập" autoComplete="username" value={f.username} onChange={on('username')} required placeholder="chữ không dấu, số, . _ -" />
        <Field label="Mật khẩu" type="password" autoComplete="new-password" value={f.password} onChange={on('password')} required placeholder="Ít nhất 6 ký tự" />
        <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" value={f.confirm} onChange={on('confirm')} required />
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo tài khoản'}</Button>
        <p className="text-[13px] leading-5 text-ink-soft">
          Tài khoản và dữ liệu được lưu trên máy chủ, đăng nhập ở máy nào cũng thấy.
        </p>
      </form>
    </AuthLayout>
  )
}
