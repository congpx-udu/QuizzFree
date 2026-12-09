import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

export const notFound = () => new HttpError(404, 'not-found', 'Không tìm thấy.')

/** Calendar day in Vietnam time (UTC+7), YYYY-MM-DD. */
export function vnDay(now = Date.now()): string {
  return new Date(now + 7 * 3600_000).toISOString().slice(0, 10)
}

/** Start of the next Vietnam day, in ms. */
export function nextVnMidnight(now = Date.now()): number {
  const d = new Date(now + 7 * 3600_000)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - 7 * 3600_000
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: { code: err.code, message: err.message } })
  if (err instanceof ZodError) return void res.status(400).json({ error: { code: 'invalid-input', message: 'Dữ liệu gửi lên không hợp lệ.' } })
  if (err?.type === 'entity.too.large') return void res.status(413).json({ error: { code: 'too-large', message: 'Dữ liệu quá lớn.' } })
  if (err?.type === 'entity.parse.failed') return void res.status(400).json({ error: { code: 'invalid-input', message: 'Dữ liệu gửi lên không hợp lệ.' } })
  console.error(err)
  res.status(500).json({ error: { code: 'server-error', message: 'Lỗi máy chủ, thử lại sau.' } })
}
