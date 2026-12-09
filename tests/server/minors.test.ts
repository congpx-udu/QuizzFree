// @vitest-environment node
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import supertest from 'supertest'
import { startTestServer, type TestServer } from './helpers'
import type { AiScanner } from '../../server/src/ai/types'
import { SESSION_MS } from '../../server/src/auth'

let calls = 0
const ai: AiScanner = { scan: async () => { calls++; return { cards: [{ front: 'a', back: 'b' }] } } }
let srv: TestServer
beforeAll(async () => { srv = await startTestServer({ ai, config: { registerPerIpDaily: 3 } }) })
afterAll(async () => { await srv.close() })

let n = 0, ip = 0
const fresh = () => ({ 'X-Forwarded-For': `10.9.0.${++ip}` })
async function user() {
  const a = srv.agent()
  const r = await a.post('/api/auth/register').set(fresh()).send({ username: `mi${++n}`, displayName: 'U', password: 'matkhau1' })
  expect(r.status).toBe(200)
  return { a, cookie: String(r.headers['set-cookie']).split(';')[0] }
}

test('a malformed session cookie is a 401, not a 500', async () => {
  const r = await supertest(srv.app).get('/api/auth/me').set('Cookie', 'qf_session=j%3A%7B%22a%22%3A1%7D')
  expect(r.status).toBe(401)
  const d = await supertest(srv.app).get('/api/decks').set('Cookie', 'qf_session=j%3A%7B%22a%22%3A1%7D')
  expect(d.status).toBe(401)
})

test('parallel signups from one IP stop exactly at the daily limit', async () => {
  const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => supertest(srv.app).post('/api/auth/register')
    .set('X-Forwarded-For', '10.8.8.8').send({ username: `par${i}`, displayName: 'U', password: 'matkhau1' })))
  expect(rs.filter((r) => r.status === 200)).toHaveLength(3)
  expect(rs.filter((r) => r.status === 429)).toHaveLength(3)
})

test('logout revokes the session: a copied cookie stops working', async () => {
  const { a, cookie } = await user()
  expect((await a.post('/api/auth/logout')).status).toBe(200)
  expect((await supertest(srv.app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401)
})

test('an active session is extended when it is past half its life', async () => {
  const { a } = await user()
  const s = (await srv.col.sessions.find({}).sort({ expiresAt: -1 }).limit(1).toArray())[0]
  await srv.col.sessions.updateOne({ _id: s._id }, { $set: { expiresAt: new Date(Date.now() + 3 * 86400_000) } })
  const r = await a.get('/api/auth/me')
  expect(r.status).toBe(200)
  expect(String(r.headers['set-cookie'])).toMatch(/qf_session=.*Max-Age=2592000/)
  const after = await srv.col.sessions.findOne({ _id: s._id })
  expect(after!.expiresAt.getTime()).toBeGreaterThan(Date.now() + SESSION_MS - 60_000)
  expect((await a.get('/api/auth/me')).status).toBe(200)
})

test('cards on an mcq deck (and questions on a flashcard deck) are rejected', async () => {
  const { a } = await user()
  const q = { text: 'q', options: ['a', 'b'], correctIndex: 0, warnings: [] }
  const c = { front: 'f', back: 'b', warnings: [] }
  expect((await a.post('/api/decks').send({ name: 'x', type: 'mcq', sourceFileName: null, cards: [c] })).status).toBe(400)
  expect((await a.post('/api/decks').send({ name: 'x', type: 'flashcard', sourceFileName: null, questions: [q] })).status).toBe(400)
  const fc = (await a.post('/api/decks').send({ name: 'x', type: 'flashcard', sourceFileName: null, cards: [c] })).body.deck
  const mc = (await a.post('/api/decks').send({ name: 'y', type: 'mcq', sourceFileName: null, questions: [q] })).body.deck
  expect((await a.put('/api/questions/q1').send({ ...q, id: 'q1', deckId: fc.id, order: 0 })).status).toBe(400)
  expect((await a.put('/api/cards/c1').send({ ...c, id: 'c1', deckId: mc.id, order: 0, known: false })).status).toBe(400)
})

test('client gone while the slot is being reserved → slot given back, no AI call', async () => {
  const { a } = await user()
  const t = (await a.post('/api/ai/ticket')).body.ticket
  const orig = srv.col.aiUsage.findOneAndUpdate.bind(srv.col.aiUsage)
  const spy = vi.spyOn(srv.col.aiUsage, 'findOneAndUpdate').mockImplementation((async (...args: Parameters<typeof orig>) => {
    await new Promise((r) => setTimeout(r, 300)); return orig(...args)
  }) as typeof orig)
  calls = 0
  try {
    const form = new FormData(); form.set('mode', 'flashcard'); form.set('prompt', ''); form.set('text', 'a - b')
    const ac = new AbortController()
    const p = fetch(srv.url + '/api/ai/scan', { method: 'POST', body: form, headers: { 'X-Scan-Ticket': t }, signal: ac.signal }).catch(() => null)
    await new Promise((r) => setTimeout(r, 150))
    ac.abort(); await p
    await new Promise((r) => setTimeout(r, 800))
  } finally { spy.mockRestore() }
  expect(calls).toBe(0)
  expect((await a.get('/api/ai/quota')).body.used).toBe(0)
})

test('a file over 15 MB gets the 413 message, not a dropped connection', async () => {
  const { a } = await user()
  const t = (await a.post('/api/ai/ticket')).body.ticket
  const form = new FormData(); form.set('mode', 'mcq'); form.set('prompt', '')
  form.set('file', new Blob([new Uint8Array(40 * 1024 * 1024)], { type: 'application/pdf' }), 'big.pdf')
  const r = await fetch(srv.url + '/api/ai/scan', { method: 'POST', body: form, headers: { 'X-Scan-Ticket': t } })
  expect(r.status).toBe(413)
  expect((await r.json()).error.code).toBe('file-too-large')
  const bad = new FormData(); bad.set('mode', 'mcq'); bad.set('prompt', '')
  bad.set('file', new Blob([new Uint8Array(10 * 1024 * 1024)], { type: 'application/pdf' }), 'a.pdf')
  const r2 = await fetch(srv.url + '/api/ai/scan', { method: 'POST', body: bad, headers: { 'X-Scan-Ticket': 'nope' } })
  expect(r2.status).toBe(401)
  expect((await r2.json()).error.code).toBe('bad-ticket')
})
