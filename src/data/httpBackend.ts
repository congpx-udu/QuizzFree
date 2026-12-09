import type { Attempt, BackupFile, Card, Deck, DeckSummary, Question, User } from '../types'
import { ApiError, SLOW_EVENT, notifyUnauthorized, type AiQuota, type AiScanRequest, type AiScanResult, type Backend, type CreateDeckInput } from './backend'

const NETWORK = 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
const SLOW_MS = 2500

interface Opts { method?: string; body?: unknown; quiet401?: boolean; signal?: AbortSignal; headers?: Record<string, string>; form?: FormData; url?: string }

export class HttpBackend implements Backend {
  private pending = 0
  constructor(private base = '', private fetchImpl: typeof fetch = (...a) => fetch(...a)) {}

  private slow(on: boolean) {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SLOW_EVENT, { detail: on }))
  }

  private async req<T>(path: string, o: Opts = {}): Promise<T> {
    const headers: Record<string, string> = { ...o.headers }
    let body: BodyInit | undefined
    if (o.form) body = o.form
    else if (o.body !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(o.body) }
    this.pending++
    const timer = setTimeout(() => this.slow(true), SLOW_MS)
    let res: Response
    try {
      res = await this.fetchImpl(o.url ?? this.base + '/api' + path, {
        method: o.method ?? (body ? 'POST' : 'GET'), headers, body, credentials: 'same-origin', signal: o.signal,
      })
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e
      throw new ApiError(0, 'network', NETWORK)
    } finally {
      clearTimeout(timer)
      if (--this.pending === 0) this.slow(false)
    }
    const isJson = (res.headers.get('content-type') ?? '').includes('json')
    const data = isJson ? await res.json().catch(() => null) : null
    // A 2xx that is not JSON is usually the web page itself: /api is not forwarded to the API server.
    if (res.ok && data === null) {
      throw new ApiError(res.status, 'bad-response', 'Máy chủ trả về dữ liệu không hợp lệ. Có thể địa chỉ API chưa được cấu hình đúng.')
    }
    if (!res.ok) {
      const err = data?.error
      const e = new ApiError(res.status, err?.code ?? 'server-error', err?.message ?? 'Lỗi máy chủ, thử lại sau.')
      if (res.status === 401 && !o.quiet401) notifyUnauthorized()
      throw e
    }
    return data as T
  }

  async register(i: { username: string; displayName: string; password: string }) {
    return (await this.req<{ user: User }>('/auth/register', { body: i, quiet401: true })).user
  }
  async login(username: string, password: string) {
    return (await this.req<{ user: User }>('/auth/login', { body: { username, password }, quiet401: true })).user
  }
  async logout() { await this.req('/auth/logout', { method: 'POST', quiet401: true }) }
  async me() {
    try {
      return (await this.req<{ user: User }>('/auth/me', { quiet401: true })).user
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null
      throw e
    }
  }
  async markOnboarded() { return (await this.req<{ user: User }>('/auth/onboarded', { method: 'POST' })).user }

  async listDecks() { return (await this.req<{ decks: DeckSummary[] }>('/decks')).decks }
  async createDeck(i: CreateDeckInput) { return (await this.req<{ deck: Deck }>('/decks', { body: i })).deck }
  async getDeck(id: string) {
    try {
      return (await this.req<{ deck: Deck }>(`/decks/${encodeURIComponent(id)}`)).deck
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null
      throw e
    }
  }
  async renameDeck(id: string, name: string) { await this.req(`/decks/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name } }) }
  async deleteDeck(id: string) { await this.req(`/decks/${encodeURIComponent(id)}`, { method: 'DELETE' }) }
  async getItems(deckId: string) { return this.req<{ questions: Question[]; cards: Card[] }>(`/decks/${encodeURIComponent(deckId)}/items`) }
  async upsertQuestion(q: Question) { await this.req(`/questions/${encodeURIComponent(q.id)}`, { method: 'PUT', body: q }) }
  async upsertCard(c: Card) { await this.req(`/cards/${encodeURIComponent(c.id)}`, { method: 'PUT', body: c }) }
  async deleteItem(kind: 'question' | 'card', id: string) {
    await this.req(`/${kind === 'question' ? 'questions' : 'cards'}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  }
  async setCardKnown(id: string, known: boolean) { await this.req(`/cards/${encodeURIComponent(id)}/known`, { method: 'PATCH', body: { known } }) }
  async saveAttempt(a: Omit<Attempt, 'id'>) { return (await this.req<{ attempt: Attempt }>('/attempts', { body: a })).attempt }

  async exportBackup() { return this.req<BackupFile>('/backup') }
  async importBackup(data: unknown, mode: 'merge' | 'replace') { return this.req<{ decks: number }>(`/backup?mode=${mode}`, { body: data }) }

  async aiQuota() { return this.req<AiQuota>('/ai/quota') }
  async aiScan(r: AiScanRequest, signal?: AbortSignal): Promise<AiScanResult> {
    const { ticket, scanUrl } = await this.req<{ ticket: string; scanUrl: string }>('/ai/ticket', { method: 'POST', signal })
    const form = new FormData()
    form.set('mode', r.mode)
    form.set('prompt', r.prompt)
    if (r.text !== undefined) form.set('text', r.text)
    if (r.file) form.set('file', r.file, r.file.name)
    const url = /^https?:/.test(scanUrl) ? scanUrl : this.base + scanUrl
    return this.req<AiScanResult>('', { url, form, method: 'POST', headers: { 'X-Scan-Ticket': ticket }, signal, quiet401: true })
  }
}
