# QuizzFree — Thiết kế giai đoạn 2: Server + MongoDB + quét bằng AI (Gemini)

Ngày: 2026-12-09 · Nối tiếp `2026-12-09-quizzfree-design.md`

## 1. Mục đích và lý do

Bản đầu lưu mọi thứ trong localStorage. Dữ liệu chỉ nằm trên một trình duyệt, còn "tài khoản" chỉ tách dữ liệu trên máy đó. Người dùng muốn **luồng hoàn chỉnh**:

- Tài khoản thật trên server.
- Bộ đề, câu hỏi, thẻ và lịch sử làm bài của **từng tài khoản** lưu trong **MongoDB**, đăng nhập ở máy nào cũng thấy.
- Thêm **quét file bằng AI**: người dùng gõ yêu cầu (ví dụ "lấy từ tiếng Nhật và nghĩa tiếng Việt, bỏ phần ví dụ"), AI đọc file và trả về câu hỏi hoặc thẻ. Cách này giúp với những file mà bộ tách theo quy tắc không xử lý được, kể cả PDF scan hay ảnh chụp đề.

## 2. Quyết định của người dùng

| Chủ đề | Quyết định |
|---|---|
| Cơ sở dữ liệu | MongoDB (Atlas) |
| Dữ liệu localStorage hiện có | **Bỏ hẳn**. Không chuyển lên server, không đọc nữa |
| Model AI | **Gemini Flash** qua Gemini API (key tạo ở Google AI Studio; gói Google AI Plus không cấp API key) |
| Cách đọc file khi quét AI | **Cách C**: file có chữ thì gửi phần chữ đã trích (kèm đánh dấu gạch chân / đậm / màu); file không có chữ (scan, ảnh) hoặc khi người dùng bật "Đọc như ảnh" thì gửi nguyên file |
| Giới hạn | **5 lần quét AI mỗi ngày cho mỗi tài khoản** |
| Hosting | Frontend ở Vercel, backend ở Render (như đã định từ đầu) |

## 3. Mục tiêu

1. **Đăng ký / đăng nhập trên server.**
   - Tên hiển thị + tên đăng nhập + mật khẩu, cùng quy tắc với bản đầu: tên `a-z 0-9 . _ -` dài 3–32 ký tự, mật khẩu ≥ 6 ký tự.
   - Đăng xuất được. Phiên đăng nhập giữ trong 30 ngày.
   - Onboarding vẫn hiện ở lần đăng nhập đầu tiên, và cờ "đã xem" lưu trên server.
2. **Dữ liệu theo tài khoản trên MongoDB.**
   - Gồm bộ, câu hỏi, thẻ (kể cả trạng thái "đã thuộc") và các lần làm bài.
   - Mọi truy vấn trên server đều lọc theo người dùng của phiên. Không ai đọc hoặc sửa được dữ liệu của người khác.
3. **Mọi tính năng hiện có giữ nguyên hành vi**, chỉ đổi chỗ lưu. Cụ thể:
   - Import theo quy tắc (vẫn chạy trong trình duyệt) và màn hình Xem lại.
   - Làm bài với 4 dạng câu hỏi, lật thẻ, sửa / thêm / xóa.
   - Sao lưu / khôi phục JSON: xuất từ server, nhập vào server.
4. **Quét bằng AI** ở trang Import.
   - Người dùng chọn chế độ (Trắc nghiệm / Thẻ ghi nhớ), chọn file và gõ yêu cầu (tùy chọn, có gợi ý mẫu).
   - Kết quả đi vào đúng màn hình **Xem lại** hiện có, kèm cảnh báo như import thường.
5. **Giới hạn 5 lần/ngày** trên server.
   - Ngày tính theo giờ Việt Nam (UTC+7), đặt lại lúc 0:00.
   - Chỉ trừ lượt khi gọi Gemini thành công.
   - Giao diện hiện số lượt còn lại, và báo rõ khi hết lượt.

## 4. Không làm (non-goals)

- Đăng nhập bằng email / Google, quên mật khẩu, đổi mật khẩu.
- Chuyển dữ liệu localStorage cũ lên server.
- Dùng offline hoặc đồng bộ khi mất mạng. App cần mạng để dùng.
- Gemini Pro, chọn model, hoặc để người dùng nhập key riêng.
- Chia sẻ bộ giữa các tài khoản, phòng chơi nhiều người.
- Trang quản trị.

