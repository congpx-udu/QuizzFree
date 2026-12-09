import type { Line, Span } from '../src/types'
type Part = string | (Partial<Span> & { text: string })
export function L(...parts: Part[]): Line {
  return {
    spans: parts.map((p) => {
      const s = typeof p === 'string' ? { text: p } : p
      return { bold: false, underline: false, color: null, highlight: false, ...s }
    }),
  }
}
export const lines = (...texts: string[]) => texts.map((t) => L(t))
