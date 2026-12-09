import type { Line, Span } from '../types'
import { normalizeDefaultColor } from './common'

type Pdfjs = typeof import('pdfjs-dist')
type M = [number, number, number, number, number, number]

let pdfjsPromise: Promise<Pdfjs> | null = null

/** Browser: main build + worker file. Tests / Node: legacy build (no worker setup needed). */
export function loadPdfjs(): Promise<Pdfjs> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      if (import.meta.env?.MODE === 'test' || typeof window === 'undefined') {
        return (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as Pdfjs
      }
      const pdfjs = await import('pdfjs-dist')
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      return pdfjs
    })()
  }
  return pdfjsPromise
}

const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
]
const apply = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
const ID: M = [1, 0, 0, 1, 0, 0]

interface Box { x0: number; y0: number; x1: number; y1: number }
interface Paint { box: Box; fill: string; filled: boolean }
interface TextRec { x: number; y: number; color: string }

function toHex(c: unknown): string {
  if (typeof c === 'string') return c.replace('#', '').toUpperCase()
  if (Array.isArray(c) || ArrayBuffer.isView(c)) {
    const a = Array.from(c as ArrayLike<number>)
    return a.slice(0, 3).map((v) => Math.round(v > 1 ? v : v * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
  }
  return '000000'
}

/** Walk the operator list: fill colour of each text show (by origin) and painted path boxes in page space. */
function scanOperators(pdfjs: Pdfjs, ops: { fnArray: number[]; argsArray: unknown[][] }) {
  const O = pdfjs.OPS
  const texts: TextRec[] = []
  const paints: Paint[] = []
  const stack: { ctm: M; fill: string }[] = []
  let ctm: M = ID
  let fill = '000000'
  let tm: M = ID
  let tlm: M = ID
  let leading = 0
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]
    const a = ops.argsArray[i] as any[]
    switch (fn) {
      case O.save: stack.push({ ctm, fill }); break
      case O.restore: { const s = stack.pop(); if (s) { ctm = s.ctm; fill = s.fill } break }
      case O.transform: ctm = mul(a as unknown as M, ctm); break
      case O.setFillRGBColor: case O.setFillGray: case O.setFillCMYKColor: fill = toHex(a[0] ?? a); break
      case O.beginText: tm = tlm = ID; break
      case O.setTextMatrix: { const m = (Array.isArray(a[0]) || ArrayBuffer.isView(a[0]) ? Array.from(a[0] as ArrayLike<number>) : a) as M; tm = tlm = m; break }
      case O.setLeading: leading = a[0]; break
      case O.moveText: case O.setLeadingMoveText:
        if (fn === O.setLeadingMoveText) leading = -a[1]
        tlm = mul([1, 0, 0, 1, a[0], a[1]], tlm); tm = tlm; break
      case O.nextLine: case O.nextLineShowText: case O.nextLineSetSpacingShowText:
        tlm = mul([1, 0, 0, 1, 0, -leading], tlm); tm = tlm
        if (fn !== O.nextLine) { const [x, y] = apply(mul(tm, ctm), 0, 0); texts.push({ x, y, color: fill }) }
        break
      case O.showText: case O.showSpacedText: { const [x, y] = apply(mul(tm, ctm), 0, 0); texts.push({ x, y, color: fill }); break }
      case O.constructPath: {
        const paintOp = a[0]
        const mm = a[2] as ArrayLike<number> | undefined
        if (!mm || mm.length < 4) break
        const pts = [apply(ctm, mm[0], mm[1]), apply(ctm, mm[2], mm[3]), apply(ctm, mm[0], mm[3]), apply(ctm, mm[2], mm[1])]
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
        const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
        const filled = [O.fill, O.eoFill, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(paintOp)
        const stroked = [O.stroke, O.closeStroke, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(paintOp)
        if (filled || stroked) paints.push({ box, fill, filled })
        break
      }
    }
  }
  return { texts, paints }
}

interface Item { str: string; x: number; y: number; w: number; size: number; bold: boolean; color: string | null; underline: boolean; highlight: boolean }

const overlapX = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))

