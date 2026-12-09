import { describe, test, expect } from 'vitest'
import { extractFile, ImportError, importErrorMessage } from '../src/import/extractFile'
import { buildPdf } from './fixtures/build'
import { demo } from './demo'

const file = (data: BlobPart, name: string) => new File([data], name)
const code = async (f: File) => {
  try { await extractFile(f); return 'ok' } catch (e) { return e instanceof ImportError ? e.code : String(e) }
}

describe('extractFile', () => {
  test('unsupported type', async () => expect(await code(file('x', 'a.txt'))).toBe('unsupported-type'))
  test('legacy .doc', async () => expect(await code(file('x', 'a.doc'))).toBe('legacy-doc'))
  test('corrupt docx', async () => expect(await code(file(new Uint8Array([1, 2, 3, 4]), 'x.docx'))).toBe('corrupt'))
  test('corrupt pdf', async () => expect(await code(file('not a pdf', 'x.pdf'))).toBe('corrupt'))
  test('pdf without text', async () => expect(await code(file(await buildPdf('noText'), 'scan.pdf'))).toBe('no-text'))
  test('too large', async () => expect(await code(file(new Uint8Array(20 * 1024 * 1024 + 1), 'big.pdf'))).toBe('too-large'))
  test('demo docx ok (upper-case extension)', async () => {
    const lines = await extractFile(file(demo('tu_vung_anh_viet.docx'), 'TU_VUNG.DOCX'))
    expect(lines.length).toBeGreaterThan(20)
  })
  test('messages are Vietnamese', () => {
    expect(importErrorMessage(new ImportError('no-text'))).toBe('File PDF này không có chữ (có thể là bản scan). Hãy dùng tab "Quét bằng AI" để đọc bản scan.')
  })
})
