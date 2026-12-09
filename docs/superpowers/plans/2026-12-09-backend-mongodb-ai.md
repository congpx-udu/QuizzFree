# Server + MongoDB + Gemini AI scan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move QuizzFree from localStorage to a Node API with MongoDB (per-account data, real auth), and add a Gemini-powered "Quét bằng AI" import with per-user and global daily limits.

**Architecture:**
- One npm package. Server code lives in `server/src` (Express + `mongodb` driver), runs with `tsx`, and imports the shared pure modules `src/types.ts` and `src/import/validate.ts`.
- The frontend talks to a `Backend` interface:
  - `HttpBackend` (fetch) in production.
  - `MemoryBackend` in UI tests.
  - One shared contract test suite runs against both, with `HttpBackend` pointed at the real server on an in-memory MongoDB, so the fake cannot drift from the server.
- Vercel proxies `/api/*` to Render. AI scans go straight to Render with a one-time ticket.

**Tech Stack:** Express 5, mongodb driver, zod, bcryptjs, cookie-parser, multer, cors, pdf-lib (page count), @google/genai, tsx, mongodb-memory-server + supertest (tests). Frontend unchanged: React 19, Vite, Tailwind 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-backend-mongodb-ai-design.md` (extends `docs/superpowers/specs/2026-12-09-quizzfree-design.md`)

## Global Constraints

**Secrets**
- Secrets come only from env: `MONGODB_URI`, `MONGODB_DB`, `GEMINI_API_KEY`, `SESSION_SECRET`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `AI_USER_DAILY_LIMIT` (5), `AI_GLOBAL_DAILY_LIMIT` (30), `PORT` (8787), `FRONTEND_ORIGIN`.
- `server/.env` is never committed or printed.

**Auth rules**
- Username `/^[a-z0-9._-]{3,32}$/`, lowercased.
- Password ≥ 6 characters. Display name 1–40 characters after trim.
- Session lasts 30 days, in a cookie named `qf_session` set with `httpOnly; Secure (in production); SameSite=Lax; Path=/`.

**Data and errors**
- Every DB query filters by the session's `userId`. A row of another user answers **404**, never 403.
- Error body is `{ error: { code: string, message: string } }`, with `message` in Vietnamese.

**AI limits**
- 5 scans per user per day and 30 per day for the whole app. The day is UTC+7 (`YYYY-MM-DD`).
- A scan slot is reserved before the Gemini call and refunded on failure, empty result or cancel.
- Upload ≤ 15 MB, PDF ≤ 30 pages, user prompt ≤ 500 characters.
- Text chunks ≈ 400 lines, at most 2 chunks in flight, 90 s timeout per chunk.
- Primary model → fallback model when Gemini returns 429 or 503.

**Request limits**
- JSON body ≤ 5 MB.
- Login: 10 failures per 15 minutes per IP+username gives 429.
- Register: 3 per IP per UTC+7 day.

**Product rules**
- AI results never skip the Review screen.
- Old localStorage data is ignored. No migration.
- Commits use conventional messages ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work happens on `feature/backend-mongodb-ai`.

## Review Focus

1. **Guessing another user's ids** on every route that takes an id, including upsert with a foreign `_id`. Expect 404, with no data read or changed (Tasks 3, 4).
2. **Several scans fired at once** at the 5th slot, and the global cap reached while a user still has slots. Expect exactly the allowed number to succeed and the rest to get 429 (Task 7).
3. **Session expiring mid-use** (cookie gone, server says 401). Expect the app to return to /login with a message, not a broken page (Task 5).
4. **Gemini output that is malformed, partial, out of range** (`correctIndex: 7`, empty options), or empty. Expect it sanitized into warnings or a refunded 502, never a crash or a silent save (Tasks 6, 7).
5. **Bad uploads**: > 15 MB, wrong type, a PDF over 30 pages, or a missing or expired or reused ticket. Expect a 4xx with a Vietnamese message, and no slot consumed (Task 7).

---

### Task 1: Server skeleton, config, DB, health

**Files:**
- Modify: `package.json` (dependencies + scripts `server` = `tsx server/src/index.ts`, `server:dev` = `tsx watch --env-file=server/.env server/src/index.ts`)
- Create: `tsconfig.server.json`, and add it to the root `tsconfig.json` references
- Create: `server/src/config.ts`, `server/src/db.ts`, `server/src/app.ts`, `server/src/http.ts`, `server/src/index.ts`
- Test: `tests/server/helpers.ts`, `tests/server/health.test.ts` (all server test files start with `// @vitest-environment node`)

