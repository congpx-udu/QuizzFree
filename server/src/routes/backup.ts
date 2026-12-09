import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import type { AppDeps } from '../app'
import type { AttemptDoc, CardDoc, DeckDoc, QuestionDoc } from '../db'
import { HttpError } from '../http'
import { requireUser } from '../auth'
import { out } from './decks'
import * as S from '../schemas'

const BackupFile = z.object({
  app: z.literal('QuizzFree'),
  version: z.literal(1),
  exportedAt: z.number().optional(),
  decks: z.array(S.Deck).max(2_000),
  questions: z.array(S.Question).max(100_000),
  cards: z.array(S.Card).max(200_000),
  attempts: z.array(S.Attempt).max(100_000),
})
type BackupFile = z.infer<typeof BackupFile>

const invalid = () => new HttpError(400, 'invalid-backup', 'File sao lưu không hợp lệ')

export function backupRoutes({ col, config }: AppDeps): Router {
  const r = Router()
  r.use(requireUser(config.sessionSecret))

  r.get('/', async (_req, res) => {
    const userId: string = res.locals.userId
    const [decks, questions, cards, attempts] = await Promise.all([
      col.decks.find({ userId }).toArray(),
      col.questions.find({ userId }).sort({ deckId: 1, order: 1 }).toArray(),
      col.cards.find({ userId }).sort({ deckId: 1, order: 1 }).toArray(),
      col.attempts.find({ userId }).toArray(),
    ])
    res.json({ app: 'QuizzFree', version: 1, exportedAt: Date.now(), decks: decks.map(out), questions: questions.map(out), cards: cards.map(out), attempts: attempts.map(out) })
  })

  r.post('/', async (req, res) => {
    const userId: string = res.locals.userId
    const mode = req.query.mode
    if (mode !== 'merge' && mode !== 'replace') throw invalid()
    const parsed = BackupFile.safeParse(req.body)
    if (!parsed.success) throw invalid()
    const file: BackupFile = parsed.data

    let existingNames = new Set<string>()
    if (mode === 'merge') existingNames = new Set((await col.decks.find({ userId }, { projection: { name: 1 } }).toArray()).map((d) => d.name))

    const deckIds = new Map<string, string>()
    const questionIds = new Map<string, string>()
    const decks: DeckDoc[] = file.decks.map(({ id, ...d }) => {
      const _id = randomUUID()
      deckIds.set(id, _id)
      const name = mode === 'merge' && existingNames.has(d.name) ? `${d.name} (khôi phục)` : d.name
      return { ...d, name, _id, userId }
    })
    const questions: QuestionDoc[] = file.questions.filter((q) => deckIds.has(q.deckId)).map(({ id, ...q }) => {
      const _id = randomUUID()
      questionIds.set(id, _id)
      return { ...q, _id, userId, deckId: deckIds.get(q.deckId)! }
    })
    const cards: CardDoc[] = file.cards.filter((c) => deckIds.has(c.deckId)).map(({ id: _i, ...c }) => ({ ...c, _id: randomUUID(), userId, deckId: deckIds.get(c.deckId)! }))
    const attempts: AttemptDoc[] = file.attempts.filter((a) => deckIds.has(a.deckId)).map(({ id: _i, ...a }) => ({
      ...a, _id: randomUUID(), userId, deckId: deckIds.get(a.deckId)!,
      wrongQuestionIds: mode === 'merge' ? [] : a.wrongQuestionIds.map((q) => questionIds.get(q)).filter((x): x is string => !!x),
    }))

    // Write the new rows first; old rows are removed only once every insert succeeded.
    // If an insert fails, the half-written new rows are removed and the old data stays.
    const newIds = { decks: decks.map((d) => d._id), questions: questions.map((q) => q._id), cards: cards.map((c) => c._id), attempts: attempts.map((a) => a._id) }
    try {
      if (decks.length) await col.decks.insertMany(decks)
      if (questions.length) await col.questions.insertMany(questions)
      if (cards.length) await col.cards.insertMany(cards)
      if (attempts.length) await col.attempts.insertMany(attempts)
    } catch (e) {
      await Promise.allSettled([
        col.decks.deleteMany({ userId, _id: { $in: newIds.decks } }), col.questions.deleteMany({ userId, _id: { $in: newIds.questions } }),
        col.cards.deleteMany({ userId, _id: { $in: newIds.cards } }), col.attempts.deleteMany({ userId, _id: { $in: newIds.attempts } }),
      ])
      throw e
    }
    if (mode === 'replace') {
      await Promise.all([
        col.decks.deleteMany({ userId, _id: { $nin: newIds.decks } }), col.questions.deleteMany({ userId, _id: { $nin: newIds.questions } }),
        col.cards.deleteMany({ userId, _id: { $nin: newIds.cards } }), col.attempts.deleteMany({ userId, _id: { $nin: newIds.attempts } }),
      ])
    }
    res.json({ decks: decks.length })
  })

  return r
}
