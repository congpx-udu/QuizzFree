# QuizzFree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Website ôn tập cá nhân: import Word/PDF (hoặc dán chữ) thành bộ trắc nghiệm A/B/C/D hoặc bộ thẻ ghi nhớ, rồi làm bài / lật thẻ — chạy hoàn toàn trên trình duyệt.

**Architecture:** SPA Vite + React + TS. Mọi file được chuẩn hóa thành `Line[]` (dòng gồm các span có cờ định dạng) bởi extractor docx/pdf; parser thuần (không biết nguồn) sinh câu hỏi/thẻ + cảnh báo; dữ liệu lưu IndexedDB qua Dexie. Logic phiên học là hàm thuần, UI chỉ gọi vào.

**Tech Stack:** Node 24, Vite, React 19, TypeScript, react-router, Tailwind CSS v4, lucide-react (icon), Dexie, jszip, pdfjs-dist, Vitest (+ jsdom, fake-indexeddb), devDeps `docx` và `pdf-lib` để sinh file kiểm thử.

**Spec:** `docs/superpowers/specs/2026-12-09-quizzfree-design.md`

## Global Constraints

- Không gửi file người dùng ra ngoài; không backend. Deploy tĩnh lên Vercel (SPA rewrite). Render chưa dùng.
- UI tiếng Việt, hiện đại, mobile-first (mọi màn dùng tốt ở rộng 360px), vùng chạm ≥ 44px.
- Chỉ `.docx` và `.pdf` có chữ; `.doc`, PDF scan → báo lỗi thân thiện.
- Tên sản phẩm "QuizzFree"; không dùng tên/logo/giao diện Quizizz.
- Đáp án đúng nhận từ: dòng "Đáp án: X", gạch chân, in đậm, màu chữ khác màu mặc định, highlight/shading — chỉ xét trên phần đáp án, không trên "Câu n:" hay dòng "Đáp án:".
- Không bao giờ âm thầm sai: mọi câu/thẻ không chắc → có `warnings`.
- Thư mục không phải git repo: không có bước commit (người dùng chưa yêu cầu). Nếu muốn, `git init` trước Task 1 và commit cuối mỗi task.

## Review Focus

1. **Dòng tiêu đề/hướng dẫn trước câu 1** (demo có dòng `Đáp án đúng ghi ở dòng "Đáp án: X" dưới mỗi câu`) → phải bị bỏ qua, không sinh câu và không gán đáp án. Test ở Task 2.
2. **"A." xuất hiện giữa câu** (`Vitamin A. là gì`, `độ C (ở…)`) → không bị tách thành đáp án; chỉ tách nhiều đáp án trên một dòng khi nhãn xuất hiện đúng thứ tự A, B, C… Test ở Task 2.
3. **Định dạng bị chia nhỏ qua nhiều run** (Word tách `B`, `. `, `Hà Nội` thành các run, chỉ phần nội dung được gạch) → vẫn nhận đúng. Test ở Task 4.
4. **File từ vựng có dòng tiêu đề dùng dấu khác** (`TỪ VỰNG ANH – VIỆT` dùng ` – ` trong file toàn `:`) → không âm thầm thành thẻ; dùng dấu phân cách chiếm đa số trong file, dòng khác → cảnh báo. Test ở Task 3.
5. **File hỏng/sai loại/PDF không có chữ** → thông báo lỗi tiếng Việt, không crash, không lưu bộ rỗng. Test ở Task 6.

(Bổ sung so với spec 7.4, lựa chọn của Claude: ở chế độ file, chọn dấu phân cách "chiếm đa số" theo thứ tự ưu tiên rồi áp cho cả file — tránh tiêu đề bị tách sai mà không báo.)

---

## File Structure