**Interfaces:**
- Produces:
  - `loadConfig(env = process.env): Config`: throws a clear error listing missing required vars.
  - `connectDb(uri, dbName): Promise<{ client: MongoClient; db: Db; col: Collections }>`
    - `Collections` = `users, decks, questions, cards, attempts, aiUsage, aiTickets, rateLimits`.
    - Ensures the indexes from spec §7.1, plus a TTL on `aiTickets.expiresAt` and on `rateLimits.expiresAt`.
  - `createApp(deps: { col: Collections; config: Config; ai: AiScanner }): express.Express`. Mounts everything under `/api`, sets JSON limit 5mb and `trust proxy` = 1.
  - `class HttpError(status, code, message)`. The error middleware maps it, zod errors (400 `invalid-input`), and unknown errors (500 `server-error`, message 'Lỗi máy chủ, thử lại sau.') to the error body.
  - `vnDay(now = Date.now()): string` lives in `http.ts`.
  - `tests/server/helpers.ts`: `startTestServer(opts?: { ai?: AiScanner; config?: Partial<Config> }): Promise<{ app; col; url: string; agent(): supertest.Agent; close() }>`. Uses `MongoMemoryServer` and listens on port 0.

- [ ] **Step 1:** Install the deps listed in Tech Stack (runtime deps in `dependencies`, test deps in `devDependencies`). Write `health.test.ts`:
  - `GET /api/health` returns 200 `{ ok: true }`.
  - `loadConfig({})` throws an error whose message contains `MONGODB_URI` and `SESSION_SECRET`.
  - `vnDay(Date.UTC(2026,0,1,17,30))` is `'2026-01-02'`.
- [ ] **Step 2:** Run `npx vitest run tests/server/health.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement the files above. `index.ts` loads config, connects, uses the real Gemini scanner (stub that throws until Task 6), and listens on `PORT`.
- [ ] **Step 4:** Run the same test (PASS), then `npx tsc -b` (clean).
- [ ] **Step 5:** Commit `feat(server): express skeleton with MongoDB connection and health check`.

### Task 2: Auth API

**Files:**
- Create: `server/src/auth.ts`, `server/src/routes/auth.ts`
- Test: `tests/server/auth.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - Routes `POST /api/auth/register {username, displayName, password}`, `POST /api/auth/login {username, password}`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/onboarded`.
    - All return `{ user: User }`, where `User` = `{ id, username, displayName, createdAt, onboarded }`, the same shape as today's `src/auth/auth.ts` User.
    - Logout returns `{ ok: true }`.
  - `signSession(userId, secret, now) / verifySession(token, secret, now): string | null`: HMAC-SHA256 over `userId.expiresAt` in base64url.
  - `requireUser` middleware sets `res.locals.userId`, or returns 401 `unauthorized` 'Phiên đăng nhập đã hết, hãy đăng nhập lại.'
  - `rateHit(col.rateLimits, key, limit, windowMs): Promise<boolean>`: atomic counter with TTL. Shared by login, register and later code.
- Error codes and messages, copied from current `AUTH_MESSAGES`:
  - `username-taken` (409)
  - `invalid-username` (400)
  - `weak-password` (400)
  - `wrong-credentials` (401)
  - `too-many-attempts` (429) 'Thử sai quá nhiều lần, hãy đợi 15 phút.'
  - `too-many-accounts` (429) 'Đã tạo quá nhiều tài khoản hôm nay từ mạng này.'

- [ ] **Step 1:** Tests:
  - Register sets a cookie `qf_session` containing `HttpOnly`, `SameSite=Lax` and `Max-Age=2592000`.
  - `me` works with the cookie and returns 401 without it.
  - Duplicate username (case-insensitive) gives 409.
  - Invalid username or short password gives 400.
  - Wrong password gives 401, and the 11th failure gives 429.
  - The 4th register from the same IP the same day gives 429.
  - Logout clears the cookie, then `me` gives 401.
  - `onboarded` flips the flag.
  - The stored `passwordHash` is not the password, and the response never contains `passwordHash`.
  - A tampered token gives 401.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement with bcryptjs (cost 10) and zod bodies. Set the `Secure` flag when `config.production`.
- [ ] **Step 4:** Run `npx vitest run tests/server`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(server): account registration, login and cookie sessions`.

