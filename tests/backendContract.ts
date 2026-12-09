import { describe, expect, test } from 'vitest'
import { ApiError, type Backend } from '../src/data/backend'
import type { ParsedQuestion } from '../src/types'

/** One behavior list, run against the real server (HttpBackend) and the in-memory fake (MemoryBackend). */
export function backendContract(name: string, make: () => Promise<Backend>) {
  let n = 0
  const uname = () => `contract${Date.now() % 100000}${++n}`
  async function signedUp(): Promise<Backend> {
    const b = await make()
    await b.register({ username: uname(), displayName: 'Lan', password: 'matkhau1' })
    return b
  }
  const Q = (text: string, correctIndex: number | null = 0): ParsedQuestion => ({ text, options: ['a', 'b'], correctIndex, warnings: correctIndex === null ? ['no-answer'] : [] })
  const rejectsWith = async (p: Promise<unknown>, status: number, code?: string) => {
    const e = await p.then(() => null, (x) => x)
    expect(e).toBeInstanceOf(ApiError)
    expect((e as ApiError).status).toBe(status)
    if (code) expect((e as ApiError).code).toBe(code)
    expect((e as ApiError).message.length).toBeGreaterThan(0)
  }

  describe(`Backend contract: ${name}`, () => {
    test('auth: me null when logged out; register, logout, login, onboarded', async () => {
      const b = await make()
      expect(await b.me()).toBeNull()
      const username = uname()
      const u = await b.register({ username: username.toUpperCase(), displayName: 'Lan', password: 'matkhau1' })
      expect(u).toMatchObject({ username, displayName: 'Lan', onboarded: false })
      expect((await b.me())?.id).toBe(u.id)
      expect((await b.markOnboarded()).onboarded).toBe(true)
      await b.logout()
      expect(await b.me()).toBeNull()
      await rejectsWith(b.login(username, 'sai-mat-khau'), 401, 'wrong-credentials')
      expect((await b.login(username, 'matkhau1')).onboarded).toBe(true)
      await rejectsWith((await make()).register({ username, displayName: 'X', password: 'matkhau1' }), 409, 'username-taken')
      await rejectsWith((await make()).register({ username: 'a', displayName: 'X', password: 'matkhau1' }), 400, 'invalid-username')
      await rejectsWith((await make()).register({ username: uname(), displayName: 'X', password: '1' }), 400, 'weak-password')
    })

    test('logged out data calls → 401', async () => {
      await rejectsWith((await make()).listDecks(), 401, 'unauthorized')
    })

    test('decks: create, summary, rename, items, edit, known, attempts, delete', async () => {
      const b = await signedUp()
      const d = await b.createDeck({ name: ' ', type: 'mcq', sourceFileName: 'f.pdf', questions: [Q('q1'), Q('q2', null)] })
      expect(d).toMatchObject({ name: 'Bộ mới', type: 'mcq', sourceFileName: 'f.pdf' })
      expect(await b.getDeck('no-such-id')).toBeNull()
      expect((await b.getDeck(d.id))?.name).toBe('Bộ mới')
      await b.renameDeck(d.id, 'Toán')
      await b.renameDeck(d.id, '  ')
      expect((await b.getDeck(d.id))?.name).toBe('Toán')

      const { questions } = await b.getItems(d.id)
      expect(questions.map((q) => [q.text, q.order])).toEqual([['q1', 0], ['q2', 1]])
      await b.upsertQuestion({ ...questions[1], correctIndex: 1, warnings: [] })
      const extra = { ...Q('q3'), id: crypto.randomUUID(), deckId: d.id, order: 2 }
      await b.upsertQuestion(extra)
      await b.deleteItem('question', questions[0].id)
      expect((await b.getItems(d.id)).questions.map((q) => q.text)).toEqual(['q2', 'q3'])

      const at = await b.saveAttempt({ deckId: d.id, date: 10, score: 1, total: 2, wrongQuestionIds: [extra.id] })
      expect(at.id).toBeTruthy()
      const [s] = await b.listDecks()
      expect(s).toMatchObject({ id: d.id, itemCount: 2, unresolvedCount: 0, lastScore: { score: 1, total: 2 } })

      const f = await b.createDeck({ name: 'Từ', type: 'flashcard', sourceFileName: null, cards: [{ front: 'x', back: 'y', warnings: [] }] })
      const [card] = (await b.getItems(f.id)).cards
      expect(card.known).toBe(false)
      await b.setCardKnown(card.id, true)
      await b.upsertCard({ ...card, back: 'z', known: true })
      expect((await b.getItems(f.id)).cards.map((c) => [c.back, c.known])).toEqual([['z', true]])
      expect((await b.listDecks()).find((x) => x.id === f.id)).toMatchObject({ itemCount: 1, knownCount: 1 })

      await b.deleteDeck(d.id)
      expect(await b.getDeck(d.id)).toBeNull()
      expect((await b.listDecks()).map((x) => x.id)).toEqual([f.id])
    })

    test('isolation between accounts', async () => {
      const a = await signedUp()
      const b = await signedUp()
      const d = await a.createDeck({ name: 'A', type: 'mcq', sourceFileName: null, questions: [Q('bí mật')] })
      const [q] = (await a.getItems(d.id)).questions
      expect(await b.getDeck(d.id)).toBeNull()
      expect(await b.listDecks()).toEqual([])
      await rejectsWith(b.getItems(d.id), 404, 'not-found')
      await rejectsWith(b.upsertQuestion({ ...q, text: 'hack' }), 404)
      await rejectsWith(b.deleteDeck(d.id), 404)
      expect((await a.getItems(d.id)).questions[0].text).toBe('bí mật')
    })

    test('backup: export own data, merge suffix, replace', async () => {
      const a = await signedUp()
      await a.createDeck({ name: 'Sử', type: 'mcq', sourceFileName: null, questions: [Q('q')] })
      const file = await a.exportBackup()
      expect(file).toMatchObject({ app: 'QuizzFree', version: 1 })
      expect(file.decks.map((d) => d.name)).toEqual(['Sử'])
      expect(await a.importBackup(file, 'merge')).toEqual({ decks: 1 })
      expect((await a.listDecks()).map((d) => d.name).sort()).toEqual(['Sử', 'Sử (khôi phục)'])
      const b = await signedUp()
      await b.importBackup(file, 'replace')
      expect((await b.listDecks()).map((d) => d.name)).toEqual(['Sử'])
      await rejectsWith(b.importBackup({ app: 'x' }, 'replace'), 400)
      expect((await b.listDecks()).map((d) => d.name)).toEqual(['Sử'])
    })
  })
}
