// @vitest-environment node
import { expect, test } from 'vitest'
import { sanitize } from '../../server/src/ai/sanitize'
import { runScan } from '../../server/src/ai/runScan'
import { systemPrompt, userPrompt } from '../../server/src/ai/prompt'
import { AiQuotaError, type AiScanner } from '../../server/src/ai/types'
import { loadConfig } from '../../server/src/config'
import { HttpError } from '../../server/src/http'

const config = loadConfig({ MONGODB_URI: 'x', SESSION_SECRET: 'y', GEMINI_MODEL: 'main', GEMINI_FALLBACK_MODEL: 'lite' })

test('sanitize mcq: trims, caps options, invalid correctIndex → null + warning, drops empty items', () => {
  const r = sanitize('mcq', {
    questions: [
      { text: '  Thủ đô? ', options: [' Hà Nội ', '', 'Huế', 5], correctIndex: 7 },
      { text: 'Q2', options: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], correctIndex: 1 },
      { text: '', options: [] },
      'junk',
      { text: 'Q3', options: ['x', 'y'], correctIndex: 1.5 },
    ],
  })
  expect(r).toEqual([
    { text: 'Thủ đô?', options: ['Hà Nội', 'Huế'], correctIndex: null, warnings: ['no-answer'] },
    { text: 'Q2', options: ['a', 'b', 'c', 'd', 'e', 'f'], correctIndex: 1, warnings: [] },
    { text: 'Q3', options: ['x', 'y'], correctIndex: null, warnings: ['no-answer'] },
  ])
})

test('sanitize flashcards and garbage', () => {
  expect(sanitize('flashcard', { cards: [{ front: ' chó ', back: 'con chó' }, { front: '', back: '' }, { front: 'mèo', back: '' }] })).toEqual([
    { front: 'chó', back: 'con chó', warnings: [] },
    { front: 'mèo', back: '', warnings: ['empty-side'] },
  ])
  expect(sanitize('flashcard', null)).toEqual([])
  expect(sanitize('mcq', { questions: 'nope' })).toEqual([])
})

test('prompts: tag meanings and no-guess rule in system prompt; user text capped and delimited', () => {
  expect(systemPrompt('mcq')).toMatch(/\[u\]/)
  expect(systemPrompt('mcq')).toMatch(/null/)
  const u = userPrompt('x'.repeat(900))
  expect(u).toContain('x'.repeat(500))
  expect(u).not.toContain('x'.repeat(501))
  expect(userPrompt('')).not.toMatch(/YÊU CẦU/)
})

const ok = (items: unknown[]): AiScanner => ({ scan: async ({ mode }) => (mode === 'mcq' ? { questions: items } : { cards: items }) })

test('runScan: primary quota error → fallback model answers, usedFallback true', async () => {
  const models: string[] = []
  const scanner: AiScanner = {
    scan: async (_i, { model }) => {
      models.push(model)
      if (model === 'main') throw new AiQuotaError('429')
      return { cards: [{ front: 'a', back: 'b' }] }
    },
  }
  const r = await runScan(scanner, { mode: 'flashcard', prompt: '', part: { text: 'a - b' } }, config, new AbortController().signal)
  expect(models).toEqual(['main', 'lite'])
  expect(r.usedFallback).toBe(true)
  expect(r.items).toEqual([{ front: 'a', back: 'b', warnings: [] }])
})

test('runScan: chunks run in order; a failed chunk gives a notice with its line range and partial items', async () => {
  const text = Array.from({ length: 900 }, (_, i) => `w${i} - m${i}`).join('\n')
  let call = 0
  const scanner: AiScanner = {
    scan: async ({ part }) => {
      const first = 'text' in part ? part.text.split('\n')[0] : ''
      if (++call === 2) throw new Error('boom')
      return { cards: [{ front: first, back: 'x' }] }
    },
  }
  const r = await runScan(scanner, { mode: 'flashcard', prompt: '', part: { text } }, config, new AbortController().signal)
  expect(r.items.map((c) => (c as { front: string }).front)).toEqual(['w0 - m0', 'w800 - m800'])
  expect(r.notices).toEqual(['AI không đọc được đoạn dòng 401–800.'])
  expect(r.usedFallback).toBe(false)
})

test('runScan: everything fails → 502; nothing found → 502 with its own message', async () => {
  const bad: AiScanner = { scan: async () => { throw new Error('x') } }
  const e1 = await runScan(bad, { mode: 'mcq', prompt: '', part: { text: 'a' } }, config, new AbortController().signal).catch((e) => e)
  expect(e1).toBeInstanceOf(HttpError)
  expect(e1).toMatchObject({ status: 502, code: 'ai-failed', message: 'AI đang lỗi, thử lại sau.' })
  const e2 = await runScan(ok([]), { mode: 'mcq', prompt: '', part: { text: 'a' } }, config, new AbortController().signal).catch((e) => e)
  expect(e2).toMatchObject({ status: 502, message: 'AI không tìm thấy nội dung phù hợp.' })
})

test('runScan: file part is sent once, not chunked', async () => {
  let calls = 0
  const scanner: AiScanner = { scan: async () => { calls++; return { questions: [{ text: 'q', options: ['a', 'b'], correctIndex: 0 }] } } }
  const r = await runScan(scanner, { mode: 'mcq', prompt: 'p', part: { file: { mime: 'application/pdf', data: Buffer.from('x') } } }, config, new AbortController().signal)
  expect(calls).toBe(1)
  expect(r.items).toHaveLength(1)
})

test('runScan: aborted signal rejects', async () => {
  const ac = new AbortController()
  const scanner: AiScanner = {
    scan: (_i, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(signal.reason))),
  }
  const p = runScan(scanner, { mode: 'mcq', prompt: '', part: { text: 'a' } }, config, ac.signal)
  ac.abort()
  await expect(p).rejects.toBeTruthy()
})