## 5. Anti-goals

- **API key Gemini, chuỗi kết nối MongoDB hoặc secret phiên lộ ra trình duyệt hay lên git.**
- Một tài khoản đọc hoặc sửa được dữ liệu của tài khoản khác.
- Kết quả AI được lưu thẳng mà không qua màn hình Xem lại. AI có thể sai; người dùng phải thấy và sửa được trước khi lưu, giống quy tắc "không âm thầm sai đáp án" của bản đầu.
- Người dùng vượt giới hạn 5 lần bằng cách gọi API trực tiếp. Giới hạn phải chặn ở server, không chỉ ẩn nút.
- Sửa dữ liệu trên giao diện trông như đã lưu nhưng thực ra mất. Lỗi mạng hoặc server phải hiện ra (dùng lại `ErrorBanner`).

## 6. Cách đã cân nhắc

**Đọc file cho AI:**
- (A) Chỉ gửi chữ: rẻ, nhưng không đọc được file scan.
- (B) Luôn gửi nguyên file: đọc mọi thứ, nhưng tốn và chậm.
- (C) Kết hợp: **người dùng chọn**.

**Cookie phiên khi frontend (vercel.app) và API (onrender.com) khác tên miền:**
- Cookie khác miền bị Safari và nhiều trình duyệt chặn.
- Chọn cách: **Vercel chuyển tiếp `/api/*` sang Render** (rewrite). Trình duyệt chỉ thấy một tên miền, nên cookie `httpOnly` hoạt động bình thường. Khi chạy local, dùng proxy của Vite.
- Đã loại: JWT lưu ở localStorage (dễ bị đánh cắp qua XSS), và cookie `SameSite=None` (bị chặn trên Safari).
- **Ngoại lệ cho quét AI** *(quyết định của tôi)*: proxy của Vercel giới hạn kích thước yêu cầu và thời gian chờ thấp hơn mức cần (file tới 15 MB, AI có thể chạy vài phút). Vì vậy riêng việc quét đi **thẳng tới Render**:
  1. Trình duyệt xin một "vé quét" qua proxy (`POST /api/ai/ticket`). Vé ký bằng `SESSION_SECRET`, hạn 5 phút, dùng 1 lần.
  2. Trình duyệt gửi file thẳng tới `https://<render>/api/ai/scan`, kèm vé trong header.
  3. Render chỉ cho phép CORS từ tên miền frontend. Cookie phiên không phải đi khác miền.
- **Máy chủ ngủ:** khi mở app, frontend gọi `GET /api/health` để đánh thức Render sớm.
- **IP thật cho giới hạn đăng nhập:** lấy từ `x-forwarded-for` do Vercel gắn (chỉ tin 1 lớp proxy).

**Thư viện MongoDB:** driver chính thức `mongodb`, kiểu dữ liệu viết bằng TypeScript. Không dùng Mongoose vì ít collection, thêm một lớp không cần thiết. (Quyết định của tôi.)

## 7. Kiến trúc

```
Trình duyệt (Vercel)                       Render                      Dịch vụ ngoài
React app ── fetch /api/* (cookie) ──▶  Vercel rewrite ──▶ Node API ──▶ MongoDB Atlas
  - tách file theo quy tắc (giữ nguyên)                        │
  - trích chữ + đánh dấu cho AI                               └──▶ Gemini API (Flash)
```

- **Thư mục `server/`** trong cùng repo: Node + TypeScript, framework Express (quyết định của tôi: phổ biến, dễ deploy trên Render).
  - Kiểu dữ liệu `types.ts` và các hàm cảnh báo `validate.ts` dùng chung với frontend, không chép lại.
- **Biến môi trường trên Render:** `MONGODB_URI`, `GEMINI_API_KEY`, `SESSION_SECRET`. Có file `server/.env.example` không chứa giá trị thật; `.env` nằm trong `.gitignore`.
- **Frontend:** `src/data/repo.ts` giữ nguyên tên hàm và kiểu trả về, bên trong đổi sang gọi API. `src/auth` gọi API thay cho localStorage. Bỏ `LocalStore` và mã băm mật khẩu phía trình duyệt.

