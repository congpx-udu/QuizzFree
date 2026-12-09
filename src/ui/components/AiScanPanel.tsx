import { useEffect, useRef, useState } from 'react'
import { FileUp, Loader2, Sparkles } from 'lucide-react'
import { ApiError, backend, type AiQuota, type AiScanResult } from '../../data/backend'
import { ImportError, extractFile, importErrorMessage } from '../../import/extractFile'
import { linesToMarkup } from '../../import/markup'
import type { Deck } from '../../types'
import { Button, TextArea, Toggle } from './ui'

const MAX_UPLOAD = 15 * 1024 * 1024
/** Same caps as the server, checked here so the user gets the message without an upload. */
const MAX_LINES = 4000
const MAX_TEXT_BYTES = 6 * 1024 * 1024
const IMAGE = /\.(png|jpe?g|webp)$/i
const SUGGESTIONS: Record<Deck['type'], string[]> = {
  flashcard: ['Lấy từ và nghĩa tiếng Việt, bỏ ví dụ', 'Mỗi dòng là một từ, nghĩa ở dòng dưới'],
  mcq: ['Đáp án đúng là chữ in đậm hoặc gạch chân', 'Đáp án nằm ở cuối mỗi câu'],
}

/** "Quét bằng AI": pick a file, add an instruction, get items for the review screen. */
export function AiScanPanel({ mode, onResult }: { mode: Deck['type']; onResult: (r: AiScanResult, file: File) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [prompt, setPrompt] = useState('')
  const [asImage, setAsImage] = useState(false)
  const [quota, setQuota] = useState<AiQuota | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    let alive = true
    backend().aiQuota().then((q) => { if (alive) setQuota(q) }).catch(() => {})
    return () => { alive = false; abort.current?.abort() }
  }, [])

  const left = quota ? Math.max(0, quota.limit - quota.used) : null
  const isPdf = !!file && /\.pdf$/i.test(file.name)

  const scan = async () => {
    if (!file) return
    setError('')
    const ac = new AbortController()
    abort.current = ac
    setBusy(true)
    try {
      let text: string | undefined
      let send: File | undefined
      if (IMAGE.test(file.name) || (isPdf && asImage)) send = file
      else {
        try {
          text = linesToMarkup(await extractFile(file))
          if (text.split('\n').length > MAX_LINES) throw new ApiError(400, 'too-long', `File quá dài (tối đa ${MAX_LINES} dòng), hãy tách nhỏ rồi quét.`)
          if (new Blob([text]).size > MAX_TEXT_BYTES) throw new ApiError(413, 'file-too-large', 'Nội dung file quá lớn để quét, hãy tách nhỏ rồi quét.')
        } catch (e) {
          if (isPdf && e instanceof ImportError && e.code === 'no-text') send = file
          else throw e
        }
      }
      if (send && send.size > MAX_UPLOAD) throw new ApiError(413, 'file-too-large', 'File quá lớn (tối đa 15 MB).')
      const r = await backend().aiScan({ mode, prompt: prompt.trim(), text, file: send }, ac.signal)
      setQuota(r.quota)
      onResult(r, file)
    } catch (e) {
      if (ac.signal.aborted) return
      setError(e instanceof ApiError ? e.message : importErrorMessage(e))
      if (e instanceof ApiError && e.status === 429) backend().aiQuota().then(setQuota).catch(() => {})
    } finally {
      if (abort.current === ac) abort.current = null
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer items-center gap-4 rounded-3xl border-2 border-dashed border-line bg-surface p-5 hover:border-brand/60">
        <FileUp className="shrink-0 text-brand" size={30} />
        <span className="min-w-0">
          <span className="block truncate font-bold">{file ? file.name : 'Chọn file'}</span>
          <span className="block text-[15px] text-ink-soft">.docx, .pdf, hoặc ảnh chụp đề (.png, .jpg)</span>
        </span>
        <input type="file" accept=".docx,.pdf,.png,.jpg,.jpeg,.webp" className="sr-only" aria-label="Chọn file" disabled={busy}
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError('') }} />
      </label>

      <div>
        <TextArea label="Yêu cầu cho AI" rows={3} maxLength={500} value={prompt} onChange={(e) => setPrompt(e.target.value)}
          placeholder="Không bắt buộc. Ví dụ: chỉ lấy phần từ vựng, bỏ câu ví dụ" />
        <div className="mt-2 flex flex-wrap gap-2">
          {SUGGESTIONS[mode].map((s) => (
            <button key={s} type="button" onClick={() => setPrompt(s)}
              className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-ink-soft hover:border-brand hover:text-ink">{s}</button>
          ))}
        </div>
      </div>

      {isPdf && (
        <div>
          <Toggle label="Đọc như ảnh" checked={asImage} onChange={setAsImage} />
          <p className="text-sm text-ink-soft">Bật khi file là bản scan, bảng phức tạp, hoặc kết quả đọc chữ chưa đúng.</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {busy ? (
          <>
            <span className="inline-flex items-center gap-2 font-semibold text-brand"><Loader2 className="animate-spin" size={18} aria-hidden /> Đang quét…</span>
            <Button variant="secondary" onClick={() => abort.current?.abort()}>Hủy</Button>
          </>
        ) : (
          <Button onClick={scan} disabled={!file || left === 0}><Sparkles size={18} aria-hidden /> Quét</Button>
        )}
        {left !== null && <span className="text-[15px] text-ink-soft">{`Còn ${left}/${quota!.limit} lượt hôm nay`}</span>}
      </div>
      <p className="text-sm text-ink-soft">Nội dung file sẽ được gửi cho Google Gemini để xử lý.</p>
      {error && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-[15px] text-bad">{error}</p>}
    </div>
  )
}
