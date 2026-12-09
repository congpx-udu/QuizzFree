import type { CardWarning, Line, ParsedCard } from '../types'
import { lineText } from './common'

function makeCard(line: string, sep: string | null): ParsedCard {
  const i = sep ? line.indexOf(sep) : -1
  if (i < 0) return { front: line.trim(), back: '', warnings: ['no-separator'] }
  const front = line.slice(0, i).trim()
  const back = line.slice(i + sep!.length).trim()
  const warnings: CardWarning[] = !front || !back ? ['empty-side'] : []
  return { front, back, warnings }
}

/** Pasted text: one card per line, split at the first ':'. */
export function parsePastedCards(text: string): ParsedCard[] {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => makeCard(l, ':'))
}

// Priority order; ' - ' and ' – ' form one group.
const GROUPS: string[][] = [['\t'], [' - ', ' – ', ' — '], [' | ', '|'], ['='], [':']]

function card(front: string, back: string): ParsedCard {
  const f = front.trim(), b = back.trim()
  return { front: f, back: b, warnings: !f || !b ? ['empty-side'] : [] }
}

/** No separators: Word list items start cards (following lines = meaning); otherwise pair consecutive lines. */
function pairMode(lines: Line[]): ParsedCard[] {
  const items = lines.filter((l) => lineText(l).trim())
  const out: ParsedCard[] = []
  if (items.some((l) => l.list)) {
    let cur: { front: string; back: string[] } | null = null
    for (const l of items) {
      const t = lineText(l).trim()
      if (l.list) {
        if (cur) out.push(card(cur.front, cur.back.join(' ')))
        cur = { front: t, back: [] }
      } else if (cur) cur.back.push(t)
    }
    if (cur) out.push(card(cur.front, cur.back.join(' ')))
    return out
  }
  const texts = items.map((l) => lineText(l).trim())
  const start = texts.length % 2
  for (let i = start; i < texts.length; i += 2) out.push(card(texts[i], texts[i + 1]))
  return out
}

/**
 * File lines: if a separator group appears in >= 50% of lines, use the group present in most lines
 * (ties → higher priority) for every line; otherwise fall back to pair mode.
 */
export type FlashcardMode = 'separator' | 'list' | 'pairs'

/** Same as parseFlashcardLines, also telling how cards were split (pairs = consecutive lines, may misalign). */
export function parseFlashcardsWithMode(lines: Line[]): { cards: ParsedCard[]; mode: FlashcardMode } {
  const texts = lines.map(lineText).filter((t) => t.trim())
  let bestCount = 0
  for (const g of GROUPS) bestCount = Math.max(bestCount, texts.filter((t) => g.some((s) => t.includes(s))).length)
  const mode: FlashcardMode = bestCount && bestCount >= texts.length / 2 ? 'separator' : lines.some((l) => l.list) ? 'list' : 'pairs'
  return { cards: parseFlashcardLines(lines), mode }
}

export function parseFlashcardLines(lines: Line[]): ParsedCard[] {
  const texts = lines.map(lineText).filter((t) => t.trim())
  let best: string[] | null = null
  let bestCount = 0
  for (const g of GROUPS) {
    const n = texts.filter((t) => g.some((s) => t.includes(s))).length
    if (n > bestCount) { best = g; bestCount = n }
  }
  if (!best || bestCount < texts.length / 2) return pairMode(lines)
  const group = best
  return texts.map((t) => {
    const found = group
      .map((s) => ({ s, i: t.indexOf(s) }))
      .filter((x) => x.i >= 0)
      .sort((a, b) => a.i - b.i)[0]
    return makeCard(t, found ? found.s : null)
  })
}
