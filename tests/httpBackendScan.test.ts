import { expect, test } from 'vitest'
import { HttpBackend } from '../src/data/httpBackend'
import { ApiError, UNAUTHORIZED_EVENT } from '../src/data/backend'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

test('an expired scan ticket is a scan error, not a logout', async () => {
  const fetchImpl = (async (url: string) => String(url).endsWith('/ai/ticket')
    ? json(200, { ticket: 't', scanUrl: '/api/ai/scan' })
    : json(401, { error: { code: 'bad-ticket', message: 'Phiên quét đã hết hạn, hãy thử lại.' } })) as typeof fetch
  let loggedOut = false
  const on = () => { loggedOut = true }
  window.addEventListener(UNAUTHORIZED_EVENT, on)
  try {
    const e = await new HttpBackend('', fetchImpl).aiScan({ mode: 'mcq', prompt: '', text: 'x' }, new AbortController().signal).catch((x) => x)
    expect(e).toBeInstanceOf(ApiError)
    expect(e.message).toBe('Phiên quét đã hết hạn, hãy thử lại.')
    expect(loggedOut).toBe(false)
  } finally { window.removeEventListener(UNAUTHORIZED_EVENT, on) }
})