```
package.json, vite.config.ts, tsconfig*.json, index.html, vercel.json, README.md
src/
  main.tsx, App.tsx (router), index.css (Tailwind + design tokens)
  types.ts                      — Span, Line, ParsedQuestion, ParsedCard, Warning, Deck, Question, Card, Attempt
  import/
    common.ts                   — lineText(), normalizeDefaultColor(), isMarked helpers
    extractDocx.ts              — extractDocx(ArrayBuffer): Promise<Line[]>
    extractPdf.ts               — extractPdf(ArrayBuffer): Promise<Line[]>
    extractFile.ts              — extractFile(File): Promise<Line[]>, ImportError
    parseMcq.ts                 — parseMcq(Line[]): ParsedQuestion[]
    parseFlashcards.ts          — parseFlashcardLines(Line[]), parsePastedCards(string)
  data/
    db.ts                       — Dexie schema
    repo.ts                     — CRUD decks/questions/cards/attempts
    backup.ts                   — exportBackup(), importBackup()
  study/
    quizSession.ts              — buildQuiz(), scoreQuiz()
    cardSession.ts              — buildCardQueue()
  ui/components/*               — Button, Card, Badge, EmptyState, ConfirmDialog, Toast, AppShell
  ui/pages/
    HomePage.tsx, ImportPage.tsx, ReviewPage.tsx, DeckPage.tsx,
    QuizPage.tsx, ResultPage.tsx, FlashcardPage.tsx
tests/
  fixtures/build.ts             — sinh docx/pdf kiểm thử bằng `docx` / `pdf-lib`
  *.test.ts
data_demo/                      — file mẫu thật của người dùng (chỉ đọc)
```

## Shared types (`src/types.ts`, tạo ở Task 1)

```ts
export interface Span { text: string; bold: boolean; underline: boolean; color: string | null; highlight: boolean }
export interface Line { spans: Span[] }
export type McqWarning = 'no-answer' | 'multiple-marked' | 'answer-conflict' | 'too-few-options' | 'empty-question'
export type CardWarning = 'no-separator' | 'empty-side'
export interface ParsedQuestion { text: string; options: string[]; correctIndex: number | null; warnings: McqWarning[] }
export interface ParsedCard { front: string; back: string; warnings: CardWarning[] }
export interface Deck { id: string; name: string; type: 'mcq' | 'flashcard'; createdAt: number; updatedAt: number; sourceFileName: string | null }
export interface Question extends ParsedQuestion { id: string; deckId: string; order: number }
export interface Card { id: string; deckId: string; order: number; front: string; back: string; known: boolean; warnings: CardWarning[] }
export interface Attempt { id: string; deckId: string; date: number; score: number; total: number; wrongQuestionIds: string[] }
```

`color`: hex in hoa không `#` (vd `FF0000`), `null` = màu mặc định/auto. Sau `normalizeDefaultColor` mọi span có màu bằng màu phổ biến nhất (theo số ký tự) thành `null`.

Đáp án đúng của 3 file trắc nghiệm demo (dùng trong test): `[1,1,2,0,3,1,2,0,1,2]` (B,B,C,A,D,B,C,A,B,C). File từ vựng demo: 20 thẻ, đầu tiên `apple`/`quả táo`, cuối `morning`/`buổi sáng`.

---

### Task 1: Scaffold + types

**Files:** Create toàn bộ khung dự án, `src/types.ts`, `vercel.json`, `tests/smoke.test.ts`.

- [ ] **Step 1:** `npm create vite@latest . -- --template react-ts` trong `D:\QuizzFree` (giữ `docs/`, `data_demo/`), cài deps ở Tech Stack. Tailwind v4 qua `@tailwindcss/vite`. Vitest config: `environment: 'jsdom'`, `setupFiles` import `fake-indexeddb/auto`.
- [ ] **Step 2:** Viết `src/types.ts` như trên; `vercel.json`: `{"rewrites":[{"source":"/(.*)","destination":"/index.html"}]}`.
- [ ] **Step 3:** `tests/smoke.test.ts`: `expect(typeof DOMParser).toBe('function')`.
- [ ] **Step 4:** Run `npm test -- --run` → PASS; `npm run build` → thành công.

### Task 2: MCQ parser

**Files:** Create `src/import/common.ts`, `src/import/parseMcq.ts`; Test `tests/parseMcq.test.ts`.

**Interfaces:**
- Produces: `lineText(l: Line): string`; `parseMcq(lines: Line[]): ParsedQuestion[]`; test helper `L(...parts: (string | Partial<Span> & {text:string})[]): Line` (trong `tests/helpers.ts`).

