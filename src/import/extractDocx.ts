import JSZip from 'jszip'
import type { Line, Span } from '../types'
import { normalizeDefaultColor } from './common'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

interface RunProps { bold?: boolean; underline?: boolean; color?: string | null; highlight?: boolean }

const kids = (el: Element | null | undefined, name?: string): Element[] =>
  el ? Array.from(el.children).filter((c) => c.namespaceURI === W && (!name || c.localName === name)) : []
const kid = (el: Element | null | undefined, name: string): Element | null => kids(el, name)[0] ?? null
const wval = (el: Element | null) => el?.getAttributeNS(W, 'val') ?? el?.getAttribute('w:val') ?? null
const attr = (el: Element | null, name: string) => el?.getAttributeNS(W, name) ?? el?.getAttribute(`w:${name}`) ?? null

function toggle(el: Element | null): boolean | undefined {
  if (!el) return undefined
  const v = wval(el)
  return v === null || !/^(0|false|off|none)$/i.test(v)
}

function readRPr(rPr: Element | null): RunProps {
  if (!rPr) return {}
  const p: RunProps = {}
  const b = toggle(kid(rPr, 'b'))
  if (b !== undefined) p.bold = b
  const u = kid(rPr, 'u')
  if (u) p.underline = (wval(u) ?? 'single') !== 'none'
  const color = kid(rPr, 'color')
  if (color) {
    const v = (wval(color) ?? 'auto').toUpperCase()
    p.color = v === 'AUTO' ? null : v
  }
  const hl = kid(rPr, 'highlight')
  const shd = kid(rPr, 'shd')
  if (hl) p.highlight = (wval(hl) ?? 'none') !== 'none'
  if (shd) {
    const fill = (attr(shd, 'fill') ?? 'auto').toUpperCase()
    const on = fill !== 'AUTO' && fill !== 'FFFFFF' && fill !== ''
    p.highlight = p.highlight || on
  }
  return p
}

class Styles {
  private byId = new Map<string, Element>()
  defaults: RunProps = {}
  constructor(doc: Document | null) {
    if (!doc) return
    const root = doc.documentElement
    for (const s of kids(root, 'style')) {
      const id = attr(s, 'styleId')
      if (id) this.byId.set(id, s)
    }
    this.defaults = readRPr(kid(kid(kid(root, 'docDefaults'), 'rPrDefault'), 'rPr'))
  }
  runProps(id: string | null, depth = 0): RunProps {
    const s = id ? this.byId.get(id) : undefined
    if (!s || depth > 10) return {}
    return { ...this.runProps(wval(kid(s, 'basedOn')), depth + 1), ...readRPr(kid(s, 'rPr')) }
  }
  numPr(id: string | null, depth = 0): Element | null {
    const s = id ? this.byId.get(id) : undefined
    if (!s || depth > 10) return null
    return kid(kid(s, 'pPr'), 'numPr') ?? this.numPr(wval(kid(s, 'basedOn')), depth + 1)
  }
}

interface Level { fmt: string; text: string; start: number }

class Numbering {
  private nums = new Map<string, { levels: Map<number, Level>; starts: Map<number, number> }>()
  private counters = new Map<string, number[]>()
  constructor(doc: Document | null) {
    if (!doc) return
    const root = doc.documentElement
    const abstract = new Map<string, Map<number, Level>>()
    for (const a of kids(root, 'abstractNum')) {
      const levels = new Map<number, Level>()
      for (const l of kids(a, 'lvl')) {
        levels.set(Number(attr(l, 'ilvl') ?? 0), {
          fmt: wval(kid(l, 'numFmt')) ?? 'decimal',
          text: wval(kid(l, 'lvlText')) ?? '',
          start: Number(wval(kid(l, 'start')) ?? 1),
        })
      }
      abstract.set(attr(a, 'abstractNumId') ?? '', levels)
    }
    for (const n of kids(root, 'num')) {
      const starts = new Map<number, number>()
      for (const o of kids(n, 'lvlOverride')) {
        const so = kid(o, 'startOverride')
        if (so) starts.set(Number(attr(o, 'ilvl') ?? 0), Number(wval(so) ?? 1))
      }
      this.nums.set(attr(n, 'numId') ?? '', { levels: abstract.get(wval(kid(n, 'abstractNumId')) ?? '') ?? new Map(), starts })
    }
  }
  /** Advance the counter for (numId, ilvl) and render its label; null if not a list. */
  next(numId: string, ilvl: number): string | null {
    const num = this.nums.get(numId)
    if (!num || numId === '0') return null
    const startOf = (lv: number) => num.starts.get(lv) ?? num.levels.get(lv)?.start ?? 1
    let c = this.counters.get(numId)
    if (!c) { c = []; this.counters.set(numId, c) }
    c[ilvl] = c[ilvl] === undefined ? startOf(ilvl) : c[ilvl] + 1
    c.length = ilvl + 1
    const lvl = num.levels.get(ilvl)
    if (!lvl) return ''
    if (lvl.fmt === 'bullet') return ''
    let ok = true
    const label = lvl.text.replace(/%(\d)/g, (_m, k) => {
      const i = Number(k) - 1
      const f = formatNum(c![i] ?? startOf(i), num.levels.get(i)?.fmt ?? 'decimal')
      if (f === null) ok = false
      return f ?? ''
    })
    return ok ? label : ''
  }
}

