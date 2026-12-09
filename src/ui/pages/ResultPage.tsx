import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import type { QuizItem } from '../../study/quizSession'
import { LETTERS } from '../copy'
import { ActionBar, Button, Page } from '../components/ui'

interface ResultState {
  items: QuizItem[]
  answers: (number | null)[]
  result: { score: number; total: number; wrongQuestionIds: string[] }
  opts: { shuffleQuestions: boolean; shuffleOptions: boolean }
}

export function ResultPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const st = useLocation().state as ResultState | null
  if (!st) return <Navigate to={`/deck/${id}`} replace />
  const { items, answers, result, opts } = st
  const pct = result.total ? Math.round((result.score / result.total) * 100) : 0
  const wrong = items.map((it, i) => ({ it, a: answers[i] })).filter(({ it, a }) => a !== it.correctIndex)
  const R = 52, C = 2 * Math.PI * R
  const base = { shuffleQuestions: opts.shuffleQuestions, shuffleOptions: opts.shuffleOptions }

  return (
    <Page>
      <section className="flex flex-col items-center pt-4 text-center">
        <div className="relative h-36 w-36">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r={R} fill="none" stroke="var(--color-line)" strokeWidth="10" />
            <circle cx="60" cy="60" r={R} fill="none" stroke={pct >= 50 ? 'var(--color-good)' : 'var(--color-bad)'} strokeWidth="10" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-extrabold">{`${result.score}/${result.total}`}</span>
            <span className="text-sm text-ink-soft">{pct}%</span>
          </div>
        </div>
        <h1 className="mt-4 text-2xl font-extrabold">{pct === 100 ? 'Tuyệt đối!' : pct >= 80 ? 'Rất tốt!' : pct >= 50 ? 'Khá ổn, ôn thêm chút nữa' : 'Cùng ôn lại nhé'}</h1>
      </section>

      {wrong.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold">Câu làm sai ({wrong.length})</h2>
          <ul className="mt-3 space-y-3">
            {wrong.map(({ it, a }) => (
              <li key={it.questionId} className="rounded-2xl border border-line bg-surface p-4">
                <p className="font-semibold">{it.text}</p>
                <p className="mt-2 text-[15px] text-bad">Bạn chọn: {a === null ? 'chưa trả lời' : `${LETTERS[a]}. ${it.options[a]}`}</p>
                <p className="mt-1 text-[15px] text-good">Đáp án: <span className="marker font-semibold text-ink">{`${LETTERS[it.correctIndex]}. ${it.options[it.correctIndex]}`}</span></p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ActionBar>
        <Button variant="secondary" className="flex-1" onClick={() => nav(`/deck/${id}/quiz`, { replace: true, state: base })}>Làm lại tất cả</Button>
        {wrong.length > 0 && (
          <Button className="flex-1" onClick={() => nav(`/deck/${id}/quiz`, { replace: true, state: { ...base, onlyIds: result.wrongQuestionIds } })}>Làm lại câu sai</Button>
        )}
      </ActionBar>
      <div className="mt-3 text-center"><Button variant="ghost" onClick={() => nav(`/deck/${id}`)}>Về bộ câu hỏi</Button></div>
    </Page>
  )
}
