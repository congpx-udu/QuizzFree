import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { createDeck } from '../../data/repo'
import type { ParsedCard, ParsedQuestion } from '../../types'
import { CardEditor, QuestionEditor } from '../components/Editors'
import { ActionBar, Button, Field, Page, Toggle } from '../components/ui'
import type { Draft } from './ImportPage'
import { useAuth } from '../../auth/AuthContext'
import { clearReviewDraft, loadReviewDraft, saveReviewDraft } from '../reviewDraft'

export function ReviewPage() {
  const loc = useLocation()
  const nav = useNavigate()
  const { user } = useAuth()
  const [initial] = useState(() => (loc.state as { draft?: Draft } | null)?.draft ?? (user ? loadReviewDraft(user.id) : null))
  const [name, setName] = useState(initial?.name ?? '')
  const [questions, setQuestions] = useState<ParsedQuestion[]>(initial?.questions ?? [])
  const [cards, setCards] = useState<ParsedCard[]>(initial?.cards ?? [])
  const [onlyWarn, setOnlyWarn] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (initial && user) saveReviewDraft(user.id, { ...initial, name, questions, cards })
  }, [initial, user, name, questions, cards])
  if (!initial) return <Navigate to="/import" replace />

  const isMcq = initial.type === 'mcq'
  const items: { warnings: string[] }[] = isMcq ? questions : cards
  const warnCount = items.filter((i) => i.warnings.length).length

  const save = async () => {
    try {
      const d = await createDeck({ name, type: initial.type, sourceFileName: initial.sourceFileName, questions: isMcq ? questions : undefined, cards: isMcq ? undefined : cards })
      clearReviewDraft()
      nav(`/deck/${d.id}`, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được.')
    }
  }

  return (
    <Page>
      <h1 className="text-2xl font-extrabold">Xem lại</h1>
      <p className="mt-1 text-ink-soft">
        <span className="font-semibold text-ink">{`${items.length} ${isMcq ? 'câu' : 'thẻ'} · ${warnCount} cảnh báo`}</span>
        {warnCount > 0 && <span>. Mục tô vàng cần bạn kiểm tra.</span>}
      </p>
      {initial.notices?.map((n) => <p key={n} role="note" className="mt-3 rounded-xl bg-warn-soft p-3 text-[15px] text-warn">{n}</p>)}
      <div className="mt-4"><Field label="Tên bộ" value={name} onChange={(e) => setName(e.target.value)} /></div>
      {warnCount > 0 && <div className="mt-2"><Toggle label="Chỉ xem mục có cảnh báo" checked={onlyWarn} onChange={setOnlyWarn} /></div>}
      {isMcq && <p className="mt-2 text-sm text-ink-soft">Chạm vào chữ cái để chọn đáp án đúng. Câu chưa có đáp án vẫn lưu được nhưng sẽ bị bỏ qua khi làm bài.</p>}

      <div className="mt-4 space-y-3">
        {isMcq
          ? questions.map((q, i) => (onlyWarn && !q.warnings.length ? null : (
            <QuestionEditor key={i} index={i} q={q}
              onChange={(nq) => setQuestions(questions.map((x, j) => (j === i ? nq : x)))}
              onDelete={() => setQuestions(questions.filter((_, j) => j !== i))} />
          )))
          : cards.map((c, i) => (onlyWarn && !c.warnings.length ? null : (
            <CardEditor key={i} index={i} c={c} source={initial.source === 'paste' ? 'paste' : 'file'}
              onChange={(nc) => setCards(cards.map((x, j) => (j === i ? nc : x)))}
              onDelete={() => setCards(cards.filter((_, j) => j !== i))} />
          )))}
      </div>
      {error && <p role="alert" className="mt-4 text-bad">{error}</p>}
      <ActionBar>
        <Button variant="secondary" onClick={() => { clearReviewDraft(); nav('/import') }}>Hủy</Button>
        <Button className="flex-1" onClick={save} disabled={!items.length}>Lưu bộ</Button>
      </ActionBar>
    </Page>
  )
}
