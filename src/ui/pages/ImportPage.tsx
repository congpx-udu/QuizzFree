import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { FileUp, Layers, ListChecks, Loader2 } from 'lucide-react'
import { extractFile, importErrorMessage } from '../../import/extractFile'
import { parseMcq } from '../../import/parseMcq'
import { parseFlashcardsWithMode, parsePastedCards } from '../../import/parseFlashcards'
import type { ParsedCard, ParsedQuestion } from '../../types'
import { Button, Field, Page, TextArea } from '../components/ui'

export interface Draft {
  type: 'mcq' | 'flashcard'
  name: string
  sourceFileName: string | null
  source: 'file' | 'paste'
  questions?: ParsedQuestion[]
  cards?: ParsedCard[]
  /** Shown on the review screen when cards were paired line by line. */
  notice?: string
}

const baseName = (f: string) => f.replace(/\.[^.]+$/, '')

export function ImportPage() {
  const nav = useNavigate()
  const [mode, setMode] = useState<'mcq' | 'flashcard' | null>(null)
  const [tab, setTab] = useState<'file' | 'paste'>('file')
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const goReview = (d: Draft) => nav('/review', { state: { draft: d } })

  const handleFile = async (file: File | undefined) => {
    if (!file || !mode) return
    setError(''); setBusy(true)
    try {
      const lines = await extractFile(file)
      const draft: Draft = { type: mode, name: name.trim() || baseName(file.name), sourceFileName: file.name, source: 'file' }
      if (mode === 'mcq') draft.questions = parseMcq(lines)
      else {
        const { cards, mode } = parseFlashcardsWithMode(lines)
        draft.cards = cards
        if (mode === 'pairs') draft.notice = 'File không có dấu phân cách, thẻ được ghép theo cặp dòng (dòng trên là từ, dòng dưới là nghĩa). Hãy kiểm tra vài thẻ đầu và cuối xem có bị lệch không.'
      }
      if (!(draft.questions ?? draft.cards)!.length) {
        setError(mode === 'mcq'
          ? 'Không tìm thấy câu hỏi nào. Mỗi câu cần bắt đầu bằng "Câu 1:" hoặc "1." và có đáp án "A." "B." …'
          : 'Không tìm thấy thẻ nào trong file.')
        return
      }
      goReview(draft)
    } catch (e) {
      setError(importErrorMessage(e))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const handlePaste = () => {
    const cards = parsePastedCards(text)
    if (!cards.length) { setError('Hãy dán ít nhất một dòng dạng từ : nghĩa.'); return }
    goReview({ type: 'flashcard', name: name.trim() || 'Bộ thẻ mới', sourceFileName: null, source: 'paste', cards })
  }

  const modeBtn = (m: 'mcq' | 'flashcard', icon: React.ReactNode, title: string, desc: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => { setMode(m); setError(''); if (m === 'mcq') setTab('file') }}
      className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors ${mode === m ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:border-brand/50'}`}
    >
      <span className={`mt-0.5 rounded-xl p-2 ${mode === m ? 'bg-brand text-white' : 'bg-brand-soft text-brand'}`}>{icon}</span>
      <span><span className="block font-bold">{title}</span><span className="mt-0.5 block text-[15px] text-ink-soft">{desc}</span></span>
    </button>
  )

  return (
    <Page>
      <h1 className="text-2xl font-extrabold">Tạo bộ ôn tập</h1>
      <p className="mt-1 text-ink-soft">Chọn loại bộ, rồi tải file lên. <Link to="/guide" className="font-semibold text-brand">File cần soạn thế nào?</Link></p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {modeBtn('mcq', <ListChecks size={20} />, 'Trắc nghiệm', 'Câu hỏi với đáp án A, B, C, D')}
        {modeBtn('flashcard', <Layers size={20} />, 'Thẻ ghi nhớ', 'Từ và nghĩa, từ file hoặc dán chữ')}
      </div>

      {mode && (
        <section className="mt-6">
          {mode === 'flashcard' && (
            <div role="tablist" className="mb-4 inline-flex rounded-xl bg-brand-soft p-1">
              {(['file', 'paste'] as const).map((t) => (
                <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => { setTab(t); setError('') }}
                  className={`min-h-10 rounded-lg px-4 text-[15px] font-semibold ${tab === t ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft'}`}>
                  {t === 'file' ? 'Tải file' : 'Dán chữ'}
                </button>
              ))}
            </div>
          )}

          <div className="mb-4"><Field label="Tên bộ" value={name} onChange={(e) => setName(e.target.value)} placeholder="Để trống sẽ lấy theo tên file" /></div>

          {tab === 'file' ? (
            <label
              onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]) }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors ${drag ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:border-brand/60'}`}
            >
              {busy ? <Loader2 className="animate-spin text-brand" size={36} /> : <FileUp className="text-brand" size={36} />}
              <span className="mt-3 text-lg font-bold">{busy ? 'Đang đọc file…' : 'Chọn file'}</span>
              <span className="mt-1 text-[15px] text-ink-soft">hoặc kéo thả file .docx, .pdf vào đây</span>
              <input ref={input} type="file" accept=".docx,.pdf" className="sr-only" aria-label="Chọn file" disabled={busy}
                onChange={(e) => handleFile(e.target.files?.[0])} />
            </label>
          ) : (
            <>
              <TextArea label="Danh sách từ" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={'apple: quả táo\nbook: quyển sách\nratio: tỉ lệ: a chia b'} />
              <p className="mt-2 text-sm text-ink-soft">Mỗi dòng một thẻ. Phần trước dấu <b>:</b> đầu tiên là từ, phần sau là nghĩa.</p>
              <div className="mt-4"><Button onClick={handlePaste} disabled={!text.trim()}>Tách thẻ</Button></div>
            </>
          )}
          {error && <p role="alert" className="mt-4 rounded-xl bg-bad-soft p-3 text-[15px] text-bad">{error}</p>}
        </section>
      )}
    </Page>
  )
}
