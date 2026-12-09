// @vitest-environment node
import { afterAll, beforeAll } from 'vitest'
import { HttpBackend } from '../../src/data/httpBackend'
import { backendContract } from '../backendContract'
import { startTestServer, type TestServer } from './helpers'

let srv: TestServer
beforeAll(async () => { srv = await startTestServer() })
afterAll(async () => { await srv.close() })

/** fetch with its own cookie jar, like one browser. */
function browserFetch(): typeof fetch {
  const jar = new Map<string, string>()
  return async (input, init = {}) => {
    const headers = new Headers(init.headers)
    if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '))
    const res = await fetch(input, { ...init, headers })
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(';')
      const [k, v] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]
      const expired = attrs.some((a) => /expires=thu, 01 jan 1970/i.test(a.trim()) || /max-age=0/i.test(a.trim()))
      if (expired || !v) jar.delete(k)
      else jar.set(k, v)
    }
    return res
  }
}

backendContract('HttpBackend against the real server', async () => new HttpBackend(srv.url, browserFetch()))
