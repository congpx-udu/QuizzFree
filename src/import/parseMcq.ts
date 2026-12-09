import type { Line, McqWarning, ParsedQuestion } from '../types'
import { FLAG_KEYS, charsText, lineChars, lineText, type FChar } from './common'

const RE_QUESTION_CAU = /^\s*câu(?:\s*hỏi)?\s*(\d{1,3})\s*[.:)]?\s*/iu
const RE_QUESTION_NUM = /^\s*(\d{1,3})\s*[.)]\s+/u
const RE_OPTION = /^\s*([A-Fa-f])\s*[.):](?:\s+|$)/u
const RE_INLINE_OPTION = /(?:\s{2,}|\t)([A-Fa-f])\s*[.)](?:\s+|$)/gu
const ANSWER_WORD = String.raw`(?:đáp\s*án(?:\s*đúng)?(?:\s*là)?|đa|answer|key|chọn)`
const RE_ANSWER = new RegExp(String.raw`^\s*${ANSWER_WORD}\s*[:：]?\s*([A-Fa-f])(?![\p{L}\p{N}])`, 'iu')
/** "D. Huế    Đáp án: B" — answer written at the end of a line. */
const RE_TRAILING_ANSWER = new RegExp(String.raw`(?:\s{2,}|\t|\s)${ANSWER_WORD}\s*[:：]\s*([A-Fa-f])\s*[.]?\s*$`, 'iu')
/** Lines that look like an answer key but could not be read: never treat them as content. */
const RE_ANSWERISH = /^\s*(?:đáp\s*án|answer)(?![\p{L}\p{N}])/iu

interface DraftOption { label: FChar[]; content: FChar[] }
interface Draft { num: number; text: string[]; options: DraftOption[]; answerLine: number | null; answerConflict: boolean }

const letterIndex = (l: string) => l.toUpperCase().charCodeAt(0) - 65

