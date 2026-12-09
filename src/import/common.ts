import type { Line, Span } from '../types'

export function lineText(l: Line): string {
  return l.spans.map((s) => s.text).join('')
}

export type FlagKey = 'bold' | 'underline' | 'colored' | 'highlight'
export const FLAG_KEYS: FlagKey[] = ['bold', 'underline', 'colored', 'highlight']
export type CharFlags = Record<FlagKey, boolean>
export interface FChar { ch: string; f: CharFlags }

/** Flatten a line into characters, each carrying its formatting flags. */
export function lineChars(l: Line): FChar[] {
  const out: FChar[] = []
  for (const s of l.spans) {
    const f: CharFlags = { bold: s.bold, underline: s.underline, colored: s.color !== null, highlight: s.highlight }
    for (const ch of s.text) out.push({ ch, f })
  }
  return out
}

export function charsText(cs: FChar[]): string {
  return cs.map((c) => c.ch).join('')
}

/** Most common colour (by character count) becomes the default → null. */
export function normalizeDefaultColor(lines: Line[]): Line[] {
  const count = new Map<string, number>()
  for (const l of lines)
    for (const s of l.spans) {
      const n = s.text.replace(/\s/g, '').length
      if (n) count.set(s.color ?? '', (count.get(s.color ?? '') ?? 0) + n)
    }
  let def = ''
  let best = -1
  for (const [c, n] of count) if (n > best) { best = n; def = c }
  const isDefault = (c: string | null) => c === null || c === def || /^0{6}$/.test(c)
  return lines.map((l) => ({ ...l, spans: l.spans.map((s): Span => ({ ...s, color: isDefault(s.color) ? null : s.color })) }))
}
