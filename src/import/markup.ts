import type { Line, Span } from '../types'
import { normalizeDefaultColor } from './common'

/**
 * Text sent to the AI: one line per line, formatting as light tags so the model can still
 * see which option is bold / underlined / coloured / highlighted.
 * Tags nest in the fixed order b, u, h, c.
 */
export function linesToMarkup(input: Line[]): string {
  const out: string[] = []
  for (const line of normalizeDefaultColor(input)) {
    const runs: Span[] = []
    for (const s of line.spans) {
      const last = runs[runs.length - 1]
      if (last && sameFlags(last, s)) last.text += s.text
      else runs.push({ ...s })
    }
    const body = runs.map(wrap).join('')
    const text = (line.list ? line.list.label + ' ' : '') + body
    if (text.trim()) out.push(text)
  }
  return out.join('\n')
}

const color = (c: string | null) => (c ? '#' + c.replace(/^#/, '').toUpperCase() : null)
const sameFlags = (a: Span, b: Span) =>
  a.bold === b.bold && a.underline === b.underline && a.highlight === b.highlight && color(a.color) === color(b.color)

function wrap(s: Span): string {
  if (!s.text.trim()) return s.text
  let t = s.text
  const c = color(s.color)
  if (c) t = `[c=${c}]${t}[/c]`
  if (s.highlight) t = `[h]${t}[/h]`
  if (s.underline) t = `[u]${t}[/u]`
  if (s.bold) t = `[b]${t}[/b]`
  return t
}

export function stripMarkup(text: string): string {
  return text.replace(/\[\/?[buh]\]|\[c=#[0-9A-Fa-f]{6}\]|\[\/c\]/g, '')
}

const RE_QUESTION_START = /^\s*(câu(\s*hỏi)?\s*\d+|\d{1,3}\s*[.)])/iu

/** Split into chunks of at most `size` lines; MCQ chunks start at a question line when possible. */
export function chunkMarkup(text: string, mode: 'mcq' | 'flashcard', size = 400): string[] {
  if (!text.trim()) return []
  const lines = text.split('\n')
  const chunks: string[] = []
  let start = 0
  while (start < lines.length) {
    let end = Math.min(start + size, lines.length)
    if (end < lines.length && mode === 'mcq') {
      for (let j = end; j > start; j--) {
        if (RE_QUESTION_START.test(stripMarkup(lines[j]))) { end = j; break }
      }
    }
    chunks.push(lines.slice(start, end).join('\n'))
    start = end
  }
  return chunks
}