- [ ] **Step 1: Failing tests** (`tests/parseMcq.test.ts`):
  - `basic "Câu 1:" + 4 dòng đáp án + "Đáp án: B"` → `{text:'Thủ đô…?', options:['Hồ Chí Minh','Hà Nội','Đà Nẵng','Huế'], correctIndex:1, warnings:[]}` (nhãn bị bỏ khỏi text đáp án).
  - `underline marks answer`, `bold marks answer`, `color marks answer`, `highlight marks answer`: span đáp án C có cờ → `correctIndex 2`.
  - `bold "Câu 1:" label and bold "Đáp án:" line are not marks` (dòng "Đáp án:" vắng, chỉ label câu đậm) → `correctIndex null`, warnings `['no-answer']`.
  - `all options equally bold → no-answer`.
  - `two marked → correctIndex null, ['multiple-marked']`.
  - `"Đáp án: B" but C underlined → correctIndex 1, ['answer-conflict']`.
  - `answer line variants`: `đáp án : b`, `ĐA: C.`, `Answer: d` đều nhận.
  - `inline options "A. 1   B. 2   C. 3   D. 4" on one line`, với B gạch chân → 4 đáp án, `correctIndex 1`.
  - `label alone marked` (chỉ span "C." gạch chân) → `correctIndex 2`.
  - `question numbering variants`: `Câu 2.`, `Câu hỏi 3:`, `4.`, `5)`.
  - `multi-line question and option continuation` gộp bằng dấu cách.
  - `header lines before first question ignored` — gồm dòng `Đáp án đúng ghi ở dòng "Đáp án: X" dưới mỗi câu` → kết quả chỉ chứa câu thật. (Review Focus 1)
  - `mid-sentence "A." not split`: dòng câu hỏi `Vitamin A. có trong thực phẩm nào?` và đáp án `A. Nước sôi ở 100 độ C. thường` → không sinh đáp án thừa. (Review Focus 2)
  - `too few options` (chỉ A) → `['too-few-options', ...]`; `empty question text` → `'empty-question'`.
- [ ] **Step 2:** Run `npx vitest run tests/parseMcq.test.ts` → FAIL (module not found).
- [ ] **Step 3: Implement.** Thuật toán:
  - Regex câu: `/^\s*(?:câu(?:\s*hỏi)?\s*)?(\d{1,3})\s*[.:)]\s*/i` — dòng không bắt đầu bằng "Câu" chỉ tính khi số đúng bằng (số câu trước + 1) hoặc là câu đầu và dòng tiếp theo trong vòng 3 dòng có nhãn `A`. Dòng trước câu đầu tiên bị bỏ.
  - Regex nhãn đáp án đầu dòng: `/^\s*([A-Fa-f])\s*[.):]\s+/`, phải đúng thứ tự (A trước, rồi B…). Nhãn giữa dòng: chỉ tách khi đã có nhãn đầu dòng ở cùng dòng và nhãn kế tiếp đúng thứ tự, đứng sau ≥2 khoảng trắng hoặc tab (`/(?:\s{2,}|\t)([B-F])\s*[.)]\s+/`).
  - Dòng đáp án: `/^\s*(?:đáp\s*án|đa|answer|key)\s*[:：]\s*([A-Fa-f])\b/i` → gán cho câu hiện tại, không được tính là nội dung.
  - Làm việc ở mức ký tự: trải `Line` thành mảng `{ch, flags}` để cắt span theo vị trí nhãn. Đáp án "được đánh dấu" theo một cờ `f` nếu ≥60% ký tự không phải khoảng trắng của nội dung có `f`, hoặc mọi ký tự của nhãn có `f`. Cờ = bold | underline | color≠null | highlight, xét **từng cờ riêng**; cờ nào đúng cho mọi đáp án thì bỏ qua cờ đó cho câu này.
  - Thứ tự quyết định + cảnh báo đúng như spec 7.3.
- [ ] **Step 4:** Run lại → PASS.

### Task 3: Flashcard parsers

**Files:** Create `src/import/parseFlashcards.ts`; Test `tests/parseFlashcards.test.ts`.

**Interfaces:** Produces `parseFlashcardLines(lines: Line[]): ParsedCard[]`, `parsePastedCards(text: string): ParsedCard[]`.