export async function extractPdf(data: ArrayBuffer): Promise<Line[]> {
  const pdfjs = await loadPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), fontExtraProperties: true, verbosity: 0 })
  const doc = await task.promise
  const out: Line[] = []
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const view = page.view
      const pageArea = (view[2] - view[0]) * (view[3] - view[1])
      const ops = await page.getOperatorList()
      const { texts, paints } = scanOperators(pdfjs, ops as any)
      const tc = await page.getTextContent()
      const annots = await page.getAnnotations()

      const items: Item[] = []
      for (const raw of tc.items as any[]) {
        if (!('str' in raw) || raw.str === '') continue
        const t = raw.transform as number[]
        const size = Math.hypot(t[2], t[3]) || raw.height || 10
        let fontName = ''
        try { fontName = page.commonObjs.get(raw.fontName)?.name ?? '' } catch { /* font not loaded */ }
        const x = t[4], y = t[5], w = raw.width as number
        // colour: text show at the same origin, else the closest earlier show on the same baseline
        let rec = texts.find((r) => Math.abs(r.x - x) < 2 && Math.abs(r.y - y) < 2)
        if (!rec) {
          const same = texts.filter((r) => Math.abs(r.y - y) < 1 && r.x <= x + 1).sort((a, b) => b.x - a.x)
          rec = same[0]
        }
        const it: Item = {
          str: raw.str, x, y, w, size,
          bold: /bold|black|heavy|semibold|demi/i.test(fontName),
          color: rec ? rec.color : null,
          underline: false, highlight: false,
        }
        if (w > 0 && raw.str.trim()) {
          for (const pt of paints) {
            const b = pt.box
            const ov = overlapX(b.x0, b.x1, x, x + w)
            if (ov < 0.5 * w) continue
            const thin = b.y1 - b.y0 <= Math.max(2, size * 0.15)
            // rules/borders much wider than the text are separators, not underlines
            const tooWide = b.x1 - b.x0 > 2 * w + 4 * size
            if (thin && !tooWide && b.y1 <= y + size * 0.1 && b.y0 >= y - size * 0.4) it.underline = true
            else if (pt.filled && !thin && pt.fill !== 'FFFFFF' && (b.x1 - b.x0) * (b.y1 - b.y0) < pageArea * 0.5 &&
              b.y0 <= y + size * 0.3 && b.y1 >= y + size * 0.5) it.highlight = true
          }
          for (const an of annots as any[]) {
            if (an.subtype !== 'Highlight' && an.subtype !== 'Underline') continue
            const [ax0, ay0, ax1, ay1] = an.rect as number[]
            if (overlapX(ax0, ax1, x, x + w) < 0.5 * w) continue
            if (ay0 > y + size * 0.5 || ay1 < y + size * 0.2) continue
            if (an.subtype === 'Highlight') it.highlight = true
            else it.underline = true
          }
        }
        items.push(it)
      }

      // group into lines (top → bottom), then left → right
      items.sort((a, b) => b.y - a.y || a.x - b.x)
      const groups: Item[][] = []
      for (const it of items) {
        const g = groups[groups.length - 1]
        if (g && Math.abs(g[0].y - it.y) <= 0.5 * Math.max(g[0].size, it.size)) g.push(it)
        else groups.push([it])
      }
      for (const g of groups) {
        g.sort((a, b) => a.x - b.x)
        const spans: Span[] = []
        let prevEnd: number | null = null
        for (const it of g) {
          if (prevEnd !== null) {
            const gap = it.x - prevEnd
            const prevText = spans[spans.length - 1]?.text ?? ''
            if (gap > 0.5 * it.size) spans.push({ text: '  ', bold: false, underline: false, color: null, highlight: false })
            else if (gap > 0.1 * it.size && !/\s$/.test(prevText) && !/^\s/.test(it.str)) spans.push({ text: ' ', bold: false, underline: false, color: null, highlight: false })
          }
          spans.push({ text: it.str, bold: it.bold, underline: it.underline, color: it.color, highlight: it.highlight })
          prevEnd = it.x + it.w
        }
        if (spans.some((s) => s.text.trim())) out.push({ spans })
      }
      page.cleanup()
    }
  } finally {
    await task.destroy()
  }
  return normalizeDefaultColor(out)
}
