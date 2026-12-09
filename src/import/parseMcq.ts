import type { Line, McqWarning, ParsedQuestion } from '../types'
import { FLAG_KEYS, charsText, lineChars, lineText, type FChar } from './common'

const RE_QUESTION_CAU = /^\s*câu(?:\s*hỏi)?\s*(\d{1,3})\s*[.:)]?\s*/iu
const RE_QUESTION_NUM = /^\s*(\d{1,3})\s*[.)]\s+/u
const RE_OPTION = /^\s*([A-Fa-f])\s*[.):](?:\s+|$)/u
const RE_INLINE_OPTION = /(?:\s{2,}|\t)([A-Fa-f])\s*[.)](?:\s+|$)/gu
const RE_ANSWER = /^\s*(?:đáp\s*án|đa|answer|key)\s*[:：]\s*([A-Fa-f])(?![\p{L}\p{N}])/iu

interface DraftOption { label: FChar[]; content: FChar[] }
interface Draft { num: number; text: string[]; options: DraftOption[]; answerLine: number | null }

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
    const hits = options.map((o) => {
      const label = nonSpace(o.label).filter((c) => /[A-Za-z]/.test(c.ch))
      if (label.length && label.every((c) => c.f[key])) return true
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
    if (marks.length && !(marks.length === 1 && marks[0] === d.answerLine)) warnings.push('answer-conflict')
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

  const hasOptionSoon = (i: number) => texts.slice(i + 1, i + 4).some((t) => /^\s*[Aa]\s*[.):]/.test(t))
  const start = (num: number, rest: string) => {
    if (cur) out.push(finish(cur))
    cur = { num, text: rest.trim() ? [rest] : [], options: [], answerLine: null }
  }

  for (let i = 0; i < lines.length; i++) {
    const text = texts[i]
    if (!text.trim()) continue

    const ans = RE_ANSWER.exec(text)
    if (ans) {
      if (cur) (cur as Draft).answerLine = letterIndex(ans[1])
      continue
    }

    const cau = RE_QUESTION_CAU.exec(text)
    if (cau) { start(Number(cau[1]), text.slice(cau[0].length)); continue }

    const c = cur as Draft | null
    const opt = RE_OPTION.exec(text)
    if (c && opt && letterIndex(opt[1]) === c.options.length) {
      c.options.push(...splitOptions(lineChars(lines[i]), c.options.length))
      continue
    }

    const num = RE_QUESTION_NUM.exec(text)
    if (num) {
      const n = Number(num[1])
      if ((c ? n === c.num + 1 : true) && hasOptionSoon(i)) { start(n, text.slice(num[0].length)); continue }
    }

    if (!c) continue // header lines before the first question
    if (c.options.length) {
      const last = c.options[c.options.length - 1]
      last.content.push({ ch: ' ', f: { bold: false, underline: false, colored: false, highlight: false } }, ...lineChars(lines[i]))
    } else {
      c.text.push(text)
    }
  }
  if (cur) out.push(finish(cur))
  return out
}
