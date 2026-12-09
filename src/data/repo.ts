import type { Attempt, Card, Deck, DeckSummary, Question } from '../types'
import { backend, type CreateDeckInput } from './backend'

export type { DeckSummary } from '../types'

export const newId = () => crypto.randomUUID()

export const createDeck = (input: CreateDeckInput): Promise<Deck> => backend().createDeck(input)
export const listDecks = (): Promise<DeckSummary[]> => backend().listDecks()
export const getDeck = (id: string): Promise<Deck | null> => backend().getDeck(id)
export const renameDeck = (id: string, name: string): Promise<void> => backend().renameDeck(id, name)
export const deleteDeck = (id: string): Promise<void> => backend().deleteDeck(id)
export const getQuestions = async (deckId: string): Promise<Question[]> => (await backend().getItems(deckId)).questions
export const getCards = async (deckId: string): Promise<Card[]> => (await backend().getItems(deckId)).cards
export const upsertQuestion = (q: Question): Promise<void> => backend().upsertQuestion(q)
export const upsertCard = (c: Card): Promise<void> => backend().upsertCard(c)
export const deleteItem = (kind: 'question' | 'card', id: string): Promise<void> => backend().deleteItem(kind, id)
export const setCardKnown = (id: string, known: boolean): Promise<void> => backend().setCardKnown(id, known)
export const saveAttempt = (a: Omit<Attempt, 'id'>): Promise<Attempt> => backend().saveAttempt(a)