/** Split a line that starts with an option label into one or more options (inline labels must follow in order). */
function splitOptions(chars: FChar[], firstIndex: number): DraftOption[] {
  const text = charsText(chars)
  const first = RE_OPTION.exec(text)!
  const cuts: { start: number; labelEnd: number }[] = [{ start: 0, labelEnd: first[0].length }]
  let expected = firstIndex + 1
  RE_INLINE_OPTION.lastIndex = first[0].length
  for (let m = RE_INLINE_OPTION.exec(text); m; m = RE_INLINE_OPTION.exec(text)) {
    if (letterIndex(m[1]) !== expected) continue
    const labelStart = m.index + m[0].indexOf(m[1])
    cuts.push({ start: labelStart, labelEnd: m.index + m[0].length })
    expected++
  }
  return cuts.map((c, i) => {
    const end = i + 1 < cuts.length ? cuts[i + 1].start : chars.length
    return { label: chars.slice(c.start, c.labelEnd), content: chars.slice(c.labelEnd, end) }
  })
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
const nonSpace = (cs: FChar[]) => cs.filter((c) => c.ch.trim() !== '')

function markedOptions(options: DraftOption[]): number[] {
  const marked = new Set<number>()
  for (const key of FLAG_KEYS) {
    const labelHit = options.map((o) => {
      const label = nonSpace(o.label).filter((c) => /[A-Za-z]/.test(c.ch))
      return label.length > 0 && label.every((c) => c.f[key])
    })
    const labelsShared = labelHit.every(Boolean)
    const hits = options.map((o, i) => {
      if (labelHit[i] && !labelsShared) return true
      const content = nonSpace(o.content)
      return content.length > 0 && content.filter((c) => c.f[key]).length / content.length >= 0.6
    })
    if (hits.every(Boolean)) continue
    hits.forEach((h, i) => h && marked.add(i))
  }
  return [...marked]
}

function finish(d: Draft): ParsedQuestion {
  const options = d.options.map((o) => clean(charsText(o.content)))
  const text = clean(d.text.join(' '))
  const warnings: McqWarning[] = []
  const marks = markedOptions(d.options)
  let correctIndex: number | null = null
  if (d.answerLine !== null && d.answerLine < options.length) {
    correctIndex = d.answerLine
    if (d.answerConflict || (marks.length && !(marks.length === 1 && marks[0] === d.answerLine))) warnings.push('answer-conflict')
  } else if (marks.length === 1) {
    correctIndex = marks[0]
  } else if (marks.length > 1) {
    warnings.push('multiple-marked')
  } else {
    warnings.push('no-answer')
  }
  if (options.length < 2) warnings.push('too-few-options')
  if (!text) warnings.push('empty-question')
  return { text, options, correctIndex, warnings }
}

const NO_FLAGS = { bold: false, underline: false, color: null, highlight: false }

export function parseMcq(input: Line[]): ParsedQuestion[] {
  const lines = input.map((l) => (l.list ? { spans: [{ text: l.list.label + ' ', ...NO_FLAGS }, ...l.spans] } : l))
  const out: ParsedQuestion[] = []
  let cur: Draft | null = null
  const texts = lines.map(lineText)
  // When the file uses "Câu N", bare "N." lines are statements inside a question, never new questions.
  const usesCau = texts.some((t) => RE_QUESTION_CAU.test(t))

  const hasOptionSoon = (i: number) => texts.slice(i + 1, i + 9).some((t) => /^\s*[Aa]\s*[.):]/.test(t))
  const start = (num: number, rest: string) => {
    if (cur) out.push(finish(cur))
    cur = { num, text: rest.trim() ? [rest] : [], options: [], answerLine: null, answerConflict: false }
  }
  const setAnswer = (c: Draft | null, letter: string) => {
    if (!c) return
    const idx = letterIndex(letter)
    if (c.answerLine === null) c.answerLine = idx
    else if (c.answerLine !== idx) c.answerConflict = true
  }

  for (let i = 0; i < lines.length; i++) {
    let chars = lineChars(lines[i])
    let text = texts[i]
    if (!text.trim()) continue

    const ans = RE_ANSWER.exec(text)
    if (ans) { setAnswer(cur, ans[1]); continue }
    if (RE_ANSWERISH.test(text)) continue

    const cau = RE_QUESTION_CAU.exec(text)
    if (cau) { start(Number(cau[1]), text.slice(cau[0].length)); continue }

    const c = cur as Draft | null
    const trailing = c ? RE_TRAILING_ANSWER.exec(text) : null
    if (trailing) {
      setAnswer(c, trailing[1])
      chars = chars.slice(0, trailing.index)
      text = text.slice(0, trailing.index)
    }

    const opt = RE_OPTION.exec(text)
    if (c && opt) {
      const idx = letterIndex(opt[1])
      if (idx === 0 && c.options.length > 0 && c.answerLine === null) {
        // A second "A" before any answer: the earlier "options" were part of the question (e.g. dialogue "A: … B: …").
        c.text.push(...c.options.map((o) => charsText(o.label) + charsText(o.content)))
        c.options = []
      }
      if (idx === c.options.length) {
        c.options.push(...splitOptions(chars, c.options.length))
        continue
      }
    }

    const num = usesCau ? null : RE_QUESTION_NUM.exec(text)
    if (num) {
      const complete = c !== null && (c.options.length >= 2 || c.answerLine !== null)
      if (complete || (!c && hasOptionSoon(i))) { start(Number(num[1]), text.slice(num[0].length)); continue }
    }

    if (!c) continue // header lines before the first question
    if (c.answerLine !== null) continue // after the answer line: section headings, notes → not part of the question
    if (c.options.length) {
      const last = c.options[c.options.length - 1]
      last.content.push({ ch: ' ', f: { bold: false, underline: false, colored: false, highlight: false } }, ...chars)
    } else {
      c.text.push(text)
    }
  }
  if (cur) out.push(finish(cur))
  return out
}
