import type { Attempt, Card, Deck, ParsedCard, ParsedQuestion, Question } from '../types'
import { LocalStore, type Store, type UserData } from './store'

let store: Store | null = null

export function setActiveUser(userId: string | null) {
  store = userId ? new LocalStore(userId) : null
}

function s(): Store {
  if (!store) throw new Error('Chưa đăng nhập')
  return store
}

async function update<T>(fn: (d: UserData) => T): Promise<T> {
  const d = s().load()
  const r = fn(d)
  s().save(d)
  return r
}

export const newId = () => crypto.randomUUID()

export interface DeckSummary extends Deck {
  itemCount: number
  knownCount: number
  unresolvedCount: number
  lastScore: { score: number; total: number } | null
}

export async function createDeck(input: {
  name: string; type: Deck['type']; sourceFileName: string | null; questions?: ParsedQuestion[]; cards?: ParsedCard[]
}): Promise<Deck> {
  return update((d) => {
    const now = Date.now()
    const deck: Deck = { id: newId(), name: input.name.trim() || 'Bộ mới', type: input.type, createdAt: now, updatedAt: now, sourceFileName: input.sourceFileName }
    d.decks.push(deck)
    ;(input.questions ?? []).forEach((q, order) => d.questions.push({ ...q, id: newId(), deckId: deck.id, order }))
    ;(input.cards ?? []).forEach((c, order) => d.cards.push({ ...c, id: newId(), deckId: deck.id, order, known: false }))
    return deck
  })
}

export async function listDecks(): Promise<DeckSummary[]> {
  const d = s().load()
  return [...d.decks]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((deck) => {
      const qs = d.questions.filter((q) => q.deckId === deck.id)
      const cs = d.cards.filter((c) => c.deckId === deck.id)
      const last = d.attempts.filter((a) => a.deckId === deck.id).sort((a, b) => b.date - a.date)[0]
      return {
        ...deck,
        itemCount: deck.type === 'mcq' ? qs.length : cs.length,
        knownCount: cs.filter((c) => c.known).length,
        unresolvedCount: qs.filter((q) => q.correctIndex === null).length,
        lastScore: last ? { score: last.score, total: last.total } : null,
      }
    })
}

export async function getDeck(id: string): Promise<Deck | null> {
  return s().load().decks.find((x) => x.id === id) ?? null
}

const touch = (d: UserData, deckId: string) => {
  const deck = d.decks.find((x) => x.id === deckId)
  if (deck) deck.updatedAt = Date.now()
}

export async function renameDeck(id: string, name: string) {
  await update((d) => { const deck = d.decks.find((x) => x.id === id); if (deck) { deck.name = name.trim() || deck.name; deck.updatedAt = Date.now() } })
}

export async function deleteDeck(id: string) {
  await update((d) => {
    d.decks = d.decks.filter((x) => x.id !== id)
    d.questions = d.questions.filter((x) => x.deckId !== id)
    d.cards = d.cards.filter((x) => x.deckId !== id)
    d.attempts = d.attempts.filter((x) => x.deckId !== id)
  })
}

export async function getQuestions(deckId: string): Promise<Question[]> {
  return s().load().questions.filter((q) => q.deckId === deckId).sort((a, b) => a.order - b.order)
}

export async function getCards(deckId: string): Promise<Card[]> {
  return s().load().cards.filter((c) => c.deckId === deckId).sort((a, b) => a.order - b.order)
}

export async function upsertQuestion(q: Question) {
  await update((d) => {
    const i = d.questions.findIndex((x) => x.id === q.id)
    if (i >= 0) d.questions[i] = q
    else d.questions.push(q)
    touch(d, q.deckId)
  })
}

export async function upsertCard(c: Card) {
  await update((d) => {
    const i = d.cards.findIndex((x) => x.id === c.id)
    if (i >= 0) d.cards[i] = c
    else d.cards.push(c)
    touch(d, c.deckId)
  })
}

export async function deleteItem(kind: 'question' | 'card', id: string) {
  await update((d) => {
    if (kind === 'question') d.questions = d.questions.filter((x) => x.id !== id)
    else d.cards = d.cards.filter((x) => x.id !== id)
  })
}

export async function setCardKnown(id: string, known: boolean) {
  await update((d) => { const c = d.cards.find((x) => x.id === id); if (c) c.known = known })
}

export async function saveAttempt(a: Omit<Attempt, 'id'>): Promise<Attempt> {
  return update((d) => {
    const at = { ...a, id: newId() }
    d.attempts.push(at)
    touch(d, a.deckId)
    return at
  })
}

/** Used by backup. */
export function rawData(): UserData { return s().load() }
export function writeRawData(data: UserData) { s().save(data) }