### Task 3: Decks, items, attempts API

**Files:**
- Create: `server/src/routes/decks.ts`
- Test: `tests/server/decks.test.ts`

**Interfaces:**
- Consumes: `requireUser`, `Collections`, and the types from `src/types.ts`.
- Produces routes. Ids are client-or-server UUID strings stored as `_id`; responses use `id`.

| Route | Body | Response |
|---|---|---|
| `GET /api/decks` | – | `{ decks: DeckSummary[] }`, same fields and sort as `listDecks` in `src/data/repo.ts` today |
| `POST /api/decks` | `{ name, type, sourceFileName, questions?: ParsedQuestion[], cards?: ParsedCard[] }` | `{ deck }`. Server assigns ids and order. Cards start `known:false`. Empty name becomes 'Bộ mới' |
| `GET /api/decks/:id` | – | `{ deck }` |
| `PATCH /api/decks/:id` | `{ name }` | `{ deck }`. Empty name keeps the old name |
| `DELETE /api/decks/:id` | – | `{ ok }`. Cascades questions, cards, attempts |
| `GET /api/decks/:id/items` | – | `{ questions: Question[], cards: Card[] }`, sorted by order |
| `PUT /api/questions/:id` | `Question` | `{ ok }`. Upsert; the deck must be the user's. Touches `deck.updatedAt` |
| `PUT /api/cards/:id` | `Card` | `{ ok }`, same rules |
| `DELETE /api/questions/:id`, `DELETE /api/cards/:id` | – | `{ ok }` |
| `PATCH /api/cards/:id/known` | `{ known }` | `{ ok }` |
| `POST /api/attempts` | `Omit<Attempt,'id'>` | `{ attempt }`. Touches the deck |

- An upsert whose `_id` belongs to another user, or whose `deckId` is not the user's, gives 404 `not-found` 'Không tìm thấy.'

- [ ] **Step 1:** Tests:
  - Full CRUD round trip, including summary counts (`itemCount`, `knownCount`, `unresolvedCount`, `lastScore` from the newest attempt).
  - **Isolation**: user B gets 404 on GET/PATCH/DELETE of A's deck and items, on PUT with A's question id, and on PUT into A's deck; A's data is unchanged afterwards.
  - Cascade delete.
  - Invalid body gives 400.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Validate bodies with zod schemas mirroring `src/types.ts`.
- [ ] **Step 4:** Run `npx vitest run tests/server`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(server): per-account decks, questions, cards and attempts`.

### Task 4: Backup API

**Files:**
- Create: `server/src/routes/backup.ts`
- Test: `tests/server/backup.test.ts`

**Interfaces:**
- `GET /api/backup` returns a `BackupFile` (format of `src/data/backup.ts`: `app:'QuizzFree', version:1`) with only this user's rows.
- `POST /api/backup?mode=merge|replace` takes a `BackupFile` and returns `{ decks: number }`.
  - Validation is a zod schema of the whole file, with every row's shape checked (this fixes deferred minor M10). Failure gives 400 'File sao lưu không hợp lệ'.
  - `replace` deletes this user's rows, then inserts with **new** ids (remapping `deckId` and `wrongQuestionIds`).
  - `merge` behaves like today: new ids, the " (khôi phục)" suffix on duplicate names, `wrongQuestionIds: []`.

- [ ] **Step 1:** Tests:
  - Export then replace into another account round-trips content.
  - Merge adds the suffix.
  - Replace does not touch other users' rows.
  - A malformed row gives 400 and nothing is written.
  - Restoring a backup whose ids collide with another user's existing ids still succeeds (ids are new).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(server): backup export and restore per account`.

### Task 5: Frontend on the API

**Files:**
- Create:
  - `src/data/backend.ts`: `Backend` interface, `ApiError`, `setBackend`, `backend()`.
  - `src/data/httpBackend.ts`
  - `tests/memoryBackend.ts`
  - `tests/backendContract.ts`
  - `tests/server/httpBackend.test.ts`: contract vs the real server.
  - `tests/memoryBackend.test.ts`: contract vs the fake.
  - `src/ui/components/Splash.tsx`
