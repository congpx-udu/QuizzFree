// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import supertest from 'supertest'
import { startTestServer, type TestServer } from './helpers'
import type { AiScanner } from '../../server/src/ai/types'
import { signTicket } from '../../server/src/routes/ai'

/** Scriptable fake scanner. */
const fake = {
  delayMs: 0,
  fail: false,
  waitForAbort: false,
  sawAbort: false,
  calls: 0,
  reset() { Object.assign(this, { delayMs: 0, fail: false, waitForAbort: false, sawAbort: false, calls: 0 }) },
}
const scanner: AiScanner = {
  scan: async ({ mode }, { signal }) => {
    fake.calls++
    if (fake.waitForAbort) {
      await new Promise((_, rej) => signal.addEventListener('abort', () => { fake.sawAbort = true; rej(new Error('aborted')) }))
    }
    if (fake.delayMs) await new Promise((r) => setTimeout(r, fake.delayMs))
    if (fake.fail) throw new Error('gemini down')
    return mode === 'mcq'
      ? { questions: [{ text: 'Thủ đô?', options: ['Hà Nội', 'Huế'], correctIndex: 0 }] }
      : { cards: [{ front: 'chó', back: 'con chó' }] }
  },
}

let srv: TestServer
beforeAll(async () => { srv = await startTestServer({ ai: scanner, config: { frontendOrigin: 'https://quizzfree.example' } }) })
afterAll(async () => { await srv.close() })
beforeEach(() => { fake.reset() })

let n = 0
async function user() {
  const a = srv.agent()
  const r = await a.post('/api/auth/register').send({ username: `ai${++n}`, displayName: 'U', password: 'matkhau1' })
  return { a, id: r.body.user.id as string }
}

type Agent = Awaited<ReturnType<typeof user>>['a']
async function scan(a: Agent, opts: { mode?: string; text?: string; file?: { data: Buffer; name: string; type: string } } = {}) {
  const t = await a.post('/api/ai/ticket')
  expect(t.status).toBe(200)
  expect(t.body.scanUrl).toBe('/api/ai/scan')
  let req = supertest(srv.app).post('/api/ai/scan').set('X-Scan-Ticket', t.body.ticket).field('mode', opts.mode ?? 'mcq').field('prompt', 'đáp án in đậm')
  if (opts.file) req = req.attach('file', opts.file.data, { filename: opts.file.name, contentType: opts.file.type })
  else req = req.field('text', opts.text ?? 'Câu 1: Thủ đô?\nA. [b]Hà Nội[/b]\nB. Huế')
  return req
}
const quota = async (a: Agent) => (await a.get('/api/ai/quota')).body

test('scan returns sanitised items and the new quota; quota endpoint counts', async () => {
  const { a } = await user()
  expect(await quota(a)).toMatchObject({ used: 0, limit: 5 })
  const r = await scan(a)
  expect(r.status).toBe(200)
  expect(r.body).toMatchObject({
    questions: [{ text: 'Thủ đô?', options: ['Hà Nội', 'Huế'], correctIndex: 0, warnings: [] }],
    notices: [], usedFallback: false, quota: { used: 1, limit: 5 },
  })
  const fc = await scan(a, { mode: 'flashcard', text: 'chó - con chó' })
  expect(fc.body.cards).toEqual([{ front: 'chó', back: 'con chó', warnings: [] }])
  const q = await quota(a)
  expect(q.used).toBe(2)
  expect(q.resetsAt).toBeGreaterThan(Date.now())
})

test('6th scan of the day → 429 ai-limit', async () => {
  const { a } = await user()
  for (let i = 0; i < 5; i++) expect((await scan(a)).status).toBe(200)
  const r = await scan(a)
  expect(r.status).toBe(429)
  expect(r.body.error).toEqual({ code: 'ai-limit', message: 'Bạn đã dùng hết 5 lượt quét hôm nay.' })
  expect(fake.calls).toBe(5)
})

