import type { ParsedCard, ParsedQuestion } from '../../../src/types'
import { cardWarnings, questionWarnings } from '../../../src/import/validate'
import type { ScanMode } from './types'

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '')
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null)

/** Turn whatever the model returned into safe items with warnings. Never throws. */
export function sanitize(mode: ScanMode, raw: unknown): ParsedQuestion[] | ParsedCard[] {
  const root = obj(raw)
  if (mode === 'mcq') {
    const out: ParsedQuestion[] = []
    for (const item of list(root?.questions)) {
      const q = obj(item)
      if (!q) continue
      const text = str(q.text)
      // Keep each option's original position so dropping blanks never moves the answer.
      const kept = list(q.options).map((o, i) => ({ o: str(o), i })).filter((x) => x.o).slice(0, 6)
      const options = kept.map((x) => x.o)
      if (!text && !options.length) continue
      const ci = q.correctIndex
      const pos = typeof ci === 'number' && Number.isInteger(ci) ? kept.findIndex((x) => x.i === ci) : -1
      const correctIndex = pos >= 0 ? pos : null
      const base: ParsedQuestion = { text, options, correctIndex, warnings: [] }
      out.push({ ...base, warnings: questionWarnings(base) })
    }
    return out
  }
  const out: ParsedCard[] = []
  for (const item of list(root?.cards)) {
    const c = obj(item)
    if (!c) continue
    const front = str(c.front)
    const back = str(c.back)
    if (!front && !back) continue
    out.push({ front, back, warnings: cardWarnings({ front, back }) })
  }
  return out
}
