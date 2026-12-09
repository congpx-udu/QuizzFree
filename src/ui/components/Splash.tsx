import { useEffect, useState } from 'react'
import { SLOW_EVENT } from '../../data/backend'

/** Shown while the first server answer is pending; the free Render server may need to wake up. */
export function Splash() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const onSlow = (e: Event) => setSlow(!!(e as CustomEvent<boolean>).detail)
    window.addEventListener(SLOW_EVENT, onSlow)
    return () => window.removeEventListener(SLOW_EVENT, onSlow)
  }, [])
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center" aria-busy="true">
      <div className="text-3xl font-extrabold tracking-tight">Quizz<span className="marker">Free</span></div>
      <p role="status" className="text-ink-soft">
        {slow ? 'Đang khởi động máy chủ… lần đầu có thể mất khoảng nửa phút.' : 'Đang tải…'}
      </p>
    </main>
  )
}