test('6 concurrent scans → exactly 5 succeed', async () => {
  const { a } = await user()
  fake.delayMs = 100
  const rs = await Promise.all(Array.from({ length: 6 }, () => scan(a)))
  expect(rs.filter((r) => r.status === 200)).toHaveLength(5)
  expect(rs.filter((r) => r.status === 429)).toHaveLength(1)
  expect((await quota(a)).used).toBe(5)
})

test('global cap reached → 429 ai-global-limit and the user keeps the slot', async () => {
  const saved = srv.config.globalDailyLimit
  await srv.col.aiUsage.deleteMany({ userId: '__global__' })
  srv.config.globalDailyLimit = 2
  try {
    const u1 = await user()
    const u2 = await user()
    expect((await scan(u1.a)).status).toBe(200)
    expect((await scan(u2.a)).status).toBe(200)
    const r = await scan(u2.a)
    expect(r.status).toBe(429)
    expect(r.body.error).toEqual({ code: 'ai-global-limit', message: 'AI đã hết lượt chung hôm nay, thử lại ngày mai.' })
    expect((await quota(u2.a)).used).toBe(1)
  } finally {
    srv.config.globalDailyLimit = saved
    await srv.col.aiUsage.deleteMany({ userId: '__global__' })
  }
})

test('AI failure → 502 and the slot is refunded', async () => {
  const { a } = await user()
  fake.fail = true
  const r = await scan(a)
  expect(r.status).toBe(502)
  expect(r.body.error.code).toBe('ai-failed')
  expect((await quota(a)).used).toBe(0)
})

test('tickets: required, one-time, expiring, and carry the user', async () => {
  const { a, id } = await user()
  const noTicket = await supertest(srv.app).post('/api/ai/scan').field('mode', 'mcq').field('prompt', '').field('text', 'x')
  expect(noTicket.status).toBe(401)
  expect(noTicket.body.error).toEqual({ code: 'bad-ticket', message: 'Phiên quét đã hết hạn, hãy thử lại.' })

  const t = (await a.post('/api/ai/ticket')).body.ticket
  const use = () => supertest(srv.app).post('/api/ai/scan').set('X-Scan-Ticket', t).field('mode', 'mcq').field('prompt', '').field('text', 'Câu 1: a\nA. x\nB. y')
  expect((await use()).status).toBe(200)
  expect((await use()).status).toBe(401)

  const old = signTicket({ jti: 'old', userId: id, exp: Date.now() - 1000 }, srv.config.sessionSecret)
  await srv.col.aiTickets.insertOne({ _id: 'old', userId: id, expiresAt: new Date(Date.now() + 60_000) })
  expect((await supertest(srv.app).post('/api/ai/scan').set('X-Scan-Ticket', old).field('mode', 'mcq').field('prompt', '').field('text', 'x')).status).toBe(401)

  const forged = signTicket({ jti: 'x', userId: id, exp: Date.now() + 60_000 }, 'wrong-secret')
  expect((await supertest(srv.app).post('/api/ai/scan').set('X-Scan-Ticket', forged).field('mode', 'mcq').field('prompt', '').field('text', 'x')).status).toBe(401)

  expect((await srv.agent().post('/api/ai/ticket')).status).toBe(401)
})