- [ ] **Step 1: Failing tests:**
  - `paste splits at first colon`: `"ratio : tỉ lệ: a chia b"` → `{front:'ratio', back:'tỉ lệ: a chia b', warnings:[]}`.
  - `paste trims, skips blank lines, handles CRLF`: `"apple: quả táo\r\n\r\n book :quyển sách \r\n"` → 2 thẻ.
  - `paste line without colon → warning`: `"hello"` → `{front:'hello', back:'', warnings:['no-separator']}`.
  - `paste empty side`: `": nghĩa"` → `['empty-side']`.
  - `file: dominant separator` — các dòng `apple: quả táo`, `book: quyển sách` + tiêu đề `TỪ VỰNG ANH – VIỆT` → tiêu đề có `['no-separator']`, hai thẻ đúng. (Review Focus 4)
  - `file: priority when dominant is " - "`: `well-known - nổi tiếng: dùng cho người` → `well-known` | `nổi tiếng: dùng cho người`.
  - `file: tab separator` (dòng sinh từ ô bảng 2 cột, nối bằng `\t`) → đúng thẻ.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Paste: chỉ `:`. File: ứng viên theo ưu tiên `['\t', ' - ', ' – ', ' | ', '|', '=', ':']` (` - ` và ` – ` coi là cùng nhóm); chọn ứng viên có mặt ở nhiều dòng nhất (hòa → ưu tiên cao hơn); tách tại lần xuất hiện đầu tiên; dòng không có → `no-separator`. Dòng trống bị bỏ.
- [ ] **Step 4:** Run → PASS.

### Task 4: DOCX extractor

**Files:** Create `src/import/extractDocx.ts`, `normalizeDefaultColor` trong `src/import/common.ts`, `tests/fixtures/build.ts`; Test `tests/extractDocx.test.ts`.

**Interfaces:**
- Consumes: `parseMcq`, `parseFlashcardLines` (Task 2–3).
- Produces: `extractDocx(data: ArrayBuffer): Promise<Line[]>`; `normalizeDefaultColor(lines: Line[]): Line[]`; fixture builders `buildDocx(kind): Promise<ArrayBuffer>` với `kind ∈ 'color' | 'highlight' | 'shading' | 'numbering' | 'table2x2' | 'splitRuns' | 'vocabTable'`.

- [ ] **Step 1: Failing tests:**
  - Với mỗi `data_demo/trac_nghiem_dap_an_{ben_duoi,gach_chan,in_dam}.docx`: `parseMcq(await extractDocx(buf))` có 10 câu, `correctIndex` = `[1,1,2,0,3,1,2,0,1,2]`, không câu nào có warnings; câu 1 text `Thủ đô của Việt Nam là thành phố nào?`.
  - `data_demo/tu_vung_anh_viet.docx` → `parseFlashcardLines` cho 20 thẻ không cảnh báo + 1 dòng tiêu đề có `no-separator` + dòng `Định dạng: tiếng Anh: tiếng Việt` (chấp nhận là thẻ, người dùng xóa ở màn xem lại).
  - Fixtures: `color` (đáp án đúng `FF0000`, chữ khác `000000`/auto) → đúng đáp án; `highlight` (`w:highlight`), `shading` (`w:shd fill`) → đúng; `numbering` (câu dùng danh sách số tự động `Câu %1:`, đáp án danh sách `%1.` kiểu `upperLetter`) → nhãn được chèn lại, đúng đáp án; `table2x2` (A/B ở hàng 1, C/D hàng 2) → 4 đáp án đúng thứ tự; `splitRuns` (`B`, `. `, `Hà Nội` 3 run, chỉ run cuối gạch chân) → đúng (Review Focus 3); `vocabTable` (bảng 2 cột) → thẻ đúng.
  - `normalizeDefaultColor`: màu phổ biến nhất thành `null`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** jszip đọc `word/document.xml`, `word/numbering.xml`, `word/styles.xml`; `DOMParser` (namespace `w`). Duyệt `w:body` theo thứ tự: `w:p` → 1 Line; `w:tbl` → mỗi ô là các Line theo thứ tự hàng→cột, riêng bảng đúng 2 cột thì mỗi hàng thành 1 Line nối hai ô bằng span `\t`. Định dạng run = style của paragraph/character (`w:rStyle`, `w:pStyle` từ styles.xml, mức đơn giản: b/u/color) ghi đè bởi `w:rPr` trực tiếp; `w:b w:val="0"`/`false` = tắt; `w:u w:val="none"` = không gạch; `w:color w:val="auto"` = null; highlight = `w:highlight` khác `none` hoặc `w:shd` có `w:fill` khác `auto`/`FFFFFF`. `w:tab` → `\t`, `w:br` → dấu cách. Numbering: đếm theo `numId`+`ilvl`, render `lvlText` với `numFmt` `decimal|upperLetter|lowerLetter` (khác → bỏ nhãn), thêm span nhãn không định dạng ở đầu Line. Cuối cùng `normalizeDefaultColor`.