### 7.1 Dữ liệu (MongoDB)

| Collection | Trường chính | Index |
|---|---|---|
| `users` | `_id`, `username` (duy nhất, chữ thường), `displayName`, `passwordHash`, `onboarded`, `createdAt` | `username` unique |
| `decks` | `_id`, `userId`, `name`, `type`, `sourceFileName`, `createdAt`, `updatedAt` | `userId` |
| `questions` | `_id`, `userId`, `deckId`, `order`, `text`, `options`, `correctIndex`, `warnings` | `deckId, order` |
| `cards` | `_id`, `userId`, `deckId`, `order`, `front`, `back`, `known`, `warnings` | `deckId, order` |
| `attempts` | `_id`, `userId`, `deckId`, `date`, `score`, `total`, `wrongQuestionIds` | `deckId, date` |
| `aiUsage` | `userId`, `day` (`YYYY-MM-DD` giờ VN), `count` | `userId, day` unique |

- Mỗi document đều có `userId`. Mọi truy vấn dùng `userId` lấy từ phiên, không lấy từ dữ liệu gửi lên.
- Xóa bộ thì xóa luôn câu hỏi, thẻ và lần làm bài của bộ đó.

### 7.2 API

Tất cả nằm dưới `/api`, dùng JSON, cần đăng nhập trừ các route đăng ký / đăng nhập.

- **Tài khoản:**
  - `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`
  - `GET /auth/me`, `POST /auth/onboarded`
- **Bộ:**
  - `GET /decks`: trả danh sách kèm số mục, số đã thuộc, số cảnh báo và điểm gần nhất, đúng như `DeckSummary` hiện có.
  - `POST /decks`: tạo bộ kèm toàn bộ câu hỏi / thẻ lấy từ màn hình Xem lại.
  - `GET /decks/:id`, `PATCH /decks/:id` (đổi tên), `DELETE /decks/:id`
- **Câu hỏi và thẻ:**
  - `GET /decks/:id/items`
  - `PUT /questions/:id`, `PUT /cards/:id`: tạo mới hoặc ghi đè.
  - `DELETE /questions/:id`, `DELETE /cards/:id`
  - `PATCH /cards/:id/known`
- **Làm bài:** `POST /attempts`
- **Sao lưu:** `GET /backup`, `POST /backup?mode=merge|replace`. Giữ nguyên định dạng file `BackupFile` hiện có.
- **AI:**
  - `GET /ai/quota`: trả `{ used, limit: 5, resetsAt }`.
  - `POST /ai/scan`: gửi multipart gồm `mode`, `prompt`, và **một trong hai**: `lines` (chữ đã trích kèm đánh dấu) hoặc `file` (PDF / ảnh, tối đa 15 MB).

**Lỗi:** dạng `{ error: { code, message } }`, `message` bằng tiếng Việt để giao diện hiện thẳng.

| Mã HTTP | Ý nghĩa |
|---|---|
| 401 | Chưa đăng nhập hoặc hết phiên. Giao diện chuyển về trang đăng nhập |
| 404 | Không có, hoặc không phải của bạn (không phân biệt hai trường hợp) |
| 409 | Tên đăng nhập đã có người dùng |
| 413 | File quá lớn |
| 429 | Hết lượt quét AI, hoặc đăng nhập sai quá nhiều lần |
| 502 | AI lỗi hoặc trả kết quả không đọc được (không trừ lượt) |

### 7.3 Bảo mật

- **Mật khẩu:** băm bằng bcrypt.
- **Phiên đăng nhập:** token ký bằng `SESSION_SECRET`, đặt trong cookie `httpOnly`, `Secure`, `SameSite=Lax`, hạn 30 ngày.
- **Chống dò mật khẩu:** giới hạn số lần đăng nhập sai theo IP và theo tên đăng nhập.
- **Kiểm tra đầu vào:** kiểm tra hình dạng mọi body bằng schema. Giới hạn kích thước: JSON 5 MB, file AI 15 MB.

## 8. Quét bằng AI

### 8.1 Luồng trên giao diện

Trang Import có thêm một tab **"Quét bằng AI"** cạnh "Tải file" và "Dán chữ".