- Modify:
  - `src/data/repo.ts`: same exported names and signatures, delegating to `backend()`. Remove `setActiveUser`, `rawData`, `writeRawData`.
  - `src/data/backup.ts`: delegates to the backend.
  - `src/auth/AuthContext.tsx`: async. Adds `loading`; `logout` becomes `Promise<void>`. An `ApiError` with status 401 from anywhere sets the user to null.
  - `src/App.tsx`: `Private` and `GuestOnly` render `<Splash/>` while loading. Shows a "Phiên đăng nhập đã hết" notice after a 401 redirect.
  - `src/ui/pages/AuthPages.tsx`: error text comes from `ApiError.message`.
  - `tests/setup.ts`: `beforeEach` installs a fresh `MemoryBackend`.
  - `tests/ui/util.tsx`: `loggedIn()` registers through the backend.
  - `vite.config.ts`: `server.proxy['/api'] = 'http://localhost:8787'`.
  - `vercel.json`: an `/api/:path*` rewrite to `https://RENDER_HOST/api/:path*` placed before the SPA rewrite. `RENDER_HOST` is a placeholder filled in at deploy, see Task 9.
- Delete: `src/auth/auth.ts`, `src/data/store.ts`, `tests/auth.test.ts`, `tests/data.test.ts`. Their behavior is now covered by the server tests and the contract suite.

**Interfaces:**
- Produces:
  ```ts
  export interface Backend {
    register(i: { username: string; displayName: string; password: string }): Promise<User>
    login(username: string, password: string): Promise<User>
    logout(): Promise<void>
    me(): Promise<User | null>            // null on 401
    markOnboarded(): Promise<User>
    listDecks(): Promise<DeckSummary[]>
    createDeck(i: CreateDeckInput): Promise<Deck>
    getDeck(id: string): Promise<Deck | null>   // null on 404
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
    aiQuota(): Promise<AiQuota>                         // Task 8
    aiScan(req: AiScanRequest, signal?: AbortSignal): Promise<AiScanResult>   // Task 8
  }
  export class ApiError extends Error { constructor(public status: number, public code: string, message: string) }
  ```
  - `User` moves to `src/types.ts`.
  - `HttpBackend(base = '')`:
    - Uses `fetch` with `credentials: 'same-origin'`.
    - Maps an error body to `ApiError`; a network failure becomes `ApiError(0, 'network', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')`.
    - Dispatches a `qf:slow` window event when a request takes > 2.5 s; `Splash` shows 'Đang khởi động máy chủ…'.
    - On app start, `main.tsx` calls `fetch('/api/health')` to wake Render.
  - `backendContract(name, make: () => Promise<{ backend: Backend; secondUser(): Promise<Backend> }>)` registers a vitest `describe` with the full behavior list from Tasks 2–4: auth, CRUD, summary, isolation via `secondUser`, backup. The fetch used against the server keeps cookies in a small cookie jar defined in `httpBackend.test.ts`.

- [ ] **Step 1:** Write `backendContract.ts` and both runner files. Switch `tests/setup.ts` and `tests/ui/util.tsx` to `MemoryBackend`.
- [ ] **Step 2:** Run `npx vitest run`. Expected: contract suites FAIL (modules missing); UI suites FAIL.
- [ ] **Step 3:** Implement `backend.ts`, `httpBackend.ts`, `MemoryBackend` (same semantics as the server, in memory, with sessions per instance), and the repo, auth and App rewiring. Delete the local auth/store code.
- [ ] **Step 4:** Add the UI test `session expiry: backend answers 401 → login page with 'Phiên đăng nhập đã hết'`. The `MemoryBackend` gets an `expireSession()` hook. Run `npx vitest run` (all PASS) and `npx tsc -b` (clean).
- [ ] **Step 5:** Commit `feat: store accounts and decks on the server instead of the browser`.

### Task 6: AI core: markup, chunking, prompts, Gemini scanner

**Files:**
- Create:
  - `src/import/markup.ts`: shared; used by the browser to build the request and by the server to chunk it.
  - `server/src/ai/types.ts`, `server/src/ai/prompt.ts`, `server/src/ai/sanitize.ts`, `server/src/ai/gemini.ts`, `server/src/ai/runScan.ts`
