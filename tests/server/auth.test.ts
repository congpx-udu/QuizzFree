// @vitest-environment node
import { afterAll, beforeAll, expect, test } from 'vitest'
import { startTestServer, type TestServer } from './helpers'
import { signSession, verifySession } from '../../server/src/auth'

let srv: TestServer
beforeAll(async () => { srv = await startTestServer({ config: { registerPerIpDaily: 3 } }) })
afterAll(async () => { await srv.close() })

let ip = 0
const fresh = () => ({ 'X-Forwarded-For': `10.0.0.${++ip}` })
const reg = (a: ReturnType<TestServer['agent']>, username: string, password = 'matkhau1') =>
  a.post('/api/auth/register').set(fresh()).send({ username, displayName: 'Tên ' + username, password })

test('register sets a 30-day httpOnly Lax session cookie and returns the user', async () => {
  const a = srv.agent()
  const r = await reg(a, 'Alice')
  expect(r.status).toBe(200)
  expect(r.body.user).toMatchObject({ username: 'alice', displayName: 'Tên Alice', onboarded: false })
  expect(r.body.user.passwordHash).toBeUndefined()
  const cookie = String(r.headers['set-cookie'])
  expect(cookie).toMatch(/qf_session=/)
  expect(cookie).toMatch(/HttpOnly/i)
  expect(cookie).toMatch(/SameSite=Lax/i)
  expect(cookie).toMatch(/Max-Age=2592000/)
  const me = await a.get('/api/auth/me')
  expect(me.status).toBe(200)
  expect(me.body.user.username).toBe('alice')
  const stored = await srv.col.users.findOne({ username: 'alice' })
  expect(stored!.passwordHash).not.toBe('matkhau1')
  expect(JSON.stringify(me.body)).not.toMatch(/passwordHash/)
})

test('me without cookie → 401 with message', async () => {
  const r = await srv.agent().get('/api/auth/me')
  expect(r.status).toBe(401)
  expect(r.body.error).toEqual({ code: 'unauthorized', message: 'Phiên đăng nhập đã hết, hãy đăng nhập lại.' })
})

test('duplicate username (case-insensitive) → 409; invalid input → 400', async () => {
  await reg(srv.agent(), 'bob')
  const dup = await reg(srv.agent(), 'BOB')
  expect(dup.status).toBe(409)
  expect(dup.body.error.code).toBe('username-taken')
  expect((await reg(srv.agent(), 'a b')).body.error.code).toBe('invalid-username')
  expect((await reg(srv.agent(), 'carol', '123')).body.error.code).toBe('weak-password')
  const noName = await srv.agent().post('/api/auth/register').set(fresh()).send({ username: 'dave', displayName: '  ', password: 'matkhau1' })
  expect(noName.status).toBe(400)
})

test('login works, wrong password → 401, 11th failure → 429', async () => {
  await reg(srv.agent(), 'erin')
  const a = srv.agent()
  expect((await a.post('/api/auth/login').send({ username: 'ERIN', password: 'matkhau1' })).status).toBe(200)
  expect((await a.get('/api/auth/me')).status).toBe(200)
  for (let i = 0; i < 10; i++) {
    const r = await srv.agent().post('/api/auth/login').send({ username: 'erin', password: 'sai' })
    expect(r.status).toBe(401)
    expect(r.body.error.code).toBe('wrong-credentials')
  }
  const r = await srv.agent().post('/api/auth/login').send({ username: 'erin', password: 'matkhau1' })
  expect(r.status).toBe(429)
  expect(r.body.error.code).toBe('too-many-attempts')
})

test('4th registration from one IP on the same day → 429', async () => {
  const h = { 'X-Forwarded-For': '10.9.9.9' }
  for (const u of ['ip1', 'ip2', 'ip3']) {
    expect((await srv.agent().post('/api/auth/register').set(h).send({ username: u, displayName: u, password: 'matkhau1' })).status).toBe(200)
  }
  const r = await srv.agent().post('/api/auth/register').set(h).send({ username: 'ip4', displayName: 'ip4', password: 'matkhau1' })
  expect(r.status).toBe(429)
  expect(r.body.error.code).toBe('too-many-accounts')
})

test('logout clears the session; onboarded flips the flag', async () => {
  const a = srv.agent()
  await reg(a, 'frank')
  const ob = await a.post('/api/auth/onboarded')
  expect(ob.body.user.onboarded).toBe(true)
  expect((await a.get('/api/auth/me')).body.user.onboarded).toBe(true)
  const out = await a.post('/api/auth/logout')
  expect(out.body).toEqual({ ok: true })
  expect((await a.get('/api/auth/me')).status).toBe(401)
})

test('tampered or expired session token is rejected', async () => {
  const t = signSession('u1', 'secret', 1000)
  expect(verifySession(t, 'secret', 2000)).toBe('u1')
  expect(verifySession(t, 'other', 2000)).toBeNull()
  expect(verifySession(t.slice(0, -2) + 'xx', 'secret', 2000)).toBeNull()
  expect(verifySession(t, 'secret', 1000 + 31 * 86400_000)).toBeNull()
  const r = await srv.agent().get('/api/auth/me').set('Cookie', 'qf_session=' + t.replace('u1', 'u2'))
  expect(r.status).toBe(401)
})
