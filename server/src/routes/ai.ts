import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { Router, type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import multer from 'multer'
import { PDFDocument } from 'pdf-lib'
import type { AppDeps } from '../app'
import { HttpError, nextVnMidnight, vnDay } from '../http'
import { requireUser } from '../auth'
import { refund, reserve, usedToday } from '../ai/quota'
import { MAX_SCAN_LINES, runScan } from '../ai/runScan'
import type { ScanMode, ScanPart } from '../ai/types'

const MAX_FILE = 15 * 1024 * 1024
const MAX_PAGES = 30
const TICKET_MS = 5 * 60_000
const FILE_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])

interface Ticket { jti: string; userId: string; exp: number }

const mac = (body: string, secret: string) => createHmac('sha256', 'ticket:' + secret).update(body).digest('base64url')

export function signTicket(t: Ticket, secret: string): string {
  const body = Buffer.from(JSON.stringify(t)).toString('base64url')
  return `${body}.${mac(body, secret)}`
}

function verifyTicket(token: string | undefined, secret: string): Ticket | null {
  if (!token) return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const a = Buffer.from(mac(body, secret)), b = Buffer.from(sig)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const t = JSON.parse(Buffer.from(body, 'base64url').toString()) as Ticket
    return typeof t.jti === 'string' && typeof t.userId === 'string' && typeof t.exp === 'number' && t.exp > Date.now() ? t : null
  } catch {
    return null
  }
}

const badTicket = () => new HttpError(401, 'bad-ticket', 'Phiên quét đã hết hạn, hãy thử lại.')

export function aiRoutes({ col, config, ai }: AppDeps): Router {
  const r = Router()
  const auth = requireUser(col, config)

  r.get('/quota', auth, async (_req, res) => {
    res.json({ used: await usedToday(col.aiUsage, res.locals.userId, vnDay()), limit: config.userDailyLimit, resetsAt: nextVnMidnight() })
  })

  r.post('/ticket', auth, async (_req, res) => {
    const t: Ticket = { jti: randomUUID(), userId: res.locals.userId, exp: Date.now() + TICKET_MS }
    await col.aiTickets.insertOne({ _id: t.jti, userId: t.userId, expiresAt: new Date(t.exp) })
    res.json({ ticket: signTicket(t, config.sessionSecret), scanUrl: (config.publicApiUrl || '') + '/api/ai/scan' })
  })

  // Uploads come straight from the browser to this server (not through the Vercel proxy).
  const scanCors = cors({
    origin: (origin, cb) => cb(null, origin === config.frontendOrigin ? origin : false),
    methods: ['POST'],
    allowedHeaders: ['X-Scan-Ticket'],
    maxAge: 600,
  })
  r.options('/scan', scanCors)

  const consumeTicket = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const t = verifyTicket(req.get('X-Scan-Ticket'), config.sessionSecret)
      if (!t) throw badTicket()
      const del = await col.aiTickets.deleteOne({ _id: t.jti, userId: t.userId })
      if (del.deletedCount !== 1) throw badTicket()
      res.locals.userId = t.userId
      next()
    } catch (e) { next(e) }
  }

  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE, files: 1, fields: 10, fieldSize: 6 * 1024 * 1024 } }).single('file')
  const parseUpload = (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') return next(new HttpError(413, 'file-too-large', 'File quá lớn (tối đa 15 MB).'))
      if (err) return next(new HttpError(400, 'invalid-input', 'Dữ liệu gửi lên không hợp lệ.'))
      next()
    })
  }

  r.post('/scan', scanCors, consumeTicket, parseUpload, async (req, res) => {
    const userId: string = res.locals.userId
    const mode = req.body?.mode as ScanMode
    if (mode !== 'mcq' && mode !== 'flashcard') throw new HttpError(400, 'invalid-input', 'Chế độ quét không hợp lệ.')
    const prompt = String(req.body?.prompt ?? '').slice(0, 500)

    let part: ScanPart
    if (req.file) {
      if (!FILE_TYPES.has(req.file.mimetype)) throw new HttpError(400, 'unsupported-type', 'Chỉ quét được PDF hoặc ảnh (PNG, JPG, WEBP).')
      if (req.file.mimetype === 'application/pdf') {
        let pages: number
        try {
          pages = (await PDFDocument.load(req.file.buffer, { ignoreEncryption: true, updateMetadata: false })).getPageCount()
        } catch {
          throw new HttpError(400, 'corrupt', 'File PDF bị lỗi, không đọc được.')
        }
        if (pages > MAX_PAGES) throw new HttpError(400, 'too-many-pages', `File quá ${MAX_PAGES} trang, hãy tách nhỏ rồi quét.`)
      }
      part = { file: { mime: req.file.mimetype, data: req.file.buffer } }
    } else {
      const text = String(req.body?.text ?? '')
      if (!text.trim()) throw new HttpError(400, 'invalid-input', 'Không có nội dung để quét.')
      if (text.split('\n').length > MAX_SCAN_LINES) throw new HttpError(400, 'too-long', `File quá dài (tối đa ${MAX_SCAN_LINES} dòng), hãy tách nhỏ rồi quét.`)
      part = { text }
    }

    // Watch for the client leaving from here on, including while the slot is being reserved.
    const ac = new AbortController()
    const onClose = () => { if (!res.writableEnded) ac.abort(new Error('client closed')) }
    res.on('close', onClose)
    const day = vnDay()
    const slot = await reserve(col.aiUsage, userId, day, config.userDailyLimit, config.globalDailyLimit)
    if (!slot.ok) {
      throw slot.reason === 'user-limit'
        ? new HttpError(429, 'ai-limit', `Bạn đã dùng hết ${config.userDailyLimit} lượt quét hôm nay.`)
        : new HttpError(429, 'ai-global-limit', 'AI đã hết lượt chung hôm nay, thử lại ngày mai.')
    }
    try {
      if (ac.signal.aborted) throw ac.signal.reason
      const out = await runScan(ai, { mode, prompt, part }, config, ac.signal)
      const quota = { used: slot.used, limit: config.userDailyLimit, resetsAt: nextVnMidnight() }
      res.json({ [mode === 'mcq' ? 'questions' : 'cards']: out.items, notices: out.notices, usedFallback: out.usedFallback, quota })
    } catch (e) {
      await refund(col.aiUsage, userId, day)
      if (ac.signal.aborted) return
      throw e instanceof HttpError ? e : new HttpError(502, 'ai-failed', 'AI đang lỗi, thử lại sau.')
    } finally {
      res.off('close', onClose)
    }
  })

  return r
}
