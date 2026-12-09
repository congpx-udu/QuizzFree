import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { exportBackup, importBackup } from '../../data/backup'
import { Button, Page } from '../components/ui'

export function BackupPage() {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<unknown>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const download = async () => {
    const data = await exportBackup()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `quizzfree-sao-luu-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    setMsg({ ok: true, text: 'Đã tải file sao lưu.' })
  }

  const pick = async (f: File | undefined) => {
    if (!f) return
    try { setPending(JSON.parse(await f.text())); setMsg(null) } catch { setMsg({ ok: false, text: 'File sao lưu không hợp lệ' }) }
    if (input.current) input.current.value = ''
  }

  const restore = async (mode: 'merge' | 'replace') => {
    try {
      const r = await importBackup(pending, mode)
      setMsg({ ok: true, text: `Đã khôi phục ${r.decks} bộ.` })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Không khôi phục được.' })
    }
    setPending(null)
  }

  return (
    <Page>
      <h1 className="text-2xl font-extrabold">Sao lưu / Khôi phục</h1>
      <p className="mt-2 text-ink-soft">Dữ liệu đã lưu trên máy chủ theo tài khoản. Tải file sao lưu nếu muốn giữ thêm một bản riêng hoặc chuyển sang tài khoản khác.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Button onClick={download} className="min-h-14"><Download size={18} /> Tải file sao lưu</Button>
        <Button variant="secondary" className="min-h-14" onClick={() => input.current?.click()}><Upload size={18} /> Chọn file để khôi phục</Button>
        <input ref={input} type="file" accept=".json,application/json" className="sr-only" aria-label="File sao lưu" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {pending !== null && (
        <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
          <p className="font-semibold">Khôi phục theo cách nào?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => restore('merge')}>Gộp thêm vào dữ liệu hiện có</Button>
            <Button variant="danger" onClick={() => restore('replace')}>Thay thế toàn bộ</Button>
            <Button variant="ghost" onClick={() => setPending(null)}>Hủy</Button>
          </div>
          <p className="mt-2 text-sm text-ink-soft">"Thay thế toàn bộ" sẽ xóa các bộ hiện có trên tài khoản này.</p>
        </section>
      )}
      {msg && <p role="status" className={`mt-4 rounded-xl p-3 ${msg.ok ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{msg.text}</p>}
    </Page>
  )
}
