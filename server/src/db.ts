import { MongoClient, type Collection, type Db } from 'mongodb'
import type { Attempt, Card, Deck, Question } from '../../src/types'

type WithUser<T> = Omit<T, 'id'> & { _id: string; userId: string }

export interface UserDoc { _id: string; username: string; displayName: string; passwordHash: string; onboarded: boolean; createdAt: number }
export type DeckDoc = WithUser<Deck>
export type QuestionDoc = WithUser<Question>
export type CardDoc = WithUser<Card>
export type AttemptDoc = WithUser<Attempt>
export interface AiUsageDoc { userId: string; day: string; count: number }
export interface AiTicketDoc { _id: string; userId: string; expiresAt: Date }
export interface RateLimitDoc { _id: string; count: number; expiresAt: Date }
export interface SessionDoc { _id: string; userId: string; expiresAt: Date }

export interface Collections {
  users: Collection<UserDoc>
  decks: Collection<DeckDoc>
  questions: Collection<QuestionDoc>
  cards: Collection<CardDoc>
  attempts: Collection<AttemptDoc>
  aiUsage: Collection<AiUsageDoc>
  aiTickets: Collection<AiTicketDoc>
  rateLimits: Collection<RateLimitDoc>
  sessions: Collection<SessionDoc>
}

export function collections(db: Db): Collections {
  return {
    users: db.collection('users'), decks: db.collection('decks'), questions: db.collection('questions'),
    cards: db.collection('cards'), attempts: db.collection('attempts'), aiUsage: db.collection('aiUsage'),
    aiTickets: db.collection('aiTickets'), rateLimits: db.collection('rateLimits'), sessions: db.collection('sessions'),
  }
}

export async function ensureIndexes(col: Collections) {
  await Promise.all([
    col.users.createIndex({ username: 1 }, { unique: true }),
    col.decks.createIndex({ userId: 1, updatedAt: -1 }),
    col.questions.createIndex({ deckId: 1, order: 1 }),
    col.questions.createIndex({ userId: 1 }),
    col.cards.createIndex({ deckId: 1, order: 1 }),
    col.cards.createIndex({ userId: 1 }),
    col.attempts.createIndex({ deckId: 1, date: -1 }),
    col.attempts.createIndex({ userId: 1 }),
    col.aiUsage.createIndex({ userId: 1, day: 1 }, { unique: true }),
    col.aiTickets.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    col.rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    col.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    col.sessions.createIndex({ userId: 1 }),
  ])
}

export async function connectDb(uri: string, dbName: string): Promise<{ client: MongoClient; db: Db; col: Collections }> {
  const client = await new MongoClient(uri).connect()
  const db = client.db(dbName)
  const col = collections(db)
  await ensureIndexes(col)
  return { client, db, col }
}
