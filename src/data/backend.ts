import type { Attempt, BackupFile, Card, Deck, DeckSummary, ParsedCard, ParsedQuestion, Question, User } from '../types'

export interface CreateDeckInput {
  name: string
  type: Deck['type']
  sourceFileName: string | null
  questions?: ParsedQuestion[]
  cards?: ParsedCard[]
}

export interface AiQuota { used: number; limit: number; resetsAt: number }
export interface AiScanRequest { mode: Deck['type']; prompt: string; text?: string; file?: File }
export interface AiScanResult { questions?: ParsedQuestion[]; cards?: ParsedCard[]; notices: string[]; usedFallback: boolean; quota: AiQuota }

/** Everything the UI needs from the server. HttpBackend in the app, MemoryBackend in tests. */
export interface Backend {
  register(i: { username: string; displayName: string; password: string }): Promise<User>
  login(username: string, password: string): Promise<User>
  logout(): Promise<void>
  /** null when not logged in. */
  me(): Promise<User | null>
  markOnboarded(): Promise<User>
  listDecks(): Promise<DeckSummary[]>
  createDeck(i: CreateDeckInput): Promise<Deck>
  /** null when missing or not yours. */
  getDeck(id: string): Promise<Deck | null>
  renameDeck(id: string, name: string): Promise<void>
  deleteDeck(id: string): Promise<void>
  getItems(deckId: string): Promise<{ questions: Question[]; cards: Card[] }>
  upsertQuestion(q: Question): Promise<void>
  upsertCard(c: Card): Promise<void>
  deleteItem(kind: 'question' | 'card', id: string): Promise<void>
  setCardKnown(id: string, known: boolean): Promise<void>
  saveAttempt(a: Omit<Attempt, 'id'>): Promise<Attempt>
  exportBackup(): Promise<BackupFile>
  importBackup(data: unknown, mode: 'merge' | 'replace'): Promise<{ decks: number }>
  aiQuota(): Promise<AiQuota>
  aiScan(req: AiScanRequest, signal?: AbortSignal): Promise<AiScanResult>
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

export const UNAUTHORIZED_EVENT = 'qf:unauthorized'
export const SLOW_EVENT = 'qf:slow'

/** The session ended while using the app: AuthContext logs the user out. */
export function notifyUnauthorized() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
}

let current: Backend | null = null
let fallback: (() => Backend) | null = null

export function setBackend(b: Backend) { current = b }
/** Used by main.tsx so the app creates its HttpBackend lazily. */
export function setDefaultBackend(make: () => Backend) { fallback = make }

export function backend(): Backend {
  if (!current) {
    if (!fallback) throw new Error('Backend not configured')
    current = fallback()
  }
  return current
}
