import { ApiError, notifyUnauthorized, type AiQuota, type AiScanRequest, type AiScanResult, type Backend, type CreateDeckInput } from '../src/data/backend'
import type { Attempt, BackupFile, Card, Deck, DeckSummary, Question, User } from '../src/types'

type Owned<T> = T & { userId: string }

/** Shared state, like one server. Each MemoryBackend is one browser session against it. */
export class MemoryServer {
  users: (User & { password: string })[] = []
  decks: Owned<Deck>[] = []
  questions: Owned<Question>[] = []
  cards: Owned<Card>[] = []
  attempts: Owned<Attempt>[] = []
  quota: AiQuota = { used: 0, limit: 5, resetsAt: Date.now() + 86400_000 }
  /** Script the AI result in tests. Default: not configured. */
  aiHandler: (req: AiScanRequest, signal?: AbortSignal) => Promise<Omit<AiScanResult, 'quota'>> = async () => {
    throw new ApiError(502, 'ai-failed', 'AI đang lỗi, thử lại sau.')
  }
  lastAiRequest: AiScanRequest | null = null
}

const id = () => crypto.randomUUID()
const strip = <T extends { userId: string }>({ userId: _u, ...rest }: T) => rest
const RE_USERNAME = /^[a-z0-9._-]{3,32}$/

export class MemoryBackend implements Backend {
  private userId: string | null = null
  constructor(public server = new MemoryServer()) {}

  /** Test hook: the session ends server-side. */
  expireSession() { this.userId = null }

  private uid(): string {
    if (!this.userId) { notifyUnauthorized(); throw new ApiError(401, 'unauthorized', 'Phiên đăng nhập đã hết, hãy đăng nhập lại.') }
    return this.userId
  }
  private ownDeck(deckId: string) {
    const uid = this.uid()
    const d = this.server.decks.find((x) => x.id === deckId && x.userId === uid)
    if (!d) throw new ApiError(404, 'not-found', 'Không tìm thấy.')
    return d
  }
  private touch(deckId: string) { const d = this.server.decks.find((x) => x.id === deckId); if (d) d.updatedAt = Date.now() }
  private user(u: User & { password: string }): User { const { password: _p, ...rest } = u; return { ...rest } }

  async register(i: { username: string; displayName: string; password: string }) {
    const username = i.username.trim().toLowerCase()
    if (!RE_USERNAME.test(username)) throw new ApiError(400, 'invalid-username', 'Tên đăng nhập 3–32 ký tự, chỉ gồm chữ không dấu, số và . _ -')
    if (i.password.length < 6) throw new ApiError(400, 'weak-password', 'Mật khẩu cần ít nhất 6 ký tự.')
    if (!i.displayName.trim()) throw new ApiError(400, 'invalid-input', 'Tên hiển thị cần 1–40 ký tự.')
    if (this.server.users.some((u) => u.username === username)) throw new ApiError(409, 'username-taken', 'Tên đăng nhập đã có người dùng.')
    const u = { id: id(), username, displayName: i.displayName.trim(), createdAt: Date.now(), onboarded: false, password: i.password }
    this.server.users.push(u)
    this.userId = u.id
    return this.user(u)
  }
  async login(username: string, password: string) {
    const u = this.server.users.find((x) => x.username === username.trim().toLowerCase())
    if (!u || u.password !== password) throw new ApiError(401, 'wrong-credentials', 'Sai tên đăng nhập hoặc mật khẩu.')
    this.userId = u.id
    return this.user(u)
  }
  async logout() { this.userId = null }
  async me() {
    const u = this.server.users.find((x) => x.id === this.userId)
    return u ? this.user(u) : null
  }
  async markOnboarded() {
    const uid = this.uid()
    const u = this.server.users.find((x) => x.id === uid)!
    u.onboarded = true
    return this.user(u)
  }

