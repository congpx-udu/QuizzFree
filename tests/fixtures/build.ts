import {
  AlignmentType, Document, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun, ShadingType,
} from 'docx'

type Mark = Record<string, unknown>
const R = (text: string, opts: Mark = {}) => new TextRun({ text, ...opts })
const P = (...runs: (string | TextRun)[]) => new Paragraph({ children: runs.map((r) => (typeof r === 'string' ? new TextRun(r) : r)) })

const QUESTION = 'Thủ đô của Việt Nam là thành phố nào?'
const OPTS = ['Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Huế']

function mcqWithMark(mark: Mark): Paragraph[] {
  return [
    P(R('Câu 1: ', { bold: true }), QUESTION),
    ...OPTS.map((o, i) => P(R(`${'ABCD'[i]}. ${o}`, i === 1 ? mark : { color: '000000' }))),
  ]
}

async function pack(children: (Paragraph | Table)[], extra: Record<string, unknown> = {}): Promise<ArrayBuffer> {
  const doc = new Document({ ...extra, sections: [{ children }] } as ConstructorParameters<typeof Document>[0])
  const buf = await Packer.toBuffer(doc)
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
}

export type DocxKind = 'color' | 'highlight' | 'shading' | 'numbering' | 'table2x2' | 'splitRuns' | 'vocabTable'

export async function buildDocx(kind: DocxKind): Promise<ArrayBuffer> {
  switch (kind) {
    case 'color': return pack(mcqWithMark({ color: 'FF0000' }))
    case 'highlight': return pack(mcqWithMark({ highlight: 'yellow' }))
    case 'shading': return pack(mcqWithMark({ shading: { type: ShadingType.CLEAR, fill: 'FFFF00', color: 'auto' } }))
    case 'splitRuns':
      return pack([
        P(R('Câu 1: ', { bold: true }), QUESTION),
        P('A. Hồ Chí Minh'),
        P(R('B'), R('. '), R('Hà Nội', { underline: {} })),
        P('C. Đà Nẵng'),
        P('D. Huế'),
      ])
    case 'numbering': {
      const numbering = {
        config: [
          { reference: 'q', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: 'Câu %1:', alignment: AlignmentType.LEFT }] },
          { reference: 'o', levels: [{ level: 0, format: LevelFormat.UPPER_LETTER, text: '%1.', alignment: AlignmentType.LEFT }] },
        ],
      }
      const q = (t: string) => new Paragraph({ numbering: { reference: 'q', level: 0 }, children: [R(t)] })
      const o = (t: string, inst: number, mark = false) =>
        new Paragraph({ numbering: { reference: 'o', level: 0, instance: inst }, children: [R(t, mark ? { underline: {} } : {})] })
      return pack([
        q(QUESTION), ...OPTS.map((t, i) => o(t, 1, i === 1)),
        q('1 + 1 = ?'), ...['1', '2', '3', '4'].map((t, i) => o(t, 2, i === 1)),
      ], { numbering })
    }
    case 'table2x2':
      return pack([
        P(R('Câu 1: ', { bold: true }), QUESTION),
        new Table({
          rows: [
            new TableRow({ children: [new TableCell({ children: [P('A. Hồ Chí Minh')] }), new TableCell({ children: [P(R('B. Hà Nội', { underline: {} }))] })] }),
            new TableRow({ children: [new TableCell({ children: [P('C. Đà Nẵng')] }), new TableCell({ children: [P('D. Huế')] })] }),
          ],
        }),
      ])
    case 'vocabTable':
      return pack([
        P('Từ vựng'),
        new Table({
          rows: [['apple', 'quả táo'], ['dog', 'con chó']].map(
            ([a, b]) => new TableRow({ children: [new TableCell({ children: [P(a)] }), new TableCell({ children: [P(b)] })] }),
          ),
        }),
      ])
  }
}

// ---------- PDF fixtures (pdf-lib, ASCII text with standard fonts) ----------
import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib'

export type PdfKind = 'color' | 'highlightAnnot' | 'noText' | 'ruleUnderLast'

export async function buildPdf(kind: PdfKind): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([595, 842])
  const font = await doc.embedFont(StandardFonts.Helvetica)
  if (kind === 'noText') {
    page.drawRectangle({ x: 50, y: 50, width: 200, height: 200, color: rgb(0.2, 0.4, 0.8) })
  } else {
    const rows = ['1. What is 1 + 1?', 'A. one', 'B. two', 'C. three', 'D. four']
    rows.forEach((t, i) => {
      const y = 760 - i * 20
      const red = kind === 'color' && i === 2
      page.drawText(t, { x: 60, y, size: 12, font, color: red ? rgb(1, 0, 0) : rgb(0, 0, 0) })
    })
    if (kind === 'ruleUnderLast') {
      // separator line across the page just under the last option, plus a real underline on B
      const yD = 760 - 4 * 20
      page.drawLine({ start: { x: 40, y: yD - 3 }, end: { x: 555, y: yD - 3 }, thickness: 0.8 })
      const yB = 760 - 2 * 20
      page.drawLine({ start: { x: 60, y: yB - 2 }, end: { x: 60 + font.widthOfTextAtSize('B. two', 12), y: yB - 2 }, thickness: 0.6 })
    }
    if (kind === 'highlightAnnot') {
      const y = 760 - 3 * 20 // C row
      const annot = doc.context.obj({
        Type: 'Annot', Subtype: 'Highlight', Rect: [58, y - 3, 130, y + 11],
        QuadPoints: [58, y + 11, 130, y + 11, 58, y - 3, 130, y - 3], C: [1, 1, 0],
      })
      page.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(annot)]))
    }
  }
  const bytes = await doc.save()
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