- Test: `tests/markup.test.ts`, `tests/server/aiCore.test.ts`

**Interfaces:**
- Produces:
  - `linesToMarkup(lines: Line[]): string`:
    - Lines are joined by `\n`.
    - A list label is prefixed.
    - Runs of flags are wrapped as `[b]…[/b]`, `[u]…[/u]`, `[h]…[/h]`, `[c=#RRGGBB]…[/c]`. Colour is emitted only when non-null after `normalizeDefaultColor`. Tags nest in the fixed order b, u, h, c.
  - `chunkMarkup(text: string, mode: 'mcq'|'flashcard', size = 400): string[]`:
    - For `mcq`, cuts at the last line ≤ size that starts a question (`/^\s*(câu(\s*hỏi)?\s*\d+|\d{1,3}\s*[.)])/iu`, tags stripped first); falls back to a cut at `size`.
    - For `flashcard`, cuts at `size`.
    - Never returns an empty chunk.
  - Types:
    ```ts
    export interface AiScanner {
      scan(input: { mode: 'mcq'|'flashcard'; prompt: string; part: { text: string } | { file: { mime: string; data: Buffer } } }, opts: { model: string; signal: AbortSignal }): Promise<unknown>  // raw JSON
    }
    export class AiQuotaError extends Error {}   // 429/503 from Gemini → try fallback
    ```
  - `systemPrompt(mode)` and `userPrompt(userText)` are fixed text. They include:
    - the tag meanings;
    - "nếu không chắc đáp án thì correctIndex = null, không tự bịa";
    - "giữ nguyên chữ gốc, không dịch, không sửa trừ khi yêu cầu";
    - an instruction that the user request may only narrow or shape what to extract.
    - The user text is trimmed to 500 characters and wrapped in a clearly delimited block.
  - `responseSchema(mode)`: JSON schema for `{questions:[{text, options[], correctIndex|null}]}` or `{cards:[{front, back}]}`.
  - `sanitize(mode, raw): ParsedQuestion[] | ParsedCard[]`:
    - Drops non-objects; trims strings.
    - `options`: keeps non-empty strings, at most 6.
    - `correctIndex` becomes null unless it is an integer within the options.
    - Warnings come from `questionWarnings` / `cardWarnings`.
    - Drops items whose question text and all options (or both sides of a card) are empty.
  - `createGeminiScanner(apiKey): AiScanner`:
    - Uses `@google/genai`; verify exact API names in the installed package's `.d.ts` before writing.
    - Requests JSON output with the response schema, the system instruction and the abort signal.
    - Maps HTTP 429 or 503 to `AiQuotaError`.
  - `runScan(scanner, input, config, signal): Promise<{ items; notices: string[]; usedFallback: boolean }>`:
    - Text is chunked, with 2 in flight and 90 s per chunk (`AbortSignal.any([signal, AbortSignal.timeout(90_000)])`).
    - Each chunk tries `GEMINI_MODEL`, then `GEMINI_FALLBACK_MODEL` on `AiQuotaError`.
    - A failed chunk adds a notice 'AI không đọc được đoạn dòng X–Y.' (1-based line numbers).
    - If every chunk fails, or 0 items come back in total, it throws `HttpError(502, 'ai-failed', …)`. The message is 'AI không tìm thấy nội dung phù hợp.' when nothing was found, and 'AI đang lỗi, thử lại sau.' otherwise.

- [ ] **Step 1:** Tests:
  - `linesToMarkup` on bold, underline, highlight, coloured and plain runs, and on a list label.
  - `chunkMarkup` never splits a "Câu 12" block; 1000 flashcard lines give 3 chunks.
  - `sanitize`: out-of-range `correctIndex` becomes null plus a `no-answer` warning; empty items are dropped; garbage input gives [].
  - `runScan` with a fake scanner:
    - Primary throws `AiQuotaError`, the fallback answers, and `usedFallback` is true.
    - One chunk failing out of two gives a notice and partial items.
    - All failing gives a 502.
    - An aborted signal rejects.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Confirm the real model ids by calling Google's list-models endpoint once with the key from `server/.env` (no generate quota used); update `server/.env.example` and the env defaults if the ids differ.