- [ ] **Step 4:** Run → PASS.

### Task 5: PDF extractor

**Files:** Create `src/import/extractPdf.ts`; mở rộng `tests/fixtures/build.ts`; Test `tests/extractPdf.test.ts`.

**Interfaces:** Produces `extractPdf(data: ArrayBuffer): Promise<Line[]>`; fixture `buildPdf(kind: 'color' | 'highlightAnnot' | 'noText'): Promise<ArrayBuffer>`.

- [ ] **Step 1: Failing tests:**
  - 3 file PDF trắc nghiệm demo → như Task 4 (10 câu, `[1,1,2,0,3,1,2,0,1,2]`, không cảnh báo, giữ dấu tiếng Việt).
  - `tu_vung_anh_viet.pdf` → 20 thẻ giống docx.
  - Fixture `color` (pdf-lib, chữ ASCII, đáp án đỏ) → đúng; `highlightAnnot` (annotation `/Highlight` phủ lên đáp án C) → `correctIndex 2`; `noText` (trang chỉ có hình) → trả `[]`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Dùng `pdfjs-dist` (trong test: `pdfjs-dist/legacy/build/pdf.mjs`; trong trình duyệt: worker qua `?url` import của Vite — tách bằng một hàm `loadPdfjs()`). Mỗi trang:
  - `getOperatorList()` trước, rồi `getTextContent()`; tên font thật qua `page.commonObjs.get(item.fontName).name` → bold nếu khớp `/bold|black|heavy|semibold|demi/i`.
  - Gom item thành dòng theo `transform[5]` (sai số ≤ 0.5 × chiều cao chữ), sắp theo x; khoảng hở > 2× độ rộng dấu cách → chèn 2 dấu cách (để nhãn inline tách được).
  - Duyệt operator list theo dõi CTM (`save/restore/transform`), màu tô (`setFillRGBColor`, `setFillGray`, `setFillCMYKColor`), text matrix (`beginText/setTextMatrix/moveText/nextLine/setLeading`) để lấy vị trí + màu của mỗi `showText`; gán màu cho item textContent có gốc gần nhất (≤ 2pt). Thu `constructPath` (rectangle/line) có độ cao ≤ 2pt: nằm trong khoảng [baseline − 3pt, baseline + 1pt] và phủ ≥ 50% bề rộng ký tự → underline; hình chữ nhật tô màu khác trắng phủ chữ → highlight.
  - `getAnnotations()`: `Highlight` → highlight, `Underline` → underline cho chữ nằm trong `quadPoints`/`rect`.
  - Ánh xạ cờ ở mức item; ký tự trong item thừa hưởng cờ. `normalizeDefaultColor` cuối.
- [ ] **Step 4:** Run → PASS. Nếu underline demo không nằm trong vùng ngưỡng trên, đo vị trí thật từ file demo và điều chỉnh ngưỡng (ghi giá trị đã chọn vào comment).

### Task 6: extractFile + lỗi thân thiện

**Files:** Create `src/import/extractFile.ts`; Test `tests/extractFile.test.ts`.

**Interfaces:** Produces `class ImportError extends Error { code: 'unsupported-type' | 'legacy-doc' | 'corrupt' | 'no-text' | 'too-large' }`, `extractFile(file: File): Promise<Line[]>`, `importErrorMessage(e: ImportError): string` (tiếng Việt).

- [ ] **Step 1: Failing tests:** `.txt` → `unsupported-type`; `.doc` → `legacy-doc`; bytes ngẫu nhiên tên `x.docx` → `corrupt`; `x.pdf` hỏng → `corrupt`; PDF `noText` → `no-text`; file > 20 MB → `too-large`; demo `.docx` → trả Lines. Thông điệp ví dụ `no-text`: `"File PDF này không có chữ (có thể là bản scan). Hiện chưa hỗ trợ PDF dạng ảnh."` (Review Focus 5)
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement theo đuôi file + bắt lỗi jszip/pdfjs. **Step 4:** Run → PASS.

