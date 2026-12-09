import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Layers, ListChecks, Plus, Upload } from 'lucide-react'
import { createDeck, listDecks, type DeckSummary } from '../../data/repo'
import { useAuth } from '../../auth/AuthContext'
import { reportError } from '../components/ErrorBanner'
import { Button, Field, Page } from '../components/ui'

function progressText(d: DeckSummary) {
  if (d.type === 'flashcard') return d.itemCount ? `Đã thuộc ${d.knownCount}/${d.itemCount}` : 'Chưa có thẻ'
  return d.lastScore ? `Lần gần nhất ${d.lastScore.score}/${d.lastScore.total}` : 'Chưa làm lần nào'
}

function DeckTile({ d }: { d: DeckSummary }) {
  const pct = d.type === 'flashcard'
    ? (d.itemCount ? d.knownCount / d.itemCount : 0)
    : (d.lastScore && d.lastScore.total ? d.lastScore.score / d.lastScore.total : 0)
  return (
    <Link to={`/deck/${d.id}`} className="group flex flex-col rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-brand/60">
      <div className="flex items-center gap-2 text-sm text-ink-soft">
        {d.type === 'mcq' ? <ListChecks size={16} /> : <Layers size={16} />}
        <span>{d.type === 'mcq' ? `${d.itemCount} câu` : `${d.itemCount} thẻ`}</span>
        {d.unresolvedCount > 0 && <span className="ml-auto rounded-md bg-warn-soft px-1.5 py-0.5 text-xs font-semibold text-warn">{d.unresolvedCount} cần sửa</span>}
      </div>
      <h2 className="mt-2 line-clamp-2 text-lg font-bold leading-snug group-hover:text-brand">{d.name}</h2>
      <div className="mt-auto pt-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-good" style={{ width: `${Math.round(pct * 100)}%` }} />
        </div>
        <div className="mt-1.5 text-[13px] text-ink-soft">{progressText(d)}</div>
      </div>
    </Link>
  )
}

function NewEmptyDeck({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const [type, setType] = useState<'mcq' | 'flashcard'>('flashcard')
  const [name, setName] = useState('')
  const create = async () => {
    const d = await createDeck({ name: name || (type === 'mcq' ? 'Bộ trắc nghiệm mới' : 'Bộ thẻ mới'), type, sourceFileName: null })
    nav(`/deck/${d.id}`)
  }
  return (
    <div className="rounded-2xl border border-brand/40 bg-surface p-4">
      <div className="mb-3 flex gap-2" role="radiogroup" aria-label="Loại bộ">
        {(['flashcard', 'mcq'] as const).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
            className={`min-h-10 rounded-xl px-3 text-[15px] font-semibold ${type === t ? 'bg-brand text-white' : 'bg-brand-soft text-brand'}`}>
            {t === 'mcq' ? 'Trắc nghiệm' : 'Thẻ ghi nhớ'}
          </button>
        ))}
      </div>
      <Field label="Tên bộ" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="mt-3 flex gap-2">
        <Button onClick={create}>Tạo bộ</Button>
        <Button variant="ghost" onClick={onClose}>Hủy</Button>
      </div>
    </div>
  )
}

export function HomePage() {
  const { user } = useAuth()
  const [decks, setDecks] = useState<DeckSummary[] | null>(null)
  const [creating, setCreating] = useState(false)
  useEffect(() => { listDecks().then(setDecks).catch(reportError) }, [])
  if (!decks) return null
  return (
    <Page wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-ink-soft">Chào {user?.displayName},</p>
          <h1 className="text-2xl font-extrabold sm:text-3xl">Hôm nay ôn gì?</h1>
        </div>
        {decks.length > 0 && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setCreating(true)}><Plus size={18} /> Tạo bộ trống</Button>
            <Link to="/import" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 font-semibold text-white hover:bg-brand-dark"><Upload size={18} /> Import file</Link>
          </div>
        )}
      </div>
      {creating && <div className="mt-5"><NewEmptyDeck onClose={() => setCreating(false)} /></div>}
      {decks.length === 0 ? (
        <section className="mt-10 rounded-3xl border-2 border-dashed border-line px-6 py-12 text-center">
          <h2 className="text-xl font-bold">Chưa có bộ nào</h2>
          <p className="mx-auto mt-2 max-w-md text-ink-soft">Tải lên một file đề trắc nghiệm hoặc danh sách từ vựng để tạo bộ đầu tiên.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/import" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-dark"><Upload size={18} /> Import file</Link>
            <Button variant="secondary" onClick={() => setCreating(true)}><Plus size={18} /> Tạo bộ trống</Button>
          </div>
        </section>
      ) : (
        <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((d) => <DeckTile key={d.id} d={d} />)}
        </section>
      )}
    </Page>
  )
}
