import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Check, ChevronLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import * as repo from '../../data/repo'
import { buildCardQuiz } from '../../study/cardQuiz'
import { QUIZ_KINDS, type QuizKind } from '../../study/quizSession'
import { KIND_LABEL } from '../copy'
import type { Card, Deck, Question } from '../../types'
import { CardEditor, QuestionEditor } from '../components/Editors'
import { ActionBar, Button, Page, Toggle } from '../components/ui'
import { reportError } from '../components/ErrorBanner'

export function DeckPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [deck, setDeck] = useState<Deck | null | undefined>(undefined)
  const [questions, setQuestions] = useState<Question[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [renaming, setRenaming] = useState(false)
  const [newName, setNewName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [opts, setOpts] = useState({ shuffleQuestions: true, shuffleOptions: true, shuffleCards: true, reverse: false, onlyUnknown: false })
  const [kinds, setKinds] = useState<QuizKind[]>(['choice'])
  const toggleKind = (k: QuizKind) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : QUIZ_KINDS.filter((x) => x === k || ks.includes(x))))

  useEffect(() => {
    (async () => {
      const d = await repo.getDeck(id)
      setDeck(d)
      if (d) { setQuestions(await repo.getQuestions(id)); setCards(await repo.getCards(id)) }
    })()
  }, [id])

  if (deck === undefined) return null
  if (deck === null) return <Page><h1 className="text-2xl font-bold">Không tìm thấy bộ này</h1><Button className="mt-4" onClick={() => nav('/')}>Về trang chủ</Button></Page>

  const isMcq = deck.type === 'mcq'
  const unresolved = questions.filter((q) => q.correctIndex === null).length
  const playable = isMcq ? questions.length - unresolved : cards.length
  const unknown = cards.filter((c) => !c.known).length

  const saveQ = (q: Question) => { setQuestions((qs) => qs.map((x) => (x.id === q.id ? q : x))); repo.upsertQuestion(q).catch(reportError) }
  const saveC = (c: Card) => { setCards((cs) => cs.map((x) => (x.id === c.id ? c : x))); repo.upsertCard(c).catch(reportError) }
  const addItem = async () => {
    if (isMcq) {
      const q: Question = { id: repo.newId(), deckId: id, order: questions.length, text: '', options: ['', '', '', ''], correctIndex: null, warnings: ['no-answer', 'empty-question'] }
      setQuestions([...questions, q]); await repo.upsertQuestion(q)
    } else {
      const c: Card = { id: repo.newId(), deckId: id, order: cards.length, front: '', back: '', known: false, warnings: ['empty-side'] }
      setCards([...cards, c]); await repo.upsertCard(c)
    }
  }
  const start = () => {
    if (isMcq) nav(`/deck/${id}/quiz`, { state: { shuffleQuestions: opts.shuffleQuestions, shuffleOptions: opts.shuffleOptions, kinds } })
    else nav(`/deck/${id}/cards`, { state: { shuffle: opts.shuffleCards, reverse: opts.reverse, onlyUnknown: opts.onlyUnknown } })
  }
  const cardQuizOk = !isMcq && buildCardQuiz(cards, { shuffle: false, reverse: opts.reverse }).length > 0
  const startCardQuiz = () => nav(`/deck/${id}/quiz`, { state: { shuffleQuestions: opts.shuffleCards, reverse: opts.reverse, kinds } })

  return (
    <Page>
      <Link to="/" className="-ml-1 mb-3 inline-flex min-h-10 items-center gap-1 rounded-lg pr-2 text-[15px] font-semibold text-ink-soft hover:text-brand">
        <ChevronLeft size={18} aria-hidden /> Tất cả bộ
      </Link>
      {renaming ? (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await repo.renameDeck(id, newName); setDeck({ ...deck, name: newName.trim() || deck.name }); setRenaming(false) }}>
          <input aria-label="Tên bộ" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} className="min-h-12 flex-1 rounded-xl border border-brand bg-surface px-3 text-xl font-bold outline-none" />
          <Button type="submit" aria-label="Lưu tên"><Check size={18} /></Button>
        </form>
      ) : (
        <div className="flex items-start gap-2">
          <h1 className="flex-1 text-2xl font-extrabold leading-tight sm:text-3xl">{deck.name}</h1>
          <button type="button" aria-label="Đổi tên" onClick={() => { setNewName(deck.name); setRenaming(true) }} className="rounded-lg p-2 text-ink-soft hover:bg-brand-soft"><Pencil size={18} /></button>
          <button type="button" aria-label="Xóa bộ" onClick={() => setConfirmDelete(true)} className="rounded-lg p-2 text-ink-soft hover:bg-bad-soft hover:text-bad"><Trash2 size={18} /></button>
        </div>
      )}
      <p className="mt-1 text-ink-soft">
        <span>{isMcq ? `${questions.length} câu` : `${cards.length} thẻ`}</span>
        {!isMcq && cards.length > 0 && <span>, đã thuộc {cards.length - unknown}</span>}
      </p>

      {confirmDelete && (
        <div role="alertdialog" aria-label="Xác nhận xóa" className="mt-4 rounded-2xl border border-bad/40 bg-bad-soft p-4">
          <p className="font-semibold">Xóa bộ "{deck.name}"? Không thể hoàn tác.</p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" onClick={async () => { await repo.deleteDeck(id); nav('/', { replace: true }) }}>Xóa bộ</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Giữ lại</Button>
          </div>
        </div>
      )}

      {unresolved > 0 && (
        <p className="mt-4 rounded-xl bg-warn-soft p-3 text-[15px] text-warn">{unresolved} câu chưa có đáp án, sẽ bị bỏ qua khi làm bài. Chọn đáp án đúng ở danh sách bên dưới.</p>
      )}

      <section className="mt-5 rounded-2xl border border-line bg-surface px-4 py-2">
        {isMcq ? (
          <>
            <Toggle label="Xáo câu hỏi" checked={opts.shuffleQuestions} onChange={(v) => setOpts({ ...opts, shuffleQuestions: v })} />
            <Toggle label="Xáo đáp án" checked={opts.shuffleOptions} onChange={(v) => setOpts({ ...opts, shuffleOptions: v })} />
          </>
        ) : (
          <>
            <Toggle label="Xáo thẻ" checked={opts.shuffleCards} onChange={(v) => setOpts({ ...opts, shuffleCards: v })} />
            <Toggle label="Hiện nghĩa trước" checked={opts.reverse} onChange={(v) => setOpts({ ...opts, reverse: v })} />
            {unknown < cards.length && unknown > 0 && <Toggle label={`Chỉ ôn thẻ chưa thuộc (${unknown})`} checked={opts.onlyUnknown} onChange={(v) => setOpts({ ...opts, onlyUnknown: v })} />}
          </>
        )}
      </section>

      <section className="mt-5" aria-labelledby="kinds-title">
        <h2 id="kinds-title" className="text-[15px] font-semibold">Dạng câu hỏi khi làm bài</h2>
        <p className="text-sm text-ink-soft">Chọn một hoặc nhiều dạng, các câu sẽ được trộn xen kẽ.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUIZ_KINDS.map((k) => {
            const on = kinds.includes(k)
            return (
              <button key={k} type="button" aria-pressed={on} onClick={() => toggleKind(k)}
                className={`min-h-11 rounded-xl border-2 px-3.5 text-[15px] font-semibold transition-colors ${on ? 'border-brand bg-brand text-white' : 'border-line bg-surface text-ink-soft hover:border-brand/50'}`}>
                {KIND_LABEL[k]}
              </button>
            )
          })}
        </div>
        {kinds.length === 0 && <p className="mt-2 text-sm text-bad">Chọn ít nhất một dạng câu hỏi.</p>}
      </section>

      <h2 className="mt-8 text-lg font-bold">{isMcq ? 'Danh sách câu hỏi' : 'Danh sách thẻ'}</h2>
      <div className="mt-3 space-y-3">
        {isMcq
          ? questions.map((q, i) => <QuestionEditor key={q.id} index={i} q={q} onChange={(nq) => saveQ({ ...q, ...nq })} onDelete={() => { setQuestions(questions.filter((x) => x.id !== q.id)); repo.deleteItem('question', q.id).catch(reportError) }} />)
          : cards.map((c, i) => <CardEditor key={c.id} index={i} c={c} source="file" onChange={(nc) => saveC({ ...c, ...nc })} onDelete={() => { setCards(cards.filter((x) => x.id !== c.id)); repo.deleteItem('card', c.id).catch(reportError) }} />)}
      </div>
      <Button variant="secondary" className="mt-3 w-full" onClick={addItem}><Plus size={18} /> {isMcq ? 'Thêm câu' : 'Thêm thẻ'}</Button>

      <ActionBar>
        {isMcq ? (
          <Button className="flex-1" onClick={start} disabled={playable === 0 || kinds.length === 0}>Bắt đầu</Button>
        ) : (
          <>
            <Button variant="secondary" className="flex-1" onClick={start} disabled={playable === 0}>Lật thẻ</Button>
            <Button className="flex-1" onClick={startCardQuiz} disabled={!cardQuizOk || kinds.length === 0} title={cardQuizOk ? undefined : 'Cần ít nhất 2 thẻ có nghĩa khác nhau'}>Làm bài</Button>
          </>
        )}
      </ActionBar>
    </Page>
  )
}