function formatNum(n: number, fmt: string): string | null {
  const letter = (x: number) => {
    let s = ''
    while (x > 0) { x--; s = String.fromCharCode(65 + (x % 26)) + s; x = Math.floor(x / 26) }
    return s
  }
  const roman = (x: number) => {
    const t: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
    let s = ''
    for (const [v, r] of t) while (x >= v) { s += r; x -= v }
    return s
  }
  switch (fmt) {
    case 'decimal': case 'decimalZero': return String(n)
    case 'upperLetter': return letter(n)
    case 'lowerLetter': return letter(n).toLowerCase()
    case 'upperRoman': return roman(n)
    case 'lowerRoman': return roman(n).toLowerCase()
    default: return null
  }
}

class Walker {
  lines: Line[] = []
  constructor(private styles: Styles, private numbering: Numbering) {}

  block(el: Element) {
    for (const c of kids(el)) {
      if (c.localName === 'p') this.lines.push(this.paragraph(c))
      else if (c.localName === 'tbl') this.table(c)
      else if (c.localName === 'sdt') this.block(kid(c, 'sdtContent') ?? c)
      else if (c.localName === 'customXml') this.block(c)
    }
  }

  paragraph(p: Element): Line {
    const pPr = kid(p, 'pPr')
    const pStyle = wval(kid(pPr, 'pStyle'))
    const base = { ...this.styles.defaults, ...this.styles.runProps(pStyle) }
    const spans: Span[] = []
    this.runs(p, base, spans)
    const line: Line = { spans }
    const numPr = kid(pPr, 'numPr') ?? this.styles.numPr(pStyle)
    if (numPr) {
      const label = this.numbering.next(wval(kid(numPr, 'numId')) ?? '0', Number(wval(kid(numPr, 'ilvl')) ?? 0))
      if (label !== null) line.list = { label }
    }
    return line
  }

  runs(el: Element, base: RunProps, out: Span[]) {
    for (const c of kids(el)) {
      if (c.localName === 'r') {
        const rPr = kid(c, 'rPr')
        const p = { ...base, ...this.styles.runProps(wval(kid(rPr, 'rStyle'))), ...readRPr(rPr) }
        let text = ''
        for (const t of kids(c)) {
          if (t.localName === 't') text += t.textContent ?? ''
          else if (t.localName === 'tab') text += '\t'
          else if (t.localName === 'br' || t.localName === 'cr') text += ' '
          else if (t.localName === 'noBreakHyphen') text += '-'
        }
        if (text) out.push({ text, bold: !!p.bold, underline: !!p.underline, color: p.color ?? null, highlight: !!p.highlight })
      } else if (['hyperlink', 'ins', 'smartTag', 'customXml', 'fldSimple'].includes(c.localName)) {
        this.runs(c, base, out)
      } else if (c.localName === 'sdt') {
        this.runs(kid(c, 'sdtContent') ?? c, base, out)
      }
    }
  }

  table(tbl: Element) {
    const rows = kids(tbl, 'tr').map((tr) => kids(tr, 'tc'))
    const cellLines = (tc: Element) => {
      const sub = new Walker(this.styles, this.numbering)
      sub.block(tc)
      return sub.lines
    }
    const twoCol = rows.length > 0 && rows.every((r) => r.length === 2)
    for (const row of rows) {
      if (twoCol) {
        const [a, b] = row.map((tc) => cellLines(tc).filter((l) => l.spans.some((s) => s.text.trim())))
        const join = (ls: Line[]) => ls.flatMap((l, i) => (i ? [{ ...SPACE }, ...l.spans] : l.spans))
        this.lines.push({ spans: [...join(a), { ...SPACE, text: '\t' }, ...join(b)] })
      } else {
        for (const tc of row) this.lines.push(...cellLines(tc))
      }
    }
  }
}

const SPACE: Span = { text: ' ', bold: false, underline: false, color: null, highlight: false }

export async function extractDocx(data: ArrayBuffer): Promise<Line[]> {
  const zip = await JSZip.loadAsync(data)
  const read = async (path: string) => {
    const f = zip.file(path)
    return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null
  }
  const doc = await read('word/document.xml')
  if (!doc) throw new Error('missing word/document.xml')
  const walker = new Walker(new Styles(await read('word/styles.xml')), new Numbering(await read('word/numbering.xml')))
  walker.block(kid(doc.documentElement, 'body') ?? doc.documentElement)
  return normalizeDefaultColor(walker.lines)
}
