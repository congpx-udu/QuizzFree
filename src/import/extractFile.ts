import type { Line } from '../types'
import { extractDocx } from './extractDocx'
import { extractPdf } from './extractPdf'

export type ImportErrorCode = 'unsupported-type' | 'legacy-doc' | 'corrupt' | 'no-text' | 'too-large'

export class ImportError extends Error {
  constructor(public code: ImportErrorCode) {
    super(code)
    this.name = 'ImportError'
  }
}

export const MAX_FILE_BYTES = 20 * 1024 * 1024

const MESSAGES: Record<ImportErrorCode, string> = {
  'unsupported-type': 'Chỉ hỗ trợ file Word (.docx) và PDF (.pdf).',
  'legacy-doc': 'File .doc đời cũ chưa được hỗ trợ. Hãy mở bằng Word và chọn "Lưu thành" → .docx.',
  corrupt: 'Không đọc được file này. File có thể bị hỏng, có mật khẩu, hoặc không đúng định dạng.',
  'no-text': 'File PDF này không có chữ (có thể là bản scan). Hãy dùng tab "Quét bằng AI" để đọc bản scan.',
  'too-large': 'File quá lớn (tối đa 20 MB).',
}

export function importErrorMessage(e: unknown): string {
  return e instanceof ImportError ? MESSAGES[e.code] : MESSAGES.corrupt
}

export async function extractFile(file: File): Promise<Line[]> {
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'doc') throw new ImportError('legacy-doc')
  if (ext !== 'docx' && ext !== 'pdf') throw new ImportError('unsupported-type')
  if (file.size > MAX_FILE_BYTES) throw new ImportError('too-large')
  const data = await file.arrayBuffer()
  let lines: Line[]
  try {
    lines = ext === 'docx' ? await extractDocx(data) : await extractPdf(data)
  } catch {
    throw new ImportError('corrupt')
  }
  if (!lines.some((l) => l.spans.some((s) => s.text.trim()))) throw new ImportError(ext === 'pdf' ? 'no-text' : 'corrupt')
  return lines
}
