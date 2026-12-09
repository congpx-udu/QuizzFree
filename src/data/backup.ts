import type { Attempt, Card, Deck, Question } from '../types'
import { newId, rawData, writeRawData } from './repo'

export interface BackupFile { app: 'QuizzFree'; version: 1; exportedAt: number; decks: Deck[]; questions: Question[]; cards: Card[]; attempts: Attempt[] }

export async function exportBackup(): Promise<BackupFile> {
  return { app: 'QuizzFree', version: 1, exportedAt: Date.now(), ...rawData() }
}

function valid(x: unknown): x is BackupFile {
  const b = x as BackupFile
  return !!b && typeof b === 'object' && b.app === 'QuizzFree' && b.version === 1 &&
    [b.decks, b.questions, b.cards, b.attempts].every(Array.isArray)
}

export async function importBackup(data: unknown, mode: 'merge' | 'replace'): Promise<{ decks: number }> {
  if (!valid(data)) throw new Error('File sao lưu không hợp lệ')
  if (mode === 'replace') {
    writeRawData({ decks: data.decks, questions: data.questions, cards: data.cards, attempts: data.attempts })
    return { decks: data.decks.length }
  }
  const cur = rawData()
  const names = new Set(cur.decks.map((d) => d.name))
  for (const deck of data.decks) {
    const id = newId()
    const name = names.has(deck.name) ? `${deck.name} (khôi phục)` : deck.name
    cur.decks.push({ ...deck, id, name })
    for (const q of data.questions.filter((q) => q.deckId === deck.id)) cur.questions.push({ ...q, id: newId(), deckId: id })
    for (const c of data.cards.filter((c) => c.deckId === deck.id)) cur.cards.push({ ...c, id: newId(), deckId: id })
    for (const a of data.attempts.filter((a) => a.deckId === deck.id)) cur.attempts.push({ ...a, id: newId(), deckId: id, wrongQuestionIds: [] })
  }
  writeRawData(cur)
  return { decks: data.decks.length }
}
