import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const DEMO_ANSWERS = [1, 1, 2, 0, 3, 1, 2, 0, 1, 2]
export const KANJI = 'Bài 1. hán tự 人 (Nhân - Người).docx'

export function demo(name: string): ArrayBuffer {
  const b = readFileSync(join(__dirname, '..', 'data_demo', name))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}
