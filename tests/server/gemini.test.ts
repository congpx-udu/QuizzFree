// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest'
import { createGeminiScanner } from '../../server/src/ai/gemini'
import { AiQuotaError } from '../../server/src/ai/types'

afterEach(() => { vi.unstubAllGlobals() })

function stubFetch(status: number, body: unknown) {
  const calls: { url: string; body: unknown }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null })
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  }))
  return calls
}

test('sends system prompt, JSON schema and the user text; parses the JSON answer', async () => {
  const calls = stubFetch(200, { candidates: [{ content: { role: 'model', parts: [{ text: '{"cards":[{"front":"a","back":"b"}]}' }] } }] })
  const s = createGeminiScanner('test-key')
  const r = await s.scan({ mode: 'flashcard', prompt: 'bỏ ví dụ', part: { text: 'a - b' } }, { model: 'gemini-x', signal: new AbortController().signal })
  expect(r).toEqual({ cards: [{ front: 'a', back: 'b' }] })
  expect(calls[0].url).toContain('gemini-x')
  const sent = JSON.stringify(calls[0].body)
  expect(sent).toContain('application/json')
  expect(sent).toContain('bỏ ví dụ')
  expect(sent).toContain('a - b')
  expect(sent).toMatch(/front/)
})

test('file parts are sent inline as base64', async () => {
  const calls = stubFetch(200, { candidates: [{ content: { parts: [{ text: '{"questions":[]}' }] } }] })
  await createGeminiScanner('k').scan(
    { mode: 'mcq', prompt: '', part: { file: { mime: 'application/pdf', data: Buffer.from('%PDF') } } },
    { model: 'm', signal: new AbortController().signal },
  )
  const sent = JSON.stringify(calls[0].body)
  expect(sent).toContain('application/pdf')
  expect(sent).toContain(Buffer.from('%PDF').toString('base64'))
})

test('429 / 503 become AiQuotaError; other errors pass through', async () => {
  stubFetch(429, { error: { code: 429, message: 'quota', status: 'RESOURCE_EXHAUSTED' } })
  const e = await createGeminiScanner('k').scan({ mode: 'mcq', prompt: '', part: { text: 'x' } }, { model: 'm', signal: new AbortController().signal }).catch((x) => x)
  expect(e).toBeInstanceOf(AiQuotaError)
  stubFetch(400, { error: { code: 400, message: 'bad', status: 'INVALID_ARGUMENT' } })
  const e2 = await createGeminiScanner('k').scan({ mode: 'mcq', prompt: '', part: { text: 'x' } }, { model: 'm', signal: new AbortController().signal }).catch((x) => x)
  expect(e2).not.toBeInstanceOf(AiQuotaError)
  expect(e2).toBeInstanceOf(Error)
})

test('non-JSON answer → error', async () => {
  stubFetch(200, { candidates: [{ content: { parts: [{ text: 'xin lỗi' }] } }] })
  await expect(createGeminiScanner('k').scan({ mode: 'mcq', prompt: '', part: { text: 'x' } }, { model: 'm', signal: new AbortController().signal })).rejects.toThrow()
})
