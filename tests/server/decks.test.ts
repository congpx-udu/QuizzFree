// @vitest-environment node
import { afterAll, beforeAll, expect, test } from 'vitest'
import { startTestServer, type TestServer } from './helpers'

let srv: TestServer
beforeAll(async () => { srv = await startTestServer() })
afterAll(async () => { await srv.close() })

let n = 0
async function user() {
  const a = srv.agent()
  const r = await a.post('/api/auth/register').send({ username: `user${++n}`, displayName: 'U', password: 'matkhau1' })
  expect(r.status).toBe(200)
  return a
}

const Q = (text: string, correctIndex: number | null = 0) => ({ text, options: ['a', 'b'], correctIndex, warnings: correctIndex === null ? ['no-answer'] : [] })

test('create, list with summary, get, rename, items', async () => {
  const a = await user()
  const c = await a.post('/api/decks').send({ name: '  ', type: 'mcq', sourceFileName: 'f.docx', questions: [Q('q1'), Q('q2', null)] })
  expect(c.status).toBe(200)
  const deck = c.body.deck
  expect(deck).toMatchObject({ name: 'Bộ mới', type: 'mcq', sourceFileName: 'f.docx' })
  expect(typeof deck.id).toBe('string')

  const items = (await a.get(`/api/decks/${deck.id}/items`)).body
  expect(items.cards).toEqual([])
  expect(items.questions.map((q: { text: string; order: number; deckId: string }) => [q.text, q.order, q.deckId])).toEqual([['q1', 0, deck.id], ['q2', 1, deck.id]])

  await a.post('/api/attempts').send({ deckId: deck.id, date: 1, score: 1, total: 2, wrongQuestionIds: [] })
  await a.post('/api/attempts').send({ deckId: deck.id, date: 5, score: 2, total: 2, wrongQuestionIds: [] })
  const list = (await a.get('/api/decks')).body.decks
  expect(list).toHaveLength(1)
  expect(list[0]).toMatchObject({ id: deck.id, itemCount: 2, knownCount: 0, unresolvedCount: 1, lastScore: { score: 2, total: 2 } })

  expect((await a.patch(`/api/decks/${deck.id}`).send({ name: 'Mới' })).body.deck.name).toBe('Mới')
  expect((await a.patch(`/api/decks/${deck.id}`).send({ name: ' ' })).body.deck.name).toBe('Mới')
  expect((await a.get(`/api/decks/${deck.id}`)).body.deck.name).toBe('Mới')
})

test('cards: create unknown, upsert, known flag, delete', async () => {
  const a = await user()
  const deck = (await a.post('/api/decks').send({ name: 'T', type: 'flashcard', sourceFileName: null, cards: [{ front: 'x', back: 'y', warnings: [] }] })).body.deck
  const [card] = (await a.get(`/api/decks/${deck.id}/items`)).body.cards
  expect(card.known).toBe(false)
  expect((await a.patch(`/api/cards/${card.id}/known`).send({ known: true })).status).toBe(200)
  const newCard = { id: crypto.randomUUID(), deckId: deck.id, order: 1, front: 'p', back: 'q', known: false, warnings: [] }
  expect((await a.put(`/api/cards/${newCard.id}`).send(newCard)).status).toBe(200)
  await a.put(`/api/cards/${card.id}`).send({ ...card, back: 'z', known: true })
  const cards = (await a.get(`/api/decks/${deck.id}/items`)).body.cards
  expect(cards.map((c: { back: string; known: boolean }) => [c.back, c.known])).toEqual([['z', true], ['q', false]])
  expect((await a.get('/api/decks')).body.decks[0]).toMatchObject({ itemCount: 2, knownCount: 1 })
  await a.delete(`/api/cards/${newCard.id}`)
  expect((await a.get(`/api/decks/${deck.id}/items`)).body.cards).toHaveLength(1)
})

test('isolation: user B cannot read or change user A data (404, A unchanged)', async () => {
  const a = await user()
  const b = await user()
  const deck = (await a.post('/api/decks').send({ name: 'A', type: 'mcq', sourceFileName: null, questions: [Q('secret')] })).body.deck
  const [q] = (await a.get(`/api/decks/${deck.id}/items`)).body.questions
  const card = { id: crypto.randomUUID(), deckId: deck.id, order: 0, front: 'f', back: 'b', known: false, warnings: [] }

  const tries = [
    b.get(`/api/decks/${deck.id}`),
    b.get(`/api/decks/${deck.id}/items`),
    b.patch(`/api/decks/${deck.id}`).send({ name: 'hacked' }),
    b.delete(`/api/decks/${deck.id}`),
    b.put(`/api/questions/${q.id}`).send({ ...q, text: 'hacked' }),
    b.delete(`/api/questions/${q.id}`),
    b.put(`/api/cards/${card.id}`).send(card),
    b.post('/api/attempts').send({ deckId: deck.id, date: 1, score: 0, total: 1, wrongQuestionIds: [] }),
  ]
  for (const r of await Promise.all(tries)) expect(r.status).toBe(404)

  // B creates own deck, then tries to overwrite A's question id inside B's deck
  const bDeck = (await b.post('/api/decks').send({ name: 'B', type: 'mcq', sourceFileName: null })).body.deck
  expect((await b.put(`/api/questions/${q.id}`).send({ ...q, deckId: bDeck.id, text: 'hacked' })).status).toBe(404)
  expect((await b.get('/api/decks')).body.decks.map((d: { name: string }) => d.name)).toEqual(['B'])

  const after = (await a.get(`/api/decks/${deck.id}/items`)).body
  expect(after.questions.map((x: { text: string }) => x.text)).toEqual(['secret'])
  expect(after.cards).toEqual([])
  expect((await a.get(`/api/decks/${deck.id}`)).body.deck.name).toBe('A')
  expect((await a.get('/api/decks')).body.decks[0].lastScore).toBeNull()
})

test('delete deck cascades', async () => {
  const a = await user()
  const deck = (await a.post('/api/decks').send({ name: 'D', type: 'mcq', sourceFileName: null, questions: [Q('q')] })).body.deck
  await a.post('/api/attempts').send({ deckId: deck.id, date: 1, score: 1, total: 1, wrongQuestionIds: [] })
  expect((await a.delete(`/api/decks/${deck.id}`)).body).toEqual({ ok: true })
  expect((await a.get(`/api/decks/${deck.id}`)).status).toBe(404)
  expect(await srv.col.questions.countDocuments({ deckId: deck.id })).toBe(0)
  expect(await srv.col.attempts.countDocuments({ deckId: deck.id })).toBe(0)
})

test('invalid bodies → 400; not logged in → 401', async () => {
  const a = await user()
  expect((await a.post('/api/decks').send({ name: 'x', type: 'other' })).status).toBe(400)
  expect((await a.post('/api/decks').send({ name: 'x', type: 'mcq', sourceFileName: null, questions: [{ text: 1 }] })).status).toBe(400)
  expect((await srv.agent().get('/api/decks')).status).toBe(401)
})