- [ ] **Step 4:** Run. Expected: PASS; `tsc -b` clean.
- [ ] **Step 5:** Commit `feat(server): Gemini scan core with chunking, fallback model and sanitising`.

### Task 7: AI routes: quota, ticket, scan

**Files:**
- Create: `server/src/ai/quota.ts`, `server/src/routes/ai.ts`
- Test: `tests/server/aiRoutes.test.ts`

**Interfaces:**
- Produces:
  - `reserve(col.aiUsage, userId, day, userLimit, globalLimit): Promise<'ok'|'user-limit'|'global-limit'>`:
    - Uses `findOneAndUpdate({userId, day, count: {$lt: limit}}, {$inc: {count: 1}}, {upsert: true})`, catching duplicate-key error 11000 as "limit".
    - The global counter uses `userId: '__global__'`.
    - If the global reserve fails, the user reserve is refunded.
  - `refund(...)`: `$inc: -1` on both counters.
  - Routes:

| Route | Response / behavior |
|---|---|
| `GET /api/ai/quota` | `{ used, limit, resetsAt }`. `resetsAt` = next 00:00 UTC+7 in ms |
| `POST /api/ai/ticket` | Requires login. Returns `{ ticket, scanUrl }`. Ticket = HMAC token over `{ jti, userId, exp: now + 5 min }`; `jti` is stored in `aiTickets`. `scanUrl` = `config.publicApiUrl + '/api/ai/scan'`, or `'/api/ai/scan'` when unset |
| `POST /api/ai/scan` | CORS allows only `FRONTEND_ORIGIN`; the `X-Scan-Ticket` header is required. Multipart (multer memory, 15 MB) with fields `mode`, `prompt`, and either `text` or `file`. Returns `{ questions? , cards?, notices, usedFallback, quota }` |

  - Order inside `/scan`:
    1. Verify the ticket and consume its `jti` atomically (`deleteOne` must report 1 deletion).
    2. Validate `mode`.
    3. Validate the file type: pdf, png, jpeg or webp.
    4. For a PDF, check page count ≤ 30 (pdf-lib).
    5. Reserve a slot.
    6. Run the scan, with an `AbortController` aborted on `res.on('close')` before finish.
    7. Refund the slot on any throw.
  - Errors:
    - `bad-ticket` 401 'Phiên quét đã hết hạn, hãy thử lại.'
    - `file-too-large` 413 'File quá lớn (tối đa 15 MB).'
    - `unsupported-type` 400
    - `too-many-pages` 400 'File quá 30 trang, hãy tách nhỏ rồi quét.'
    - `ai-limit` 429 'Bạn đã dùng hết 5 lượt quét hôm nay.'
    - `ai-global-limit` 429 'AI đã hết lượt chung hôm nay, thử lại ngày mai.'

- [ ] **Step 1:** Tests (fake scanner):
  - Quota after 2 scans is `used: 2`.
  - The 6th scan gives 429 `ai-limit`.
  - **6 concurrent scans** at used=0 give exactly 5 successes.
  - The global cap of 2 with 2 users gives the 3rd scan a 429 `ai-global-limit`, and that user's slot is not consumed.
  - A failing scanner gives 502 and the quota is unchanged.
  - A reused ticket gives 401.
  - An expired ticket gives 401.
  - A ticket from user A cannot scan as anyone else (`userId` comes from the ticket).
  - 16 MB gives 413; `.exe` gives 400; a 31-page PDF (built with pdf-lib) gives 400. None of them consumes a slot.
  - A CORS preflight from `FRONTEND_ORIGIN` is allowed and from another origin is refused.
  - Client abort mid-scan (the fake scanner waits for its signal) leaves the quota unchanged.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Wire `createApp` with `ai` from deps.
