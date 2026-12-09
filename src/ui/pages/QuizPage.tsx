import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Check, X } from 'lucide-react'
import * as repo from '../../data/repo'
import { assignKinds, buildQuiz, respond, scoreQuiz, type QuizItem, type QuizKind, type QuizResponse } from '../../study/quizSession'
import { buildCardQuiz } from '../../study/cardQuiz'
import { LETTERS } from '../copy'
import { Button, Page } from '../components/ui'
import { reportError } from '../components/ErrorBanner'

/** For flashcard decks: shuffleQuestions = shuffle cards, reverse = show meaning and ask for the word. */
export interface QuizOpts { shuffleQuestions: boolean; shuffleOptions?: boolean; reverse?: boolean; onlyIds?: string[]; kinds?: QuizKind[] }

function ChoiceList({ item, response, onPick }: { item: QuizItem; response: QuizResponse | null; onPick: (k: number) => void }) {
  const answered = response !== null
  return (
    <div className="mt-6 grid gap-3">
      {item.options.map((o, k) => {
        const isRight = answered && k === item.correctIndex
        const isWrongPick = answered && !response.correct && response.given === o
        return (
          <button key={k} type="button" disabled={answered} onClick={() => onPick(k)}
            className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left text-[17px] transition-colors
              ${isRight ? 'border-good bg-good-soft' : isWrongPick ? 'border-bad bg-bad-soft' : answered ? 'border-line bg-surface opacity-60' : 'border-line bg-surface hover:border-brand'}`}>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold
              ${isRight ? 'bg-good text-white' : isWrongPick ? 'bg-bad text-white' : 'bg-brand-soft text-brand'}`}>
              {isRight ? <Check size={18} aria-hidden /> : isWrongPick ? <X size={18} aria-hidden /> : null}
              <span className={isRight || isWrongPick ? 'sr-only' : ''}>{LETTERS[k]}</span>
            </span>
            <span className={isRight ? 'marker font-semibold' : ''}>{o}</span>
          </button>
        )
      })}
    </div>
  )
}

