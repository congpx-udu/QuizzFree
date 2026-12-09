// @vitest-environment node
import { afterAll, beforeAll, expect, test } from 'vitest'
import { startTestServer, type TestServer } from './helpers'
import { loadConfig } from '../../server/src/config'

let srv: TestServer
beforeAll(async () => { srv = await startTestServer({ config: { trustProxy: 2, registerPerIpDaily: 1 } }) })
afterAll(async () => { await srv.close() })

test('TRUST_PROXY env is read (default 1)', () => {
  expect(loadConfig({ MONGODB_URI: 'x', SESSION_SECRET: 'y' }).trustProxy).toBe(1)
  expect(loadConfig({ MONGODB_URI: 'x', SESSION_SECRET: 'y', TRUST_PROXY: '2' }).trustProxy).toBe(2)
})

test('behind Vercel + Render (2 hops) the signup limit counts the browser IP, not the proxy', async () => {
  const reg = (u: string, client: string) => srv.agent().post('/api/auth/register')
    .set('X-Forwarded-For', `${client}, 76.76.21.21`).send({ username: u, displayName: 'U', password: 'matkhau1' })
  expect((await reg('ipuser1', '1.1.1.1')).status).toBe(200)
  expect((await reg('ipuser2', '2.2.2.2')).status).toBe(200)
  expect((await reg('ipuser3', '1.1.1.1')).status).toBe(429)
})
