export type ScanMode = 'mcq' | 'flashcard'
export type ScanPart = { text: string } | { file: { mime: string; data: Buffer } }

export interface AiScanner {
  /** Returns the model's raw JSON (already parsed). */
  scan(input: { mode: ScanMode; prompt: string; part: ScanPart }, opts: { model: string; signal: AbortSignal }): Promise<unknown>
}

/** Gemini said 429/503: try the fallback model. */
export class AiQuotaError extends Error {}