  async listDecks(): Promise<DeckSummary[]> {
    const uid = this.uid()
    const s = this.server
    return s.decks.filter((d) => d.userId === uid).sort((a, b) => b.updatedAt - a.updatedAt).map((d) => {
      const qs = s.questions.filter((q) => q.deckId === d.id)
      const cs = s.cards.filter((c) => c.deckId === d.id)
      const last = s.attempts.filter((a) => a.deckId === d.id).sort((a, b) => b.date - a.date)[0]
      return {
        ...strip(d),
        itemCount: d.type === 'mcq' ? qs.length : cs.length,
        knownCount: cs.filter((c) => c.known).length,
        unresolvedCount: qs.filter((q) => q.correctIndex === null).length,
        lastScore: last ? { score: last.score, total: last.total } : null,
      }
    })
  }
  async createDeck(i: CreateDeckInput) {
    const userId = this.uid()
    const now = Date.now()
    const deck = { id: id(), userId, name: i.name.trim() || 'Bộ mới', type: i.type, createdAt: now, updatedAt: now, sourceFileName: i.sourceFileName }
    this.server.decks.push(deck)
    ;(i.questions ?? []).forEach((q, order) => this.server.questions.push({ ...structuredClone(q), id: id(), userId, deckId: deck.id, order }))
    ;(i.cards ?? []).forEach((c, order) => this.server.cards.push({ ...structuredClone(c), id: id(), userId, deckId: deck.id, order, known: false }))
    return strip(deck)
  }
  async getDeck(deckId: string) {
    const uid = this.uid()
    const d = this.server.decks.find((x) => x.id === deckId && x.userId === uid)
    return d ? strip(d) : null
  }
  async renameDeck(deckId: string, name: string) {
    const d = this.ownDeck(deckId)
    d.name = name.trim() || d.name
    d.updatedAt = Date.now()
  }
  async deleteDeck(deckId: string) {
    this.ownDeck(deckId)
    const s = this.server
    s.decks = s.decks.filter((x) => x.id !== deckId)
    s.questions = s.questions.filter((x) => x.deckId !== deckId)
    s.cards = s.cards.filter((x) => x.deckId !== deckId)
    s.attempts = s.attempts.filter((x) => x.deckId !== deckId)
  }
  async getItems(deckId: string) {
    this.ownDeck(deckId)
    const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order
    return {
      questions: this.server.questions.filter((q) => q.deckId === deckId).sort(byOrder).map((q) => structuredClone(strip(q))),
      cards: this.server.cards.filter((c) => c.deckId === deckId).sort(byOrder).map((c) => structuredClone(strip(c))),
    }
  }
  private upsert<T extends { id: string; deckId: string }>(list: Owned<T>[], item: T) {
    const userId = this.uid()
    this.ownDeck(item.deckId)
    const i = list.findIndex((x) => x.id === item.id)
    if (i >= 0 && list[i].userId !== userId) throw new ApiError(404, 'not-found', 'Không tìm thấy.')
    const row = { ...structuredClone(item), userId }
    if (i >= 0) list[i] = row
    else list.push(row)
    this.touch(item.deckId)
  }
  async upsertQuestion(q: Question) { this.upsert(this.server.questions, q) }
  async upsertCard(c: Card) { this.upsert(this.server.cards, c) }
  async deleteItem(kind: 'question' | 'card', itemId: string) {
    const uid = this.uid()
    const s = this.server
    const list = kind === 'question' ? s.questions : s.cards
    const i = list.findIndex((x) => x.id === itemId && x.userId === uid)
    if (i < 0) throw new ApiError(404, 'not-found', 'Không tìm thấy.')
    list.splice(i, 1)
  }
  async setCardKnown(cardId: string, known: boolean) {
    const uid = this.uid()
    const c = this.server.cards.find((x) => x.id === cardId && x.userId === uid)
    if (!c) throw new ApiError(404, 'not-found', 'Không tìm thấy.')
    c.known = known
  }
  async saveAttempt(a: Omit<Attempt, 'id'>) {
    const userId = this.uid()
    this.ownDeck(a.deckId)
    const at = { ...structuredClone(a), id: id(), userId }
    this.server.attempts.push(at)
    this.touch(a.deckId)
    return strip(at)
  }

  async exportBackup(): Promise<BackupFile> {
    const uid = this.uid()
    const s = this.server
    const mine = <T extends { userId: string }>(xs: T[]) => xs.filter((x) => x.userId === uid).map((x) => structuredClone(strip(x)))
    return { app: 'QuizzFree', version: 1, exportedAt: Date.now(), decks: mine(s.decks), questions: mine(s.questions), cards: mine(s.cards), attempts: mine(s.attempts) }
  }
  async importBackup(data: unknown, mode: 'merge' | 'replace') {
    const userId = this.uid()
    const b = data as BackupFile
    const ok = !!b && b.app === 'QuizzFree' && b.version === 1 && [b.decks, b.questions, b.cards, b.attempts].every(Array.isArray)
    if (!ok) throw new ApiError(400, 'invalid-backup', 'File sao lưu không hợp lệ')
    const s = this.server
    if (mode === 'replace') {
      s.decks = s.decks.filter((x) => x.userId !== userId)
      s.questions = s.questions.filter((x) => x.userId !== userId)
      s.cards = s.cards.filter((x) => x.userId !== userId)
      s.attempts = s.attempts.filter((x) => x.userId !== userId)
    }
    const names = new Set(s.decks.filter((d) => d.userId === userId).map((d) => d.name))
    const qIds = new Map<string, string>()
    for (const deck of b.decks) {
      const deckId = id()
      const name = mode === 'merge' && names.has(deck.name) ? `${deck.name} (khôi phục)` : deck.name
      s.decks.push({ ...deck, id: deckId, name, userId })
      for (const q of b.questions.filter((q) => q.deckId === deck.id)) { const nid = id(); qIds.set(q.id, nid); s.questions.push({ ...q, id: nid, deckId, userId }) }
      for (const c of b.cards.filter((c) => c.deckId === deck.id)) s.cards.push({ ...c, id: id(), deckId, userId })
      for (const a of b.attempts.filter((a) => a.deckId === deck.id)) {
        s.attempts.push({ ...a, id: id(), deckId, userId, wrongQuestionIds: mode === 'merge' ? [] : a.wrongQuestionIds.map((x) => qIds.get(x)!).filter(Boolean) })
      }
    }
    return { decks: b.decks.length }
  }

  async aiQuota() { this.uid(); return { ...this.server.quota } }
  async aiScan(req: AiScanRequest, signal?: AbortSignal): Promise<AiScanResult> {
    this.uid()
    const q = this.server.quota
    if (q.used >= q.limit) throw new ApiError(429, 'ai-limit', `Bạn đã dùng hết ${q.limit} lượt quét hôm nay.`)
    this.server.lastAiRequest = req
    const r = await this.server.aiHandler(req, signal)
    q.used++
    return { ...r, quota: { ...q } }
  }
}
