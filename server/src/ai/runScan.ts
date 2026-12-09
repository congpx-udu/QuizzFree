import type { ParsedCard, ParsedQuestion } from '../../../src/types'
import { chunkMarkup } from '../../../src/import/markup'
import type { Config } from '../config'
import { HttpError } from '../http'
import { sanitize } from './sanitize'
import { AiQuotaError, type AiScanner, type ScanMode, type ScanPart } from './types'

export const CHUNK_LINES = 400
/** At most 10 chunks per scan, so one scan cannot use up the project's daily Gemini requests. */
export const MAX_SCAN_LINES = 4000
const PARALLEL = 2
/** Each model attempt gets its own timeout; a hung primary still leaves the fallback a full window. */
const ATTEMPT_TIMEOUT_MS = 45_000

export interface ScanOutput { items: ParsedQuestion[] | ParsedCard[]; notices: string[]; usedFallback: boolean }

export async function runScan(
  scanner: AiScanner,
  input: { mode: ScanMode; prompt: string; part: ScanPart },
  config: Pick<Config, 'geminiModel' | 'geminiFallbackModel'>,
  signal: AbortSignal,
  opts: { attemptMs?: number } = {},
): Promise<ScanOutput> {
  const attemptMs = opts.attemptMs ?? ATTEMPT_TIMEOUT_MS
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
  const attempt = (part: ScanPart, model: string) =>
    scanner.scan({ mode: input.mode, prompt: input.prompt, part }, { model, signal: AbortSignal.any([signal, AbortSignal.timeout(attemptMs)]) })
  // Any primary failure (overload, quota, hang, unreadable answer) gets one try on the fallback model.
  const callOne = async (part: ScanPart) => {
    try {
      return await attempt(part, config.geminiModel)
    } catch (e) {
      if (signal.aborted) throw e
      console.warn(`[ai] ${config.geminiModel} failed (${describe(e)}), trying ${config.geminiFallbackModel}`)
      try {
        const r = await attempt(part, config.geminiFallbackModel)
        usedFallback = true
        return r
      } catch (e2) {
        if (!signal.aborted) console.error(`[ai] ${config.geminiFallbackModel} failed too (${describe(e2)})`)
        throw e2
      }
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

function describe(e: unknown): string {
  if (e instanceof AiQuotaError) return 'quota/overload'
  const err = e as { name?: string; status?: number; message?: string }
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return 'timeout'
  return [err?.name, err?.status, String(err?.message ?? e).slice(0, 160)].filter(Boolean).join(' ')
}