1. Người dùng chọn chế độ (Trắc nghiệm / Thẻ ghi nhớ).
2. Chọn file: `.docx`, `.pdf`, hoặc ảnh `.jpg` / `.png`.
3. Ô **"Yêu cầu cho AI"** có thể để trống, kèm 2–3 gợi ý bấm để điền. Ví dụ:
   - Thẻ ghi nhớ: "Lấy từ và nghĩa tiếng Việt, bỏ ví dụ".
   - Trắc nghiệm: "Đáp án đúng là chữ màu đỏ".
4. Công tắc **"Đọc như ảnh"**, chỉ hiện với PDF.
5. Dòng chữ **"Còn N/5 lượt hôm nay"**.
6. Dòng lưu ý nhỏ: nội dung file được gửi cho Google Gemini để xử lý.

Bấm **"Quét"**:
- Trong lúc chờ, hiện trạng thái đang quét và nút hủy.
- Có kết quả thì chuyển sang màn hình Xem lại. Tên bộ lấy theo tên file. Thêm thông báo: "Kết quả do AI tạo, hãy kiểm tra trước khi lưu."

**Gửi gì cho AI (cách C):**
- `.docx`, hoặc PDF có chữ mà không bật "Đọc như ảnh": trình duyệt trích `Line[]` bằng code hiện có, rồi gửi dạng chữ có thẻ đánh dấu, ví dụ `[u]gạch chân[/u]`, `[b]đậm[/b]`, `[c=#ff0000]màu[/c]`, `[h]tô nền[/h]`. Nhờ vậy AI vẫn thấy được đáp án đánh dấu.
- PDF không có chữ, PDF bật "Đọc như ảnh", hoặc ảnh: gửi nguyên file.
- Trước đây PDF không có chữ báo lỗi `no-text`. Giờ ở tab AI thì tự chuyển sang gửi file; ở tab "Tải file" thì lời báo lỗi gợi ý dùng "Quét bằng AI".

### 8.2 Phía server

**Gọi Gemini:**
- Model Flash hiện hành. Tên model đặt trong cấu hình; lúc code sẽ lấy tên đúng từ tài liệu Google.
- Dùng SDK chính thức `@google/genai`.
- Yêu cầu trả **JSON theo schema** (structured output):
  - Trắc nghiệm: `{ questions: [{ text, options: string[2..6], correctIndex: number|null }] }`
  - Thẻ: `{ cards: [{ front, back }] }`
- Prompt hệ thống cố định, gồm:
  - mô tả chế độ;
  - ý nghĩa các thẻ đánh dấu;
  - quy tắc "không chắc đáp án thì để `null`, không tự bịa đáp án";
  - quy tắc "giữ nguyên chữ gốc, không dịch, không sửa trừ khi người dùng yêu cầu".
- Yêu cầu của người dùng được nối vào như **chỉ dẫn thêm**, giới hạn 500 ký tự. Không cho phép nó thay prompt hệ thống.

**Xử lý kết quả:**
- Server kiểm tra lại kết quả theo schema.
- Frontend tính cảnh báo bằng `questionWarnings` / `cardWarnings` hiện có, nên câu `correctIndex: null` vẫn được tô vàng.

**Giới hạn lượt:**
- Giữ chỗ 1 lượt bằng phép cập nhật nguyên tử **trước** khi gọi Gemini (chỉ thành công nếu `count < 5`), nên yêu cầu thứ 6 bị từ chối kể cả khi gửi đồng thời. Trong lúc đang quét, lượt đó hiện là đã dùng.
- Gọi lỗi, kết quả rỗng / không hợp lệ, hoặc người dùng bấm **Hủy** (server hủy luôn lời gọi Gemini): **trả lại lượt**. *(Quyết định của tôi.)*

**File dài** *(quyết định của tôi)*:
- Một lần quét = 1 lượt, dù file dài.
- Gửi chữ: server chia thành các đoạn khoảng 400 dòng, cắt tại dòng bắt đầu câu hỏi / thẻ gần nhất để không cắt đôi một câu. Gọi song song tối đa 2 đoạn, rồi ghép lại theo thứ tự.
- Đoạn nào lỗi thì vẫn trả phần đọc được, kèm thông báo trên màn Xem lại: "AI không đọc được N đoạn (khoảng dòng X–Y)". Chỉ khi mọi đoạn đều lỗi mới báo lỗi và trả lại lượt.
- Gửi nguyên file (PDF / ảnh): tối đa **30 trang**. Dài hơn thì báo người dùng tách file.
- Thời gian chờ 90 giây tính **cho từng đoạn**.

