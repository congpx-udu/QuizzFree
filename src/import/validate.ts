import type { CardWarning, McqWarning, ParsedQuestion } from '../types'

/** Recompute warnings after an edit. `picked` = the user explicitly chose the answer (clears answer-conflict). */
export function questionWarnings(q: ParsedQuestion, picked = false): McqWarning[] {
  const w: McqWarning[] = []
  const valid = q.correctIndex !== null && q.correctIndex >= 0 && q.correctIndex < q.options.length
  if (!valid) w.push(q.warnings.includes('multiple-marked') && q.correctIndex === null ? 'multiple-marked' : 'no-answer')
  else if (!picked && q.warnings.includes('answer-conflict')) w.push('answer-conflict')
  if (q.options.length < 2) w.push('too-few-options')
  if (!q.text.trim()) w.push('empty-question')
  return w
}

export function cardWarnings(c: { front: string; back: string }): CardWarning[] {
  return !c.front.trim() || !c.back.trim() ? ['empty-side'] : []
}
