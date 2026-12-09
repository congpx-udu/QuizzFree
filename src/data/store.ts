import type { Attempt, Card, Deck, Question } from '../types'

export interface UserData { decks: Deck[]; questions: Question[]; cards: Card[]; attempts: Attempt[] }

/** Storage boundary: swap LocalStore for an API-backed store later without touching the UI. */
export interface Store {
  load(): UserData
  save(data: UserData): void
}

export const emptyData = (): UserData => ({ decks: [], questions: [], cards: [], attempts: [] })

export class StorageFullError extends Error {
  constructor() { super('Bộ nhớ trình duyệt đã đầy. Hãy xóa bớt bộ hoặc sao lưu rồi xóa.') }
}

export class LocalStore implements Store {
  constructor(private userId: string) {}
  private get key() { return `qf:u:${this.userId}:data` }
  load(): UserData {
    try {
      const raw = localStorage.getItem(this.key)
      return raw ? { ...emptyData(), ...JSON.parse(raw) } : emptyData()
    } catch {
      return emptyData()
    }
  }
  save(data: UserData) {
    try {
      localStorage.setItem(this.key, JSON.stringify(data))
    } catch {
      throw new StorageFullError()
    }
  }
}