**Thời gian chờ:**
- Chờ Gemini tối đa 90 giây, quá thì trả 502.
- Kết quả rỗng (0 câu hoặc 0 thẻ) báo "AI không tìm thấy nội dung phù hợp", không trừ lượt.

### 8.3 Model và hạn mức (theo hạn mức miễn phí hiện có của key, 2026-12-09)

| Vai trò | Model | Mỗi phút | Token / phút | Mỗi ngày |
|---|---|---|---|---|
| Chính | Gemini 3.8 Flash | 5 | 250K | 20 |
| Dự phòng | Gemini 3.5 Flash Lite | 15 | 250K | 500 |

- Gọi model chính trước. Nếu Google báo hết hạn mức (429) hoặc quá tải thì tự chuyển sang model dự phòng.
- Màn Xem lại ghi "Đã quét bằng bản Lite" để người dùng biết cần kiểm tra kỹ hơn.
- Tên model đặt trong biến môi trường `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL`, để đổi model mà không phải sửa code. Tên chính xác (id API) lấy từ tài liệu Google lúc code.
- Hạn mức 20 lượt/ngày của model chính tính theo **lượt gọi API** cho cả dự án, không theo lượt quét. Vì vậy đoạn chữ khi chia nhỏ lấy khoảng **400 dòng** thay vì 150, để file bình thường chỉ tốn 1 lần gọi.
- Gửi song song tối đa **2 đoạn**, cho vừa giới hạn 5 lần gọi/phút.

### 8.4 Đăng ký mở

Ai cũng đăng ký được (quyết định của người dùng). Để một người không thể làm hết hạn mức của mọi người:
- Mỗi IP tạo tối đa 3 tài khoản/ngày.
- Trần chung **30 lượt quét/ngày cho toàn hệ thống**. Chạm trần thì báo: "AI đã hết lượt chung hôm nay, thử lại ngày mai."
- Giá trị trần đặt trong biến môi trường `AI_GLOBAL_DAILY_LIMIT`.

## 9. Ràng buộc đã biết

- **Render bản miễn phí ngủ sau khoảng 15 phút không có ai dùng**, và lần gọi đầu mất khoảng 30–60 giây để khởi động lại. Giao diện hiện "Đang khởi động máy chủ…" khi yêu cầu đầu tiên chậm, thay vì trông như bị treo.
- **Hạn mức miễn phí của Gemini API** giới hạn số lần gọi mỗi phút / ngày, và Google có thể dùng dữ liệu gửi lên. Đã ghi lưu ý trên giao diện. Muốn tránh thì bật billing ở Google.
- **Atlas M0 (miễn phí) có 512 MB**, dư cho dùng cá nhân.

## 10. Kiểm thử

**Server:**
- Test bằng MongoDB chạy trong bộ nhớ (`mongodb-memory-server`) và gọi HTTP thật vào app.
- Gemini được thay bằng bản giả qua một interface `AiScanner`, nên test không tốn lượt và không cần key.
- Bắt buộc có test cho:
  - người dùng A không đọc / sửa / xóa được dữ liệu của B;
  - lượt AI thứ 6 bị từ chối, kể cả khi gửi đồng thời;
  - lỗi AI không trừ lượt;
  - cookie phiên đúng cờ.

**Frontend:**
- Các test UI hiện có chạy với một backend giả trong bộ nhớ, cài vào `repo` thay cho fetch thật.
- Thêm test luồng quét AI: quét, sang màn Xem lại, thấy cảnh báo.

**E2E trên Chrome thật:** chạy local với API thật nối tới MongoDB trong bộ nhớ, AI giả.

## 11. Phần để người làm tự quyết

Bố cục thư mục trong `server/`, cách chia file route, thư viện schema (zod), cách hiện trạng thái chờ, và câu chữ gợi ý mẫu. Tất cả theo phong cách hiện có của dự án.