test('bad uploads → 4xx with message and no slot used', async () => {
  const { a } = await user()
  const big = await scan(a, { file: { data: Buffer.alloc(16 * 1024 * 1024, 1), name: 'big.pdf', type: 'application/pdf' } })
  expect(big.status).toBe(413)
  expect(big.body.error).toEqual({ code: 'file-too-large', message: 'File quá lớn (tối đa 15 MB).' })
  const exe = await scan(a, { file: { data: Buffer.from('MZ'), name: 'x.exe', type: 'application/x-msdownload' } })
  expect(exe.status).toBe(400)
  expect(exe.body.error.code).toBe('unsupported-type')
  const doc = await PDFDocument.create()
  for (let i = 0; i < 31; i++) doc.addPage()
  const pdf = Buffer.from(await doc.save())
  const long = await scan(a, { file: { data: pdf, name: 'long.pdf', type: 'application/pdf' } })
  expect(long.status).toBe(400)
  expect(long.body.error).toEqual({ code: 'too-many-pages', message: 'File quá 30 trang, hãy tách nhỏ rồi quét.' })
  expect((await scan(a, { mode: 'essay' })).status).toBe(400)
  expect((await scan(a, { text: '   ' })).status).toBe(400)
  expect((await quota(a)).used).toBe(0)
  expect(fake.calls).toBe(0)
})

test('an image or short PDF is sent as a file', async () => {
  const { a } = await user()
  const doc = await PDFDocument.create()
  doc.addPage()
  const r = await scan(a, { file: { data: Buffer.from(await doc.save()), name: 'scan.pdf', type: 'application/pdf' } })
  expect(r.status).toBe(200)
  const img = await scan(a, { file: { data: Buffer.from([0x89, 0x50, 0x4e, 0x47]), name: 'de.png', type: 'image/png' } })
  expect(img.status).toBe(200)
})

test('CORS: preflight allowed only from FRONTEND_ORIGIN', async () => {
  const pre = (origin: string) => supertest(srv.app).options('/api/ai/scan').set('Origin', origin)
    .set('Access-Control-Request-Method', 'POST').set('Access-Control-Request-Headers', 'x-scan-ticket')
  const ok = await pre('https://quizzfree.example')
  expect(ok.headers['access-control-allow-origin']).toBe('https://quizzfree.example')
  expect(String(ok.headers['access-control-allow-headers']).toLowerCase()).toContain('x-scan-ticket')
  const bad = await pre('https://evil.example')
  expect(bad.headers['access-control-allow-origin']).toBeUndefined()
})

test('client cancels mid-scan → Gemini call aborted and slot refunded', async () => {
  const { a } = await user()
  fake.waitForAbort = true
  const t = (await a.post('/api/ai/ticket')).body.ticket
  const form = new FormData()
  form.set('mode', 'mcq'); form.set('prompt', ''); form.set('text', 'Câu 1: a\nA. x\nB. y')
  const ac = new AbortController()
  const p = fetch(srv.url + '/api/ai/scan', { method: 'POST', body: form, headers: { 'X-Scan-Ticket': t }, signal: ac.signal }).catch(() => null)
  for (let i = 0; i < 100 && fake.calls === 0; i++) await new Promise((r) => setTimeout(r, 20))
  expect((await quota(a)).used).toBe(1)
  ac.abort()
  await p
  for (let i = 0; i < 100 && !fake.sawAbort; i++) await new Promise((r) => setTimeout(r, 20))
  expect(fake.sawAbort).toBe(true)
  for (let i = 0; i < 50 && (await quota(a)).used !== 0; i++) await new Promise((r) => setTimeout(r, 20))
  expect((await quota(a)).used).toBe(0)
})

test('text longer than the scan cap → 400 too-long, no slot, no AI call', async () => {
  const { a } = await user()
  const text = Array.from({ length: 4001 }, (_, i) => `từ${i} - nghĩa${i}`).join('\n')
  const r = await scan(a, { mode: 'flashcard', text })
  expect(r.status).toBe(400)
  expect(r.body.error).toEqual({ code: 'too-long', message: 'File quá dài (tối đa 4000 dòng), hãy tách nhỏ rồi quét.' })
  expect(fake.calls).toBe(0)
  expect((await quota(a)).used).toBe(0)
  expect((await scan(a, { mode: 'flashcard', text: Array.from({ length: 4000 }, (_, i) => `t${i} - n`).join('\n') })).status).toBe(200)
})