### Task 7: Data layer + backup

**Files:** Create `src/data/db.ts`, `src/data/repo.ts`, `src/data/backup.ts`; Test `tests/data.test.ts`.

**Interfaces:** Produces
- `createDeck(input: {name; type; sourceFileName; questions?: ParsedQuestion[]; cards?: ParsedCard[]}): Promise<Deck>`
- `listDecks(): Promise<DeckSummary[]>` với `DeckSummary = Deck & { itemCount: number; knownCount: number; unresolvedCount: number; lastScore: {score,total} | null }`
- `getDeck(id)`, `renameDeck(id, name)`, `deleteDeck(id)` (xóa cascade), `getQuestions(deckId)`, `getCards(deckId)`, `upsertQuestion(q: Question)`, `upsertCard(c: Card)`, `deleteItem(kind: 'question'|'card', id)`, `setCardKnown(id, known)`, `saveAttempt(a: Omit<Attempt,'id'>)`
- `exportBackup(): Promise<BackupFile>` với `BackupFile = { app: 'QuizzFree'; version: 1; exportedAt: number; decks; questions; cards; attempts }`
- `importBackup(data: unknown, mode: 'merge' | 'replace'): Promise<{ decks: number }>` — id: `crypto.randomUUID()`.

- [ ] **Step 1: Failing tests:** tạo/đọc/xóa cascade; `listDecks` đếm `unresolvedCount` khi `correctIndex null`; export → `importBackup(merge)` nhân đôi số bộ, bộ trùng tên có hậu tố ` (khôi phục)`, id mới; `replace` thay toàn bộ; dữ liệu sai (`{}`, `app` khác, `version` 2) → throw `Error` thông điệp `"File sao lưu không hợp lệ"`, DB không đổi.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (Dexie tables `decks, questions(deckId), cards(deckId), attempts(deckId)`; replace/merge trong một transaction). **Step 4:** PASS.

### Task 8: Logic phiên học

**Files:** Create `src/study/quizSession.ts`, `src/study/cardSession.ts`; Test `tests/study.test.ts`.

**Interfaces:** Produces
- `buildQuiz(questions: Question[], opts: {shuffleQuestions: boolean; shuffleOptions: boolean; onlyIds?: string[]}, rng?: () => number): QuizItem[]` với `QuizItem = { questionId; text; options: string[]; correctIndex: number }` (đã hoán vị, correctIndex theo thứ tự mới; bỏ câu `correctIndex null`).
- `scoreQuiz(items: QuizItem[], answers: (number | null)[]): { score; total; wrongQuestionIds: string[] }`.
- `buildCardQueue(cards: Card[], opts: {shuffle: boolean; onlyUnknown: boolean; reverse: boolean}, rng?): {cardId; front; back}[]` (reverse = đổi mặt).

- [ ] **Step 1: Failing tests:** câu chưa có đáp án bị loại; shuffleOptions với rng cố định giữ đúng đáp án (`options[correctIndex]` bằng văn bản đáp án gốc); `onlyIds` lọc câu sai; score/wrongIds đúng, câu bỏ trống tính sai; card `onlyUnknown`, `reverse`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (Fisher–Yates với `rng`). **Step 4:** PASS.

### Task 9: UI nền + Trang chủ + Import + Xem lại

**Files:** Create `src/index.css`, `src/App.tsx`, `src/ui/components/*`, `src/ui/pages/{HomePage,ImportPage,ReviewPage}.tsx`; Test `tests/ui/importFlow.test.tsx` (@testing-library/react).

**Design (lựa chọn của Claude):** nền sáng `#F7F7FB`, màu chính tím-indigo `#5B5BD6`, đúng `#16A34A`, sai `#DC2626`, cảnh báo `#F59E0B` (nền `#FEF3C7`); font `Be Vietnam Pro` (Google Fonts, hỗ trợ tiếng Việt tốt); thẻ bo 16px, bóng nhẹ; nút lớn bo tròn; hỗ trợ dark mode theo hệ thống. Thanh trên cùng: logo chữ "QuizzFree" + nút "Import". Trên mobile, nút hành động chính dính đáy màn hình.