- [ ] **Step 4:** Run `npx vitest run tests/server`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(server): AI scan endpoint with daily limits, one-time tickets and refunds`.

### Task 8: "Quét bằng AI" tab

**Files:**
- Modify:
  - `src/data/backend.ts` + `httpBackend.ts`: `aiQuota`, and `aiScan`, which gets a ticket, then POSTs `FormData` to `scanUrl` with the header and the signal.
  - `tests/memoryBackend.ts`: a scriptable fake `aiScan`.
  - `src/ui/pages/ImportPage.tsx`: third tab **"Quét bằng AI"**.
  - `src/ui/pages/ReviewPage.tsx`: shows a list of notices; `Draft.notice` becomes `notices?: string[]`.
  - `src/import/extractFile.ts`: the `no-text` message adds ' Bạn có thể thử "Quét bằng AI".'
  - `src/ui/pages/GuidePage.tsx`, `docs/HUONG_DAN_DINH_DANG_FILE.md`: short AI section.
- Test: `tests/ui/aiImport.test.tsx`

**Interfaces:**
- `AiScanRequest = { mode; prompt; text?: string; file?: File }`
- `AiScanResult = { questions?: ParsedQuestion[]; cards?: ParsedCard[]; notices: string[]; usedFallback: boolean; quota: AiQuota }`
- `AiQuota = { used: number; limit: number; resetsAt: number }`

UI (copy fixed by the spec):
- Mode buttons, reused from the other tabs.
- File input labelled 'Chọn file' accepting `.docx,.pdf,.png,.jpg,.jpeg,.webp`.
- Textarea labelled 'Yêu cầu cho AI', with `maxLength` 500 and suggestion chips that fill it:
  - Thẻ ghi nhớ: 'Lấy từ và nghĩa tiếng Việt, bỏ ví dụ', 'Mỗi dòng là một từ, nghĩa ở dòng dưới'.
  - Trắc nghiệm: 'Đáp án đúng là chữ in đậm hoặc gạch chân', 'Đáp án nằm ở cuối mỗi câu'.
- Toggle 'Đọc như ảnh', shown only for a PDF.
- Text 'Còn N/5 lượt hôm nay'.
- Note 'Nội dung file sẽ được gửi cho Google Gemini để xử lý.'
- Button 'Quét'; while scanning, 'Đang quét…' with a 'Hủy' button.

Logic:
- `.docx`, or a PDF without 'Đọc như ảnh': `extractFile` → `linesToMarkup` → send `text`.
- A PDF with 'Đọc như ảnh', or `extractFile` throwing `no-text`, or an image: send `file`.
- On success, go to /review with the draft. `notices` = ['Kết quả do AI tạo, hãy kiểm tra trước khi lưu.', ...result.notices]; add 'Đã quét bằng bản Lite, hãy kiểm tra kỹ hơn.' when `usedFallback` is set.
- Buttons are disabled at 0 remaining scans; show the 429 message.

- [ ] **Step 1:** Tests:
  - Docx sends `text` that contains `[u]`.
  - An image sends `file`.
  - The result opens Review with the AI notice and the warnings tagged.
  - Quota 5/5 disables 'Quét' and shows 'Còn 0/5 lượt hôm nay'.
  - 'Hủy' aborts (the fake sees its signal aborted) and stays on the page.
  - A no-text PDF in the 'Tải file' tab shows the "Quét bằng AI" hint.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` (all PASS) and `npx tsc -b` (clean).
- [ ] **Step 5:** Commit `feat(import): scan files with AI and a custom instruction`.

### Task 9: Deploy config, docs, real-browser check

**Files:**
- Create: `render.yaml` (web service with `buildCommand: npm ci`, `startCommand: npm run server`, health check `/api/health`, env vars declared with `sync: false`), `docs/DEPLOY.md` (Vietnamese, step by step for Atlas, AI Studio, Render, Vercel).
- Modify: `README.md` (architecture, local dev: `npm run server:dev` + `npm run dev`), and the onboarding slide copy mentioning AI.

- [ ] **Step 1:** Local e2e in Chrome (playwright-core, scratchpad script):
  - Start the server with an in-memory Mongo and a fake scanner through a test entry `server/src/devFake.ts`, plus `vite preview` with the proxy.
  - Walk register → import a demo docx → review → save → quiz → logout → login → deck still there → AI tab scan (fake) → review.
  - Collect console errors.
- [ ] **Step 2:** If `server/.env` has `MONGODB_URI` and `GEMINI_API_KEY` filled, run one real smoke: start the real server, register a throwaway account, and run one AI scan of `data_demo/tu_vung_anh_viet.docx` (1 Gemini call). Report the outcome. Skip and say so if the keys are empty.
- [ ] **Step 3:** Run `npx vitest run`, `npx tsc -b` and `npm run build`. Expected: all clean.
- [ ] **Step 4:** Commit `docs: deployment guide for Render, Vercel and MongoDB Atlas`.
