import { Document, Packer, Paragraph } from 'docx'

/** A .docx with `lines` short vocabulary lines. */
export async function buildLongDocx(lines: number): Promise<ArrayBuffer> {
  const doc = new Document({ sections: [{ children: Array.from({ length: lines }, (_, i) => new Paragraph(`tu${i}: nghia${i}`)) }] })
  const buf = await Packer.toBuffer(doc)
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
}