Routes: `/` Home, `/import` Import, `/review` Review (dữ liệu nháp giữ trong state/router state), `/deck/:id`, `/deck/:id/quiz`, `/deck/:id/result`, `/deck/:id/cards`.

- [ ] **Step 1: Failing UI tests:** Home trống hiển thị "Chưa có bộ nào" + nút "Import file"; ImportPage chọn "Thẻ ghi nhớ" → tab "Dán chữ" → dán `apple: quả táo\nhello` → bấm "Tách thẻ" → ReviewPage có 2 dòng, dòng `hello` có nhãn cảnh báo "Thiếu dấu :"; bấm "Lưu" → về Home thấy bộ "Bộ thẻ mới" 2 thẻ. Lọc "Chỉ xem mục có cảnh báo" ẩn dòng đúng. Upload file trả `ImportError` → hiện thông điệp tiếng Việt.
- [ ] **Step 2:** FAIL. **Step 3:** Implement:
  - Home: nút "Tạo bộ trống" (chọn loại + tên → `createDeck` rỗng → mở `/deck/:id`); lưới thẻ bộ (tên, nhãn loại, số mục, tiến độ: `% đã thuộc` hoặc `điểm gần nhất`, chấm vàng nếu `unresolvedCount>0`), menu ⋯ (đổi tên, xóa có xác nhận), khu "Sao lưu / Khôi phục" (tải JSON, chọn file + hỏi Gộp/Thay thế).
  - Import: bước 1 chọn chế độ (2 thẻ lớn có icon); bước 2 vùng kéo-thả/chọn file (`.docx,.pdf`) — với thẻ ghi nhớ thêm tab "Dán chữ" (textarea, gợi ý `từ : nghĩa`); tên bộ; nút xử lý có trạng thái đang tải.
  - Review: đếm "n câu · m cảnh báo"; mỗi câu là thẻ có ô sửa câu hỏi, các đáp án là nút chạm để chọn đúng (viền xanh), sửa/xóa đáp án, xóa câu; cảnh báo hiển thị nhãn tiếng Việt (`no-answer` "Chưa có đáp án đúng", `multiple-marked` "Nhiều đáp án được đánh dấu", `answer-conflict` "Dòng 'Đáp án' khác với đáp án được đánh dấu", `too-few-options` "Ít hơn 2 đáp án", `empty-question` "Câu hỏi trống", `no-separator` "Thiếu dấu :" (chế độ dán) / "Không tách được từ – nghĩa" (file), `empty-side` "Thiếu từ hoặc nghĩa"); sửa xong cảnh báo tương ứng tự hết. Nút "Lưu bộ" dính đáy.
- [ ] **Step 4:** PASS; `npm run build` OK.

### Task 10: Chi tiết bộ, làm trắc nghiệm, kết quả, lật thẻ

**Files:** Create `src/ui/pages/{DeckPage,QuizPage,ResultPage,FlashcardPage}.tsx`; Test `tests/ui/studyFlow.test.tsx`.

**Interfaces:** Consumes repo (Task 7), `buildQuiz/scoreQuiz/buildCardQueue` (Task 8), editor thẻ câu hỏi dùng lại từ ReviewPage (tách component `QuestionEditor`, `CardEditor` ở Task 9).

- [ ] **Step 1: Failing tests:** bộ 2 câu → bấm "Bắt đầu" (tùy chọn xáo tắt) → chọn sai câu 1 → hiện "Sai" + tô xanh đáp án đúng → "Tiếp" → chọn đúng câu 2 → trang kết quả "1/2", liệt kê câu 1, nút "Làm lại câu sai" mở quiz chỉ 1 câu; attempt được lưu. Bộ thẻ 2 thẻ → chạm lật hiện nghĩa → "Đã thuộc" / "Chưa thuộc" → hết lượt hiện "Ôn lại thẻ chưa thuộc (1)".
- [ ] **Step 2:** FAIL. **Step 3:** Implement:
  - DeckPage: header (tên, loại, số mục, cảnh báo "n câu chưa có đáp án — sẽ bị bỏ qua khi làm bài"), danh sách có sửa inline, nút "+ Thêm câu/thẻ", công tắc xáo câu/xáo đáp án (hoặc xáo thẻ/đảo mặt), nút "Bắt đầu" dính đáy.
  - QuizPage: thanh tiến độ, câu hỏi chữ lớn, 2–6 nút đáp án full-width (mỗi đáp án một màu viền nhẹ khác nhau), phản hồi tức thì (rung nhẹ màu + biểu tượng), phím tắt 1–6/Enter trên máy tính.
  - ResultPage: vòng tròn điểm %, danh sách câu sai (câu, bạn chọn, đáp án đúng), 2 nút làm lại.
  - FlashcardPage: thẻ lớn lật 3D (CSS `transform: rotateY`), chạm/Space để lật, vuốt trái = chưa thuộc, phải = đã thuộc (kèm nút), bộ đếm "3/20".
