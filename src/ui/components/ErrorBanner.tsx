import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { ApiError } from '../../data/backend'

const EVENT = 'qf:error'

/** Report a failed action so the user sees it (e.g. server unreachable). */
export function reportError(e: unknown) {
  // An ended session already sends the user to the login page with its own message.
  if (e instanceof ApiError && e.status === 401) return
  const message = e instanceof Error ? e.message : 'Có lỗi xảy ra, thao tác chưa được lưu.'
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }))
}

/** Shows reported errors, and any unhandled promise rejection, as a dismissible banner. */
export function ErrorBanner() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    const onError = (e: Event) => setMsg((e as CustomEvent<string>).detail)
    const onRejection = (e: PromiseRejectionEvent) => {
      setMsg(e.reason instanceof Error ? e.reason.message : 'Có lỗi xảy ra, thao tác chưa được lưu.')
    }
    window.addEventListener(EVENT, onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener(EVENT, onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])
  if (!msg) return null
  return (
    <div role="alert" className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-xl items-start gap-3 rounded-2xl border border-bad/40 bg-bad-soft p-3 text-[15px] text-bad shadow-lg">
      <p className="flex-1">{msg}</p>
      <button type="button" aria-label="Đóng thông báo" onClick={() => setMsg(null)} className="rounded-lg p-1 hover:bg-bad/10"><X size={18} /></button>
    </div>
  )
}
