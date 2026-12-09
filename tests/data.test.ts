import { beforeEach, describe, expect, test } from 'vitest'
import * as repo from '../src/data/repo'
import { exportBackup, importBackup } from '../src/data/backup'
import type { ParsedQuestion } from '../src/types'

const q = (correctIndex: number | null): ParsedQuestion => ({ text: 'x?', options: ['a', 'b'], correctIndex, warnings: [] })

beforeEach(() => { localStorage.clear(); repo.setActiveUser('u1') })

describe('repo', () => {
  test('create, list summary, cascade delete', async () => {
    const d = await repo.createDeck({ name: 'Bộ 1', type: 'mcq', sourceFileName: 'a.docx', questions: [q(0), q(null)] })
    const [s] = await repo.listDecks()
    expect(s).toMatchObject({ id: d.id, name: 'Bộ 1', itemCount: 2, unresolvedCount: 1, lastScore: null })
    expect((await repo.getQuestions(d.id)).map((x) => x.order)).toEqual([0, 1])
    await repo.saveAttempt({ deckId: d.id, date: 1, score: 1, total: 1, wrongQuestionIds: [] })
    expect((await repo.listDecks())[0].lastScore).toEqual({ score: 1, total: 1 })
    await repo.deleteDeck(d.id)
    expect(await repo.listDecks()).toEqual([])
    expect(await repo.getQuestions(d.id)).toEqual([])
  })

  test('cards: known count, rename, upsert, delete item', async () => {
    const d = await repo.createDeck({ name: 'T', type: 'flashcard', sourceFileName: null, cards: [{ front: 'a', back: 'b', warnings: [] }] })
    const [c] = await repo.getCards(d.id)
    await repo.setCardKnown(c.id, true)
    await repo.renameDeck(d.id, 'T2')
    expect((await repo.listDecks())[0]).toMatchObject({ name: 'T2', knownCount: 1, itemCount: 1 })
    await repo.upsertCard({ ...c, id: 'new', order: 1, front: 'x' })
    expect(await repo.getCards(d.id)).toHaveLength(2)
    await repo.deleteItem('card', 'new')
    expect(await repo.getCards(d.id)).toHaveLength(1)
  })

  test('data is separated per user', async () => {
    await repo.createDeck({ name: 'của u1', type: 'mcq', sourceFileName: null, questions: [] })
    repo.setActiveUser('u2')
    expect(await repo.listDecks()).toEqual([])
  })
})

describe('backup', () => {
  test('merge adds copies with new ids and suffix', async () => {
    const d = await repo.createDeck({ name: 'Bộ', type: 'mcq', sourceFileName: null, questions: [q(0)] })
    const b = await exportBackup()
    expect(b).toMatchObject({ app: 'QuizzFree', version: 1 })
    expect(await importBackup(JSON.parse(JSON.stringify(b)), 'merge')).toEqual({ decks: 1 })
    const list = await repo.listDecks()
    expect(list.map((x) => x.name).sort()).toEqual(['Bộ', 'Bộ (khôi phục)'])
    const copy = list.find((x) => x.id !== d.id)!
    expect(await repo.getQuestions(copy.id)).toHaveLength(1)
  })
  test('replace swaps everything', async () => {
    const b = await exportBackup()
    await repo.createDeck({ name: 'mới', type: 'mcq', sourceFileName: null, questions: [] })
    await importBackup(b, 'replace')
    expect(await repo.listDecks()).toEqual([])
  })
  test.each([{}, { app: 'Other', version: 1 }, { app: 'QuizzFree', version: 2 }, null])('invalid %j rejected, data unchanged', async (bad) => {
    await repo.createDeck({ name: 'giữ', type: 'mcq', sourceFileName: null, questions: [] })
    await expect(importBackup(bad, 'replace')).rejects.toThrow('File sao lưu không hợp lệ')
    expect(await repo.listDecks()).toHaveLength(1)
  })
})
