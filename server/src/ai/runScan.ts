import type { ParsedCard, ParsedQuestion } from '../../../src/types'
import { chunkMarkup } from '../../../src/import/markup'
import type { Config } from '../config'
import { HttpError } from '../http'
import { sanitize } from './sanitize'
import { AiQuotaError, type AiScanner, type ScanMode, type ScanPart } from './types'

export const CHUNK_LINES = 400
const PARALLEL = 2
const CHUNK_TIMEOUT_MS = 90_000

export interface ScanOutput { items: ParsedQuestion[] | ParsedCard[]; notices: string[]; usedFallback: boolean }

export async function runScan(
  scanner: AiScanner,
  input: { mode: ScanMode; prompt: string; part: ScanPart },
  config: Pick<Config, 'geminiModel' | 'geminiFallbackModel'>,
  signal: AbortSignal,
): Promise<ScanOutput> {
  const parts: { part: ScanPart; from: number; to: number }[] = []
  if ('text' in input.part) {
    let line = 1
    for (const text of chunkMarkup(input.part.text, input.mode, CHUNK_LINES)) {
      const n = text.split('\n').length
      parts.push({ part: { text }, from: line, to: line + n - 1 })
      line += n
    }
  } else {
    parts.push({ part: input.part, from: 0, to: 0 })
  }
  if (!parts.length) throw new HttpError(502, 'ai-empty', 'AI không tìm thấy nội dung phù hợp.')

  let usedFallback = false
  const callOne = async (part: ScanPart) => {
    const s = AbortSignal.any([signal, AbortSignal.timeout(CHUNK_TIMEOUT_MS)])
    const args = { mode: input.mode, prompt: input.prompt, part }
    try {
      return await scanner.scan(args, { model: config.geminiModel, signal: s })
    } catch (e) {
      if (!(e instanceof AiQuotaError) || signal.aborted) throw e
      usedFallback = true
      return scanner.scan(args, { model: config.geminiFallbackModel, signal: s })
    }
  }

  const results: ({ ok: true; items: (ParsedQuestion | ParsedCard)[] } | { ok: false })[] = new Array(parts.length)
  let next = 0
  const worker = async () => {
    while (next < parts.length) {
      const i = next++
      try {
        results[i] = { ok: true, items: sanitize(input.mode, await callOne(parts[i].part)) }
      } catch {
        if (signal.aborted) throw signal.reason ?? new Error('aborted')
        results[i] = { ok: false }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, parts.length) }, worker))
  if (signal.aborted) throw signal.reason ?? new Error('aborted')

  const items = results.flatMap((r) => (r.ok ? r.items : []))
  const failed = parts.filter((_, i) => !results[i].ok)
  if (!items.length) {
    throw failed.length
      ? new HttpError(502, 'ai-failed', 'AI đang lỗi, thử lại sau.')
      : new HttpError(502, 'ai-empty', 'AI không tìm thấy nội dung phù hợp.')
  }
  const notices = failed.filter((p) => p.from > 0).map((p) => `AI không đọc được đoạn dòng ${p.from}–${p.to}.`)
  return { items: items as ParsedQuestion[] | ParsedCard[], notices, usedFallback }
}
