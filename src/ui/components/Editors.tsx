import { Check, Plus, Trash2, X } from 'lucide-react'
import type { CardWarning, ParsedCard, ParsedQuestion } from '../../types'
import { cardWarnings, questionWarnings } from '../../import/validate'
import { LETTERS, MCQ_WARNING_TEXT, cardWarningText } from '../copy'
import { WarningTag } from './ui'

const inputCls = '[field-sizing:content] w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-ink outline-none hover:border-line focus:border-brand focus:bg-surface'

export function QuestionEditor({ index, q, onChange, onDelete }: {
  index: number; q: ParsedQuestion; onChange: (q: ParsedQuestion) => void; onDelete: () => void
}) {
  const set = (patch: Partial<ParsedQuestion>, picked = false) => {
    const next = { ...q, ...patch }
    onChange({ ...next, warnings: questionWarnings(next, picked) })
  }
  const warn = q.warnings.length > 0
  return (
    <article className={`rounded-2xl border bg-surface p-3 sm:p-4 ${warn ? 'border-warn/60 bg-warn-soft/40' : 'border-line'}`}>
      <div className="flex items-start gap-2">
        <span className="mt-2 shrink-0 text-sm font-bold text-ink-soft">Câu {index + 1}</span>
        <textarea
          aria-label={`Nội dung câu ${index + 1}`}
          rows={Math.min(6, Math.ceil(q.text.length / 28) || 1)}
          className={`${inputCls} resize-none font-semibold`}
          value={q.text}
          onChange={(e) => set({ text: e.target.value })}
        />
        <button type="button" aria-label={`Xóa câu ${index + 1}`} onClick={onDelete} className="rounded-lg p-2 text-ink-soft hover:bg-bad-soft hover:text-bad">
          <Trash2 size={18} />
        </button>
      </div>
      {warn && (
        <div className="mt-2 flex flex-wrap gap-2 pl-14">
          {q.warnings.map((w) => <WarningTag key={w}>{MCQ_WARNING_TEXT[w]}</WarningTag>)}
        </div>
      )}
      <ul className="mt-2 space-y-1.5">
        {q.options.map((o, i) => {
          const correct = q.correctIndex === i
          return (
            <li key={i} className="flex items-center gap-2">
              <button
                type="button"
                aria-label={`Chọn ${LETTERS[i]} là đáp án đúng`}
                aria-pressed={correct}
                onClick={() => set({ correctIndex: i }, true)}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors ${correct ? 'border-good bg-good text-white' : 'border-line text-ink-soft hover:border-good'}`}
              >
                {correct ? <Check size={16} /> : LETTERS[i]}
              </button>
              <input
                aria-label={`Đáp án ${LETTERS[i]} câu ${index + 1}`}
                className={`${inputCls} ${correct ? 'bg-good-soft font-semibold' : ''}`}
                value={o}
                onChange={(e) => set({ options: q.options.map((x, j) => (j === i ? e.target.value : x)) })}
              />
              <button
                type="button"
                aria-label={`Xóa đáp án ${LETTERS[i]}`}
                onClick={() => {
                  const options = q.options.filter((_, j) => j !== i)
                  const ci = q.correctIndex
                  set({ options, correctIndex: ci === null || ci === i ? null : ci > i ? ci - 1 : ci })
                }}
                className="rounded-lg p-1.5 text-ink-soft hover:text-bad"
              >
                <X size={16} />
              </button>
            </li>
          )
        })}
      </ul>
      {q.options.length < 6 && (
        <button type="button" onClick={() => set({ options: [...q.options, ''] })} className="mt-2 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-brand hover:bg-brand-soft">
          <Plus size={16} /> Thêm đáp án
        </button>
      )}
    </article>
  )
}

export function CardEditor({ index, c, source, onChange, onDelete }: {
  index: number; c: ParsedCard; source: 'file' | 'paste'; onChange: (c: ParsedCard) => void; onDelete: () => void
}) {
  const set = (patch: Partial<ParsedCard>) => {
    const next = { ...c, ...patch }
    const w: CardWarning[] = cardWarnings(next)
    onChange({ ...next, warnings: w })
  }
  const warn = c.warnings.length > 0
  return (
    <article className={`rounded-2xl border bg-surface p-3 ${warn ? 'border-warn/60 bg-warn-soft/40' : 'border-line'}`}>
      <div className="grid gap-1 sm:grid-cols-[1fr_1.4fr_auto] sm:items-start">
        <input aria-label={`Từ ${index + 1}`} className={`${inputCls} font-semibold`} value={c.front} placeholder="Từ" onChange={(e) => set({ front: e.target.value })} />
        <textarea aria-label={`Nghĩa ${index + 1}`} rows={Math.min(5, Math.ceil(c.back.length / 28) || 1)} className={`${inputCls} resize-none`} value={c.back} placeholder="Nghĩa" onChange={(e) => set({ back: e.target.value })} />
        <button type="button" aria-label={`Xóa thẻ ${index + 1}`} onClick={onDelete} className="justify-self-end rounded-lg p-2 text-ink-soft hover:bg-bad-soft hover:text-bad">
          <Trash2 size={18} />
        </button>
      </div>
      {warn && (
        <div className="mt-1 flex flex-wrap gap-2 px-2">
          {c.warnings.map((w) => <WarningTag key={w}>{cardWarningText(w, source)}</WarningTag>)}
        </div>
      )}
    </article>
  )
}
