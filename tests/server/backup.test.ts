// @vitest-environment node
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { startTestServer, type TestServer } from './helpers'

let srv: TestServer
beforeAll(async () => { srv = await startTestServer() })
afterAll(async () => { await srv.close() })

let n = 0
async function user() {
  const a = srv.agent()
  expect((await a.post('/api/auth/register').send({ username: `back${++n}`, displayName: 'U', password: 'matkhau1' })).status).toBe(200)
  return a
}

async function seed(a: Awaited<ReturnType<typeof user>>, name = 'Bộ A') {
  const deck = (await a.post('/api/decks').send({ name, type: 'mcq', sourceFileName: null, questions: [{ text: 'q', options: ['a', 'b'], correctIndex: 1, warnings: [] }] })).body.deck
  const [q] = (await a.get(`/api/decks/${deck.id}/items`)).body.questions
  await a.post('/api/attempts').send({ deckId: deck.id, date: 3, score: 0, total: 1, wrongQuestionIds: [q.id] })
  return deck
}

test('export contains only own rows in BackupFile format', async () => {
  const a = await user()
  const b = await user()
  await seed(a)
  await seed(b, 'Bộ B')
  const r = await a.get('/api/backup')
  expect(r.body).toMatchObject({ app: 'QuizzFree', version: 1 })
  expect(r.body.decks.map((d: { name: string }) => d.name)).toEqual(['Bộ A'])
  expect(r.body.questions).toHaveLength(1)
  expect(r.body.attempts).toHaveLength(1)
  expect(JSON.stringify(r.body)).not.toMatch(/userId/)
})

test('replace into another account round-trips content with new ids, remapped references', async () => {
  const a = await user()
  await seed(a)
  const file = (await a.get('/api/backup')).body
  const b = await user()
  await seed(b, 'cũ của B')
  const r = await b.post('/api/backup?mode=replace').send(file)
  expect(r.body).toEqual({ decks: 1 })
  const got = (await b.get('/api/backup')).body
  expect(got.decks.map((d: { name: string }) => d.name)).toEqual(['Bộ A'])
  expect(got.decks[0].id).not.toBe(file.decks[0].id)
  expect(got.questions[0].deckId).toBe(got.decks[0].id)
  expect(got.attempts[0].wrongQuestionIds).toEqual([got.questions[0].id])
  // A untouched
  expect((await a.get('/api/backup')).body.decks[0].id).toBe(file.decks[0].id)
})

test('merge adds the restore suffix and empties wrongQuestionIds', async () => {
  const a = await user()
  await seed(a)
  const file = (await a.get('/api/backup')).body
  expect((await a.post('/api/backup?mode=merge').send(file)).body).toEqual({ decks: 1 })
  const got = (await a.get('/api/backup')).body
  expect(got.decks.map((d: { name: string }) => d.name).sort()).toEqual(['Bộ A', 'Bộ A (khôi phục)'])
  const restored = got.decks.find((d: { name: string }) => d.name.endsWith('(khôi phục)'))
  expect(got.attempts.find((x: { deckId: string }) => x.deckId === restored.id).wrongQuestionIds).toEqual([])
})

test('malformed file → 400 and nothing written', async () => {
  const a = await user()
  await seed(a)
  const file = (await a.get('/api/backup')).body
  const bad = { ...file, questions: [{ ...file.questions[0], options: 'oops' }] }
  const r = await a.post('/api/backup?mode=replace').send(bad)
  expect(r.status).toBe(400)
  expect(r.body.error.message).toBe('File sao lưu không hợp lệ')
  expect((await a.get('/api/backup')).body.decks).toHaveLength(1)
  expect((await a.post('/api/backup?mode=replace').send({ app: 'Other' })).status).toBe(400)
  expect((await a.post('/api/backup?mode=wipe').send(file)).status).toBe(400)
})

test('replace: if writing the new data fails, the old data is kept', async () => {
  const a = await user()
  await seed(a, 'Cũ')
  const file = (await a.get('/api/backup')).body
  file.decks[0].name = 'Mới'
  const spy = vi.spyOn(srv.col.questions, 'insertMany').mockRejectedValueOnce(new Error('atlas down'))
  try {
    expect((await a.post('/api/backup?mode=replace').send(file)).status).toBe(500)
  } finally { spy.mockRestore() }
  const after = (await a.get('/api/backup')).body
  expect(after.decks.map((d: { name: string }) => d.name)).toEqual(['Cũ'])
  expect(after.questions).toHaveLength(1)
  expect(after.attempts).toHaveLength(1)
})

test('a backup over 5 MB can be restored', async () => {
  const a = await user()
  const deckId = 'd1'
  const big = 'x'.repeat(2000)
  const file = {
    app: 'QuizzFree', version: 1, exportedAt: 1,
    decks: [{ id: deckId, name: 'Lớn', type: 'flashcard', sourceFileName: null, createdAt: 1, updatedAt: 1 }],
    questions: [], attempts: [],
    cards: Array.from({ length: 3000 }, (_, i) => ({ id: 'c' + i, deckId, order: i, front: 'f' + i, back: big, known: false, warnings: [] })),
  }
  expect(JSON.stringify(file).length).toBeGreaterThan(5 * 1024 * 1024)
  const r = await a.post('/api/backup?mode=replace').send(file)
  expect(r.status).toBe(200)
})
