import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import type { AppDeps } from '../app'
import type { DeckSummary } from '../../../src/types'
import type { CardDoc, DeckDoc, QuestionDoc } from '../db'
import { HttpError, notFound } from '../http'
import { requireUser } from '../auth'
import * as S from '../schemas'

/** Strip storage fields and expose `id`. */
export function out<T extends { _id: string; userId: string }>(d: T): Omit<T, '_id' | 'userId'> & { id: string } {
  const { _id, userId: _u, ...rest } = d
  return { id: _id, ...rest }
}

const wrongType = () => new HttpError(400, 'invalid-input', 'Mục này không thuộc loại bộ đã chọn.')
const isDup = (e: unknown) => (e as { code?: number }).code === 11000

export function deckRoutes({ col, config }: AppDeps): Router {
  const r = Router()
  r.use(['/decks', '/questions', '/cards', '/attempts'], requireUser(col, config))

  const ownDeck = async (userId: string, deckId: string) => {
    const d = await col.decks.findOne({ _id: deckId, userId })
    if (!d) throw notFound()
    return d
  }
  const touch = (userId: string, deckId: string) => col.decks.updateOne({ _id: deckId, userId }, { $set: { updatedAt: Date.now() } })

  r.get('/decks', async (_req, res) => {
    const userId: string = res.locals.userId
    const decks = await col.decks.find({ userId }).sort({ updatedAt: -1 }).toArray()
    const [qs, cs, last] = await Promise.all([
      col.questions.aggregate<{ _id: string; n: number; unresolved: number }>([
        { $match: { userId } },
        { $group: { _id: '$deckId', n: { $sum: 1 }, unresolved: { $sum: { $cond: [{ $eq: ['$correctIndex', null] }, 1, 0] } } } },
      ]).toArray(),
      col.cards.aggregate<{ _id: string; n: number; known: number }>([
        { $match: { userId } },
        { $group: { _id: '$deckId', n: { $sum: 1 }, known: { $sum: { $cond: ['$known', 1, 0] } } } },
      ]).toArray(),
      col.attempts.aggregate<{ _id: string; score: number; total: number }>([
        { $match: { userId } },
        { $sort: { date: -1 } },
        { $group: { _id: '$deckId', score: { $first: '$score' }, total: { $first: '$total' } } },
      ]).toArray(),
    ])
    const byId = <T extends { _id: string }>(xs: T[]) => new Map(xs.map((x) => [x._id, x]))
    const qm = byId(qs), cm = byId(cs), lm = byId(last)
    const summaries: DeckSummary[] = decks.map((d) => {
      const q = qm.get(d._id), c = cm.get(d._id), l = lm.get(d._id)
      return {
        ...out(d),
        itemCount: d.type === 'mcq' ? q?.n ?? 0 : c?.n ?? 0,
        knownCount: c?.known ?? 0,
        unresolvedCount: q?.unresolved ?? 0,
        lastScore: l ? { score: l.score, total: l.total } : null,
      }
    })
    res.json({ decks: summaries })
  })

  r.post('/decks', async (req, res) => {
    const userId: string = res.locals.userId
    const b = S.CreateDeck.parse(req.body)
    const now = Date.now()
    const deck: DeckDoc = { _id: randomUUID(), userId, name: b.name.trim() || 'Bộ mới', type: b.type, createdAt: now, updatedAt: now, sourceFileName: b.sourceFileName }
    await col.decks.insertOne(deck)
    const qs: QuestionDoc[] = (b.questions ?? []).map((q, order) => ({ ...q, _id: randomUUID(), userId, deckId: deck._id, order }))
    const cs: CardDoc[] = (b.cards ?? []).map((c, order) => ({ ...c, _id: randomUUID(), userId, deckId: deck._id, order, known: false }))
    if (qs.length) await col.questions.insertMany(qs)
    if (cs.length) await col.cards.insertMany(cs)
    res.json({ deck: out(deck) })
  })

  r.get('/decks/:id', async (req, res) => {
    res.json({ deck: out(await ownDeck(res.locals.userId, req.params.id)) })
  })

  r.patch('/decks/:id', async (req, res) => {
    const userId: string = res.locals.userId
    const { name } = z.object({ name: z.string().max(200) }).parse(req.body)
    const deck = await ownDeck(userId, req.params.id)
    const next = { name: name.trim() || deck.name, updatedAt: Date.now() }
    await col.decks.updateOne({ _id: deck._id, userId }, { $set: next })
    res.json({ deck: out({ ...deck, ...next }) })
  })

  r.delete('/decks/:id', async (req, res) => {
    const userId: string = res.locals.userId
    const deck = await ownDeck(userId, req.params.id)
    await Promise.all([
      col.questions.deleteMany({ userId, deckId: deck._id }),
      col.cards.deleteMany({ userId, deckId: deck._id }),
      col.attempts.deleteMany({ userId, deckId: deck._id }),
    ])
    await col.decks.deleteOne({ _id: deck._id, userId })
    res.json({ ok: true })
  })

  r.get('/decks/:id/items', async (req, res) => {
    const userId: string = res.locals.userId
    const deck = await ownDeck(userId, req.params.id)
    const [questions, cards] = await Promise.all([
      col.questions.find({ userId, deckId: deck._id }).sort({ order: 1 }).toArray(),
      col.cards.find({ userId, deckId: deck._id }).sort({ order: 1 }).toArray(),
    ])
    res.json({ questions: questions.map(out), cards: cards.map(out) })
  })

  r.put('/questions/:id', async (req, res) => {
    const userId: string = res.locals.userId
    const { id: _ignored, ...q } = S.Question.parse(req.body)
    if ((await ownDeck(userId, q.deckId)).type !== 'mcq') throw wrongType()
    try {
      await col.questions.updateOne({ _id: req.params.id, userId }, { $set: q }, { upsert: true })
    } catch (e) {
      if (isDup(e)) throw notFound()
      throw e
    }
    await touch(userId, q.deckId)
    res.json({ ok: true })
  })

  r.put('/cards/:id', async (req, res) => {
    const userId: string = res.locals.userId
    const { id: _ignored, ...c } = S.Card.parse(req.body)
    if ((await ownDeck(userId, c.deckId)).type !== 'flashcard') throw wrongType()
    try {
      await col.cards.updateOne({ _id: req.params.id, userId }, { $set: c }, { upsert: true })
    } catch (e) {
      if (isDup(e)) throw notFound()
      throw e
    }
    await touch(userId, c.deckId)
    res.json({ ok: true })
  })

  r.delete('/questions/:id', async (req, res) => {
    const r1 = await col.questions.deleteOne({ _id: req.params.id, userId: res.locals.userId })
    if (!r1.deletedCount) throw notFound()
    res.json({ ok: true })
  })

  r.delete('/cards/:id', async (req, res) => {
    const r1 = await col.cards.deleteOne({ _id: req.params.id, userId: res.locals.userId })
    if (!r1.deletedCount) throw notFound()
    res.json({ ok: true })
  })

  r.patch('/cards/:id/known', async (req, res) => {
    const { known } = z.object({ known: z.boolean() }).parse(req.body)
    const r1 = await col.cards.updateOne({ _id: req.params.id, userId: res.locals.userId }, { $set: { known } })
    if (!r1.matchedCount) throw notFound()
    res.json({ ok: true })
  })

  r.post('/attempts', async (req, res) => {
    const userId: string = res.locals.userId
    const a = S.AttemptInput.parse(req.body)
    await ownDeck(userId, a.deckId)
    const doc = { ...a, _id: randomUUID(), userId }
    await col.attempts.insertOne(doc)
    await touch(userId, a.deckId)
    res.json({ attempt: out(doc) })
  })

  return r
}
