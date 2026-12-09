import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Check, X } from 'lucide-react'
import * as repo from '../../data/repo'
import { buildQuiz, scoreQuiz, type QuizItem } from '../../study/quizSession'
import { buildCardQuiz } from '../../study/cardQuiz'
import { LETTERS } from '../copy'
import { Button, Page } from '../components/ui'

/** For flashcard decks: shuffleQuestions = shuffle cards, reverse = show meaning and pick the word. */
export interface QuizOpts { shuffleQuestions: boolean; shuffleOptions?: boolean; reverse?: boolean; onlyIds?: string[] }

export function QuizPage() {
  const { id = '' } = useParams()
  const loc = useLocation()
  const nav = useNavigate()
  const opts = useMemo<QuizOpts>(() => (loc.state as QuizOpts) ?? { shuffleQuestions: true, shuffleOptions: true }, [loc.state])
  const [items, setItems] = useState<QuizItem[] | null>(null)
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<(number | null)[]>([])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const deck = await repo.getDeck(id)
      const built = deck?.type === 'flashcard'
        ? buildCardQuiz(await repo.getCards(id), { shuffle: opts.shuffleQuestions, reverse: !!opts.reverse, onlyIds: opts.onlyIds })
        : buildQuiz(await repo.getQuestions(id), { shuffleQuestions: opts.shuffleQuestions, shuffleOptions: opts.shuffleOptions ?? true, onlyIds: opts.onlyIds })
      if (!alive) return
      setItems(built); setAnswers(built.map(() => null)); setI(0)
    })()
    return () => { alive = false }
  }, [id, opts])

  const item = items?.[i]
  const chosen = answers[i] ?? null
  const answered = chosen !== null
  const last = items ? i === items.length - 1 : false

  const choose = useCallback((k: number) => {
    if (!item || answered || k >= item.options.length) return
    setAnswers((a) => a.map((x, j) => (j === i ? k : x)))
  }, [item, answered, i])

  const finish = useCallback(async () => {
    if (!items) return
    const r = scoreQuiz(items, answers)
    await repo.saveAttempt({ deckId: id, date: Date.now(), ...r })
    nav(`/deck/${id}/result`, { replace: true, state: { items, answers, result: r, opts } })
  }, [items, answers, id, nav, opts])

  const next = useCallback(() => { if (last) finish(); else setI((x) => x + 1) }, [last, finish])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const n = Number(e.key)
      if (n >= 1 && n <= 6) choose(n - 1)
      else if (e.key === 'Enter' && answered) next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [choose, next, answered])

  if (!items) return null
  if (!item) return <Page><p>Bộ này chưa có câu nào làm được.</p><Button className="mt-4" onClick={() => nav(`/deck/${id}`)}>Quay lại</Button></Page>

  const correct = chosen === item.correctIndex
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

      <div className="mt-6 grid gap-3">
        {item.options.map((o, k) => {
          const isRight = answered && k === item.correctIndex
          const isWrongPick = answered && k === chosen && !correct
          return (
            <button
              key={k}
              type="button"
              disabled={answered}
              onClick={() => choose(k)}
              className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left text-[17px] transition-colors
                ${isRight ? 'border-good bg-good-soft' : isWrongPick ? 'border-bad bg-bad-soft' : answered ? 'border-line bg-surface opacity-60' : 'border-line bg-surface hover:border-brand'}`}
            >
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

      {answered && (
        <div className="pb-safe sticky bottom-0 -mx-4 mt-6 border-t border-line bg-paper/95 px-4 pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
          <div className="flex items-center gap-3">
            <p aria-live="polite" className={`flex-1 text-lg font-bold ${correct ? 'text-good' : 'text-bad'}`}>{correct ? 'Đúng rồi!' : 'Sai rồi'}</p>
            <Button onClick={next} className="min-w-36">{last ? 'Xem kết quả' : 'Tiếp'}</Button>
          </div>
        </div>
      )}
    </Page>
  )
}