function TrueFalse({ item, response, onPick }: { item: QuizItem; response: QuizResponse | null; onPick: (k: number) => void }) {
  const answered = response !== null
  return (
    <div className="mt-6">
      <div className="rounded-2xl border-2 border-dashed border-brand/40 bg-surface p-4">
        <div className="text-sm text-ink-soft">Đáp án này đúng hay sai?</div>
        <div data-testid="candidate" className="mt-1 text-xl font-bold">{item.candidate}</div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {item.options.map((o, k) => {
          const isRight = answered && k === item.correctIndex
          const isWrongPick = answered && !response.correct && response.given === o
          return (
            <button key={o} type="button" disabled={answered} onClick={() => onPick(k)}
              className={`min-h-16 rounded-2xl border-2 text-lg font-bold transition-colors
                ${isRight ? 'border-good bg-good-soft text-good' : isWrongPick ? 'border-bad bg-bad-soft text-bad' : answered ? 'border-line bg-surface opacity-60' : k === 0 ? 'border-line bg-surface hover:border-good' : 'border-line bg-surface hover:border-bad'}`}>
              {o}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SelectAnswer({ item, response, onSubmit }: { item: QuizItem; response: QuizResponse | null; onSubmit: (k: number) => void }) {
  const [v, setV] = useState('')
  if (response) {
    return <p className={`mt-6 rounded-2xl border-2 p-4 text-lg ${response.correct ? 'border-good bg-good-soft' : 'border-bad bg-bad-soft'}`}>Bạn chọn: <b>{response.given}</b></p>
  }
  return (
    <form className="mt-6 flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (v !== '') onSubmit(Number(v)) }}>
      <select aria-label="Chọn đáp án" value={v} onChange={(e) => setV(e.target.value)}
        className="min-h-14 flex-1 rounded-2xl border-2 border-line bg-surface px-3 text-[17px] text-ink outline-none focus:border-brand">
        <option value="" disabled>Chọn đáp án…</option>
        {item.options.map((o, k) => <option key={k} value={k}>{o}</option>)}
      </select>
      <Button type="submit" disabled={v === ''} className="min-h-14">Kiểm tra</Button>
    </form>
  )
}

function TypeAnswer({ response, onSubmit }: { response: QuizResponse | null; onSubmit: (s: string) => void }) {
  const [v, setV] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!response) ref.current?.focus() }, [response])
  const submit = (e: FormEvent) => { e.preventDefault(); if (v.trim()) onSubmit(v) }
  return (
    <form className="mt-6 flex flex-col gap-3 sm:flex-row" onSubmit={submit}>
      <input ref={ref} aria-label="Nhập đáp án" value={v} onChange={(e) => setV(e.target.value)} disabled={!!response}
        autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Gõ câu trả lời…"
        className={`min-h-14 flex-1 rounded-2xl border-2 bg-surface px-4 text-[17px] text-ink outline-none focus:border-brand
          ${response ? (response.correct ? 'border-good' : 'border-bad') : 'border-line'}`} />
      {!response && <Button type="submit" disabled={!v.trim()} className="min-h-14">Kiểm tra</Button>}
    </form>
  )
}

export function QuizPage() {
  const { id = '' } = useParams()
  const loc = useLocation()
  const nav = useNavigate()
  const opts = useMemo<QuizOpts>(() => (loc.state as QuizOpts) ?? { shuffleQuestions: true, shuffleOptions: true }, [loc.state])
  const [items, setItems] = useState<QuizItem[] | null>(null)
  const [i, setI] = useState(0)
  const [responses, setResponses] = useState<(QuizResponse | null)[]>([])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const deck = await repo.getDeck(id)
      const base = deck?.type === 'flashcard'
        ? buildCardQuiz(await repo.getCards(id), { shuffle: opts.shuffleQuestions, reverse: !!opts.reverse, onlyIds: opts.onlyIds })
        : buildQuiz(await repo.getQuestions(id), { shuffleQuestions: opts.shuffleQuestions, shuffleOptions: opts.shuffleOptions ?? true, onlyIds: opts.onlyIds })
      const built = assignKinds(base, opts.kinds ?? ['choice'])
      if (!alive) return
      setItems(built); setResponses(built.map(() => null)); setI(0)
    })()
    return () => { alive = false }
  }, [id, opts])

  const item = items?.[i]
  const response = responses[i] ?? null
  const answered = response !== null
  const last = items ? i === items.length - 1 : false

  const answer = useCallback((value: number | string) => {
    if (!item || answered) return
    if (typeof value === 'number' && value >= item.options.length) return
    const r = respond(item, value)
    setResponses((rs) => rs.map((x, j) => (j === i ? r : x)))
  }, [item, answered, i])

  const finish = useCallback(async () => {
    if (!items) return
    const r = scoreQuiz(items, responses)
    try { await repo.saveAttempt({ deckId: id, date: Date.now(), ...r }) } catch (e) { reportError(e) }
    nav(`/deck/${id}/result`, { replace: true, state: { items, responses, result: r, opts } })
  }, [items, responses, id, nav, opts])

  const next = useCallback(() => { if (last) finish(); else setI((x) => x + 1) }, [last, finish])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        if (e.key === 'Enter' && answered) { e.preventDefault(); next() }
        return
      }
      const n = Number(e.key)
      if (item && (item.kind === 'choice' || item.kind === 'truefalse') && n >= 1 && n <= 6) answer(n - 1)
      else if (e.key === 'Enter' && answered) next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answer, next, answered, item])

  if (!items) return null
  if (!item) return <Page><p>Bộ này chưa có câu nào làm được.</p><Button className="mt-4" onClick={() => nav(`/deck/${id}`)}>Quay lại</Button></Page>

  return (
    <Page>
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold text-ink-soft">{`Câu ${i + 1}/${items.length}`}</span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((i + (answered ? 1 : 0)) / items.length) * 100}%` }} />
        </div>
        <button type="button" onClick={() => nav(`/deck/${id}`)} className="text-sm font-semibold text-ink-soft hover:text-ink">Thoát</button>
      </div>

      <h1 className="mt-8 text-xl font-bold leading-relaxed sm:text-2xl">{item.text}</h1>

      <div key={i}>
        {item.kind === 'choice' && <ChoiceList item={item} response={response} onPick={answer} />}
        {item.kind === 'truefalse' && <TrueFalse item={item} response={response} onPick={answer} />}
        {item.kind === 'select' && <SelectAnswer item={item} response={response} onSubmit={answer} />}
        {item.kind === 'type' && <TypeAnswer response={response} onSubmit={answer} />}
      </div>

      {answered && (
        <div className="pb-safe sticky bottom-0 -mx-4 mt-6 border-t border-line bg-paper/95 px-4 pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
          <div className="flex items-center gap-3">
            <div aria-live="polite" className="flex-1">
              <p className={`text-lg font-bold ${response.correct ? 'text-good' : 'text-bad'}`}>{response.correct ? 'Đúng rồi!' : 'Sai rồi'}</p>
              {response.nearMiss && <p className="text-[15px] text-warn">Chú ý dấu: <b>{item.answer}</b></p>}
              {!response.correct && item.kind !== 'choice' && (
                <p className="text-[15px]">Đáp án: <span className="marker font-semibold">{item.answer}</span></p>
              )}
            </div>
            <Button onClick={next} className="min-w-36">{last ? 'Xem kết quả' : 'Tiếp'}</Button>
          </div>
        </div>
      )}
    </Page>
  )
}
