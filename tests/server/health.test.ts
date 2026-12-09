// @vitest-environment node
import { afterAll, beforeAll, expect, test } from 'vitest'
import { loadConfig } from '../../server/src/config'
import { vnDay } from '../../server/src/http'
import { startTestServer, type TestServer } from './helpers'

let srv: TestServer
beforeAll(async () => { srv = await startTestServer() })
afterAll(async () => { await srv.close() })

test('GET /api/health → ok', async () => {
  const r = await srv.agent().get('/api/health')
  expect(r.status).toBe(200)
  expect(r.body).toEqual({ ok: true })
})

test('loadConfig lists missing required vars', () => {
  expect(() => loadConfig({})).toThrow(/MONGODB_URI, SESSION_SECRET/)
})

test('vnDay uses UTC+7', () => {
  expect(vnDay(Date.UTC(2026, 0, 1, 17, 30))).toBe('2026-01-02')
  expect(vnDay(Date.UTC(2026, 0, 1, 16, 59))).toBe('2026-01-01')
})

test('unknown /api route → JSON 404', async () => {
  const r = await srv.agent().get('/api/nope')
  expect(r.status).toBe(404)
  expect(r.body.error.code).toBe('not-found')
})