- [ ] **Step 4:** PASS; `npm run build` OK.

### Task 11: Kiểm tra thực tế + README deploy

**Files:** Create `README.md`.

- [ ] **Step 1:** `npm test -- --run` toàn bộ → PASS; `npm run build` → OK.
- [ ] **Step 2:** `npm run dev`, mở trình duyệt (khung 390px và 1280px): import lần lượt 8 file trong `data_demo/` → 3 bộ trắc nghiệm 10 câu đúng đáp án, không cảnh báo (cả bản PDF); từ vựng 20 thẻ + 1–2 dòng tiêu đề bị cảnh báo/xóa được; làm một bài quiz và một lượt thẻ; sao lưu rồi khôi phục (Gộp). Ghi lại mọi lỗi và sửa.
- [ ] **Step 3:** README (tiếng Việt): chạy local (`npm i`, `npm run dev`), định dạng file hỗ trợ (ví dụ từng kiểu đánh dấu), deploy Vercel (import repo, framework Vite, build `npm run build`, output `dist`), ghi chú Render dành cho backend AI sau này, dữ liệu nằm trong trình duyệt → hãy sao lưu.

---

## Addendum (2026-12-09) — spec §10

- **Types:** `Line` thêm `list?: { label: string }` (nhãn đánh số tự động, KHÔNG nằm trong `spans`). `parseMcq` chèn `label + ' '` vào đầu dòng trước khi phân tích; `parseFlashcardLines` dùng `list` để biết dòng đánh số.
- **Task 3+:** `parseFlashcardLines` — chế độ dấu phân cách khi nhóm tốt nhất có mặt ở ≥ 50% dòng; ngược lại chế độ cặp dòng (spec §10.1). Tests: `pair mode with list lines` (tiêu đề + 2 cặp có `list`) → 2 thẻ, bỏ tiêu đề; `pair mode without list, odd count` → bỏ dòng đầu.
- **Task 4+:** demo `Bài 1. hán tự 人 (Nhân - Người).docx` → 26 thẻ, thẻ 1 `{front:'인간 (人間)', back:'[Nhân gian] Con người, loài người (사람이라는 존재, 특히 사회적 관계 속의 사람)'}`, thẻ cuối front `연예인 (演藝人)`.
- **Task 7 (thay thế):** `src/data/store.ts` — interface `Store` + `LocalStore(userId)` dùng `localStorage` (một JSON blob/user); `repo.ts` giữ nguyên chữ ký hàm nhưng hoạt động trên store của user hiện tại (`setActiveUser(userId)`). Bỏ Dexie.
- **Task 7b — Auth:** `src/auth/auth.ts`: `register({username, displayName, password}): Promise<User>`, `login(username, password): Promise<User>`, `logout()`, `currentUser(): User | null`, `class AuthError { code: 'username-taken' | 'invalid-username' | 'weak-password' | 'wrong-credentials' }`; `User = { id, username, displayName, createdAt, onboarded: boolean }`, `markOnboarded(userId)`. PBKDF2 100k vòng. Tests: đăng ký → đăng nhập đúng/sai; trùng tên (không phân biệt hoa thường); mật khẩu < 6; không lưu mật khẩu gốc trong localStorage; dữ liệu 2 user tách biệt.
- **Task 9+:** trang `/login`, `/register` (form đẹp, hiện lỗi tiếng Việt), route guard (chưa đăng nhập → `/login`), `/welcome` onboarding 3 màn (spec §10.4), avatar chữ cái + menu (Hướng dẫn, Sao lưu, Đăng xuất).
