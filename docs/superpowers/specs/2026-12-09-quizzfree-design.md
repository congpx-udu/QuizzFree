# QuizzFree — Thiết kế (bản đầu)

Ngày: 2026-12-09

## 1. Mục đích và lý do

Người dùng muốn một website ôn tập cá nhân có các chức năng kiểu nền tảng quiz (làm trắc nghiệm, thẻ ghi nhớ), nhưng **không phải gõ câu hỏi bằng tay**: chỉ cần tải lên file **Word (.docx) hoặc PDF** là hệ thống tự tạo bộ ôn tập.

Hiện tại dùng cho **một người tự ôn**. Sau này có thể mở rộng (nhiều người chơi, AI hỗ trợ scan), nhưng không thuộc bản này.

Web có tên và giao diện riêng ("QuizzFree"), không dùng tên/logo/giao diện của Quizizz hay sản phẩm khác.

## 2. Mục tiêu

1. Import file với **2 chế độ** người dùng chọn khi upload:
   - **Trắc nghiệm**: câu hỏi + 4 đáp án A/B/C/D.
   - **Thẻ ghi nhớ**: cặp từ – nghĩa, từ **file** hoặc **dán chữ** (mỗi dòng `từ : nghĩa`).
2. **Tự nhận biết đáp án đúng** trong file trắc nghiệm, không cần người dùng chọn kiểu đánh dấu:
   - đáp án **gạch chân**,
   - đáp án **in đậm**,
   - đáp án **có màu** (màu chữ khác màu chữ thường, hoặc tô nền/highlight),
   - dòng **"Đáp án: B"** (hoặc "ĐA: B") sau câu hỏi.
3. **Màn hình xem lại** sau import: xem/sửa từng câu/thẻ trước khi lưu; câu lỗi được tô vàng.
4. **Ôn trắc nghiệm**: làm từng câu, biết đúng/sai ngay, xáo câu & xáo đáp án (tùy chọn), cuối bài có điểm + danh sách câu sai, nút "làm lại câu sai".
5. **Ôn thẻ**: lật thẻ, đánh dấu "đã thuộc"/"chưa thuộc", ôn lại thẻ chưa thuộc.
6. Quản lý bộ: danh sách bộ, đổi tên, xóa, sửa câu/thẻ thủ công, thêm câu/thẻ thủ công.
7. **Sao lưu**: xuất toàn bộ dữ liệu ra file JSON và nhập lại.

## 3. Không làm (non-goals) ở bản này

- Tài khoản, đăng nhập, đồng bộ nhiều thiết bị.
- Phòng chơi nhiều người, mã PIN, bảng xếp hạng, thời gian thực.
- PDF scan dạng ảnh (OCR).
- File `.doc` đời cũ (chỉ `.docx`).
- AI sinh/scan câu hỏi (để sau — xem mục 8).
- Câu hỏi có hình ảnh, công thức toán (bỏ qua ảnh; chỉ lấy chữ).

## 4. Anti-goals (coi là thất bại dù "chạy được")

- Import **âm thầm sai đáp án** mà không báo: tệ hơn là không import được. Mọi câu không chắc chắn phải được đánh dấu cho người dùng kiểm tra.
- File của người dùng bị gửi lên máy chủ bên ngoài.
- Mất dữ liệu ôn tập mà không có cách sao lưu.

## 5. Ràng buộc

- Chạy hoàn toàn trên trình duyệt, không máy chủ, chi phí 0đ; host tĩnh miễn phí (Vercel/Netlify/GitHub Pages).
- Dùng được trên điện thoại (responsive) và máy tính.
- Giao diện tiếng Việt; nội dung file chủ yếu tiếng Việt (có dấu) và tiếng Anh.
- File mẫu thật ở `data_demo/` (docx + pdf xuất từ LibreOffice, font Liberation Serif): đáp án ghi bên dưới ("Đáp án: B"), gạch chân, in đậm, và từ vựng dạng `apple: quả táo`. Nhãn câu dạng `Câu 1: …`, mỗi đáp án một dòng. Chưa có mẫu tô màu → builder tự tạo thêm.
- Deploy: frontend lên **Vercel**. **Render** dành cho backend sau này (vd API proxy cho AI scan); bản này không có backend nên chưa dùng Render.
- UI hiện đại, thân thiện, ưu tiên điện thoại.

## 6. Các hướng đã cân nhắc

| Hướng | Mô tả | Đánh đổi |
|---|---|---|
| **A. Web chạy hoàn toàn trên trình duyệt** ✅ *được chọn* | React + TypeScript, đọc file ngay trong trình duyệt, lưu trong IndexedDB | 0đ, không quản lý server, file không rời máy. Đổi lại: tự viết phần dò gạch chân PDF; không đồng bộ giữa các máy. |
| B. Web + máy chủ Python | Đọc file trên server bằng `pdfplumber`/`python-docx` | PDF chính xác hơn chút, dễ mở rộng tài khoản/nhiều người. Đổi lại: phải chạy và duy trì server, host miễn phí chậm/ngủ. |

Người dùng chọn **A** vì phù hợp nhu cầu ôn tập cá nhân hiện tại. Phần đọc file được tách thành module độc lập để sau này có thể thay bằng/thêm AI hoặc chuyển ra server.

## 7. Thiết kế đã chốt

### 7.1 Công nghệ (lựa chọn của Claude, người dùng có thể sửa)

- Vite + React + TypeScript.
- Đọc `.docx`: giải nén bằng `jszip`, đọc trực tiếp `word/document.xml` (cần thông tin định dạng từng "run": `w:u` gạch chân, `w:color`, `w:highlight`, `w:shd`). Không dùng `mammoth` vì làm mất màu.
- Đọc PDF: `pdfjs-dist` — `getTextContent()` lấy chữ + vị trí; `getOperatorList()` lấy màu tô chữ, các đường/hình chữ nhật mảnh để dò gạch chân, và hình chữ nhật màu nằm dưới chữ (highlight in sẵn trên trang); `getAnnotations()` lấy highlight/underline do người dùng thêm bằng trình đọc PDF.
- Lưu trữ: IndexedDB (qua `dexie`).

### 7.2 Kiến trúc đọc file

```
File ──► Extractor (docx | pdf) ──► danh sách "dòng" có định dạng
                                       │
                         ┌─────────────┴─────────────┐
                         ▼                           ▼
                 MCQ Parser                 Flashcard Parser
                         │                           │
                         └────► Kết quả + cảnh báo ◄─┘
                                       │
                                Màn hình xem lại
```

- **Extractor** chuẩn hóa mọi file thành cùng một dạng: danh sách dòng, mỗi dòng gồm các đoạn chữ, mỗi đoạn có cờ `underline`, `color` (null nếu là màu mặc định/đen), `highlight`.
- **Parser** chỉ làm việc trên dạng chuẩn này, không biết file gốc là Word hay PDF. Đây là điểm cắm để sau này thêm "AI parser".

### 7.3 Quy tắc tách trắc nghiệm

- Bắt đầu câu: dòng bắt đầu bằng `Câu <số>` / `Câu hỏi <số>` / `<số>.` / `<số>)` (không phân biệt hoa thường). Nội dung câu hỏi có thể kéo dài nhiều dòng cho tới đáp án A.
- Đáp án: `A.` `A)` `A:` `a.` … tới D; nhiều đáp án có thể nằm trên cùng một dòng (`A. x   B. y   C. z   D. w`) hoặc mỗi dòng một đáp án. Một đáp án có thể kéo dài nhiều dòng.
- Hỗ trợ 2–6 đáp án (không cứng nhắc đúng 4), nhưng mặc định kỳ vọng 4.
- Đáp án đúng, theo thứ tự ưu tiên:
  1. Dòng `Đáp án: X` / `ĐA: X` / `Answer: X` thuộc câu đó.
  2. Đáp án có đánh dấu (gạch chân, màu khác mặc định, highlight). Một đáp án được coi là "đánh dấu" khi phần lớn chữ của nó (không tính nhãn `A.`) có định dạng đó; nhãn `A.` đánh dấu một mình cũng tính.
- Màu "mặc định" = màu xuất hiện nhiều nhất trong toàn file (thường là đen); chỉ màu khác màu đó mới tính là đánh dấu.
- **In đậm cũng tính là đánh dấu** (file mẫu `data_demo/trac_nghiem_dap_an_in_dam.*` dùng kiểu này), nhưng **chỉ xét trên dòng/đoạn đáp án** (sau nhãn A./B./…): nhãn "Câu 1:" và dòng "Đáp án: X" thường in đậm và không được tính. Nếu **tất cả** đáp án của một câu đều đậm/gạch/màu như nhau → coi như không có đánh dấu (cảnh báo).
- Trong PDF, đậm được nhận qua tên font (chứa `Bold`, `Black`, `Heavy`, `Semibold`).
- Parser luôn xét **cả hai** tín hiệu (dòng "Đáp án:" và định dạng). Nếu cả hai cùng có mà **mâu thuẫn** → dùng dòng "Đáp án:" nhưng gắn cảnh báo.
- **Word tự đánh số** (numbering): nhãn "Câu 1.", "A." có thể do Word tự sinh, không nằm trong chữ của `document.xml`. Extractor phải đọc `numbering.xml` và chèn lại nhãn vào dòng (mức độ: đủ cho kiểu số `1.`, `a.`, `A.`, `A)`; kiểu số lạ → bỏ qua, người dùng sửa ở màn xem lại).
- **Đáp án nằm trong bảng** (vd lưới 2×2 A/B/C/D): extractor đọc từng ô bảng như các dòng theo thứ tự hàng → cột, nên parser xử lý như bình thường.
- **Cảnh báo** (tô vàng ở màn xem lại): không tìm thấy đáp án đúng; nhiều hơn một đáp án được đánh dấu; dòng "Đáp án:" mâu thuẫn với định dạng; số đáp án < 2; câu hỏi rỗng.
- **Lưu khi còn cảnh báo**: được phép. Câu chưa có đáp án đúng (`correctIndex = null`) được giữ trong bộ, hiển thị số lượng "chưa có đáp án" ở chi tiết bộ, và **bị bỏ qua khi làm bài** (không tính điểm).
- Bảng đáp án gom ở cuối file: **không hỗ trợ** ở bản này (để builder bỏ qua).

### 7.4 Quy tắc tách thẻ ghi nhớ

- Mỗi dòng một thẻ; tách **một lần** theo **thứ tự ưu tiên** dấu phân cách: tab → ` - ` / ` – ` (có khoảng trắng hai bên) → `|` → `=` → `:`. Dùng dấu có ưu tiên cao nhất xuất hiện trong dòng, tách ở lần xuất hiện đầu tiên của dấu đó. Ví dụ `well-known - nổi tiếng: dùng cho người` → `well-known` | `nổi tiếng: dùng cho người`.
- Bảng trong Word (2 cột) cũng được hỗ trợ: cột 1 = từ, cột 2 = nghĩa.
- **Nhập bằng cách dán chữ** (ngoài import file): ô văn bản lớn, người dùng dán danh sách, mỗi dòng `từ : nghĩa`. Tách ở dấu `:` **đầu tiên** của dòng (phần sau có thể chứa thêm `:`), cắt khoảng trắng hai đầu, bỏ dòng trống. Kết quả đi qua cùng màn hình xem lại như khi import file. Dòng không có `:` → cảnh báo.
- Dòng không có dấu phân cách → cảnh báo, cho người dùng sửa hoặc bỏ.

### 7.5 Màn hình

1. **Trang chủ**: danh sách bộ (tên, loại, số câu/thẻ, % đã thuộc / điểm gần nhất), nút "Import file", "Tạo bộ trống", "Sao lưu/Khôi phục".
2. **Import**: chọn chế độ (Trắc nghiệm / Thẻ ghi nhớ). Với Thẻ ghi nhớ có 2 tab: **Tải file** hoặc **Dán chữ** (`từ : nghĩa`). Đặt tên bộ (mặc định = tên file, hoặc "Bộ thẻ mới" khi dán).
3. **Xem lại**: danh sách câu/thẻ đã tách, sửa trực tiếp, chọn lại đáp án đúng bằng một chạm, xóa câu; bộ lọc "chỉ xem câu có cảnh báo"; nút Lưu.
4. **Chi tiết bộ**: xem/sửa/thêm câu, nút Bắt đầu ôn.
5. **Làm trắc nghiệm**: một câu mỗi màn, chọn đáp án → hiện đúng/sai + đáp án đúng → câu tiếp. Tùy chọn trước khi bắt đầu: xáo câu, xáo đáp án.
6. **Kết quả**: điểm, danh sách câu sai, "Làm lại câu sai", "Làm lại tất cả".
7. **Ôn thẻ**: một thẻ mỗi màn, chạm để lật, nút "Đã thuộc"/"Chưa thuộc", tùy chọn xáo thẻ và đảo mặt (hiện nghĩa trước). Hết lượt → "Ôn lại thẻ chưa thuộc".

### 7.6 Dữ liệu

- `Deck { id, name, type: 'mcq' | 'flashcard', createdAt, updatedAt, sourceFileName }`
- `Question { id, deckId, order, text, options: string[], correctIndex: number | null, warnings: string[] }`
- `Card { id, deckId, order, front, back, known: boolean }`
- `Attempt { id, deckId, date, score, total, wrongQuestionIds[] }`
- Sao lưu: một file JSON chứa toàn bộ các bảng trên, có `version`.
- Khôi phục: mặc định **gộp** — các bộ trong file sao lưu được thêm vào như bộ mới (cấp id mới, trùng tên thì thêm hậu tố "(khôi phục)"). Có tùy chọn **thay thế toàn bộ**, phải xác nhận trước khi xóa dữ liệu hiện có.

## 8. Mở rộng sau (không làm bây giờ, nhưng đừng chặn đường)

- **AI hỗ trợ scan**: thêm một parser mới nhận dạng chuẩn ở 7.2 (hoặc chữ thô) và trả về cùng kiểu kết quả + cảnh báo. Sẽ cần khóa API — có thể do người dùng tự nhập hoặc qua một hàm serverless nhỏ; quyết định khi làm.
- OCR cho PDF scan, bảng đáp án cuối file, nhiều người chơi, tài khoản/đồng bộ.

## 9. Để builder tự quyết

- Cấu trúc thư mục, thư viện UI/CSS, router, cách quản lý state.
- Chi tiết thuật toán dò gạch chân PDF (ngưỡng khoảng cách đường kẻ–chữ, độ dày).
- Nội dung và số lượng file mẫu kiểm thử (phải có: docx gạch chân, docx tô màu chữ, docx highlight, docx dòng "Đáp án:", docx Word tự đánh số, docx đáp án trong bảng 2×2, docx câu hỏi in đậm + đáp án gạch chân (kiểm tra không báo nhầm), pdf gạch chân, pdf chữ màu, pdf highlight annotation, file từ vựng dạng dòng và dạng bảng). Vì chưa có file thật, khi người dùng có file thật sẽ cần một vòng chỉnh sửa parser.
- Thiết kế giao diện cụ thể (màu, font), miễn là gọn, dễ dùng trên điện thoại.

## 10. Bổ sung (2026-12-09, yêu cầu mới của người dùng)

### 10.1 Thẻ ghi nhớ dạng "cặp dòng"
File mẫu `data_demo/Bài 1. hán tự 人 (Nhân - Người).docx`: tiêu đề `Bài 1: Gốc 人 (Nhân - Người)`, sau đó mỗi mục 2 đoạn — dòng **từ** là mục danh sách đánh số tự động (`인간 (人間)`), dòng tiếp theo là **nghĩa** (`[Nhân gian] Con người, loài người (사람이라는 존재, …)`). Không có dấu phân cách.
- Chế độ tách dấu phân cách chỉ dùng khi một nhóm dấu xuất hiện ở **≥ 50%** số dòng. Ngược lại dùng **chế độ cặp dòng**:
  - Nếu file có dòng đánh số tự động (Word list): mỗi dòng đánh số bắt đầu một thẻ (mặt trước), các dòng không đánh số sau nó (tới dòng đánh số kế tiếp) nối lại thành mặt sau. Dòng trước dòng đánh số đầu tiên = tiêu đề, bỏ qua.
  - Nếu không có thông tin đánh số (PDF): ghép lần lượt (dòng 1 = trước, dòng 2 = sau…); nếu tổng số dòng lẻ, dòng đầu được coi là tiêu đề và bỏ qua.
  - Nhãn số tự động ("1.") **không** đưa vào nội dung thẻ.
- Mặt sau hiển thị giữ nguyên chữ (gồm cả phần Hán Việt trong `[...]` và giải thích tiếng Hàn).

### 10.2 Tài khoản (đăng ký / đăng nhập thường)
- Đăng ký: tên đăng nhập (3–32 ký tự, chữ/số/`._-`, không phân biệt hoa thường, duy nhất), tên hiển thị, mật khẩu (≥ 6 ký tự, nhập lại). Đăng nhập, đăng xuất, nhớ phiên.
- **Giai đoạn này lưu trong `localStorage`** của trình duyệt (làm nhanh); mật khẩu băm PBKDF2-SHA256 (WebCrypto, salt ngẫu nhiên), không lưu mật khẩu gốc. Mỗi tài khoản chỉ thấy dữ liệu của mình.
- **Lưu ý trung thực:** tài khoản kiểu này chỉ tách dữ liệu giữa các người dùng trên *cùng một trình duyệt*; không phải bảo mật thật và không đồng bộ giữa các máy. Bảo mật/đồng bộ thật sẽ có khi chuyển lên DB + backend (Render).
- Lớp lưu trữ đi qua một interface (`Store`) để sau này thay bằng API/DB mà không sửa UI.

### 10.3 Lưu trữ
- Thay IndexedDB/Dexie bằng `localStorage` (key theo user: `qf:u:<userId>:data`). Sao lưu/khôi phục JSON giữ nguyên.

### 10.4 Onboarding
- Sau khi đăng ký lần đầu (và mở lại được từ menu "Hướng dẫn"): 3 màn trượt, có nút Bỏ qua:
  1. "Tải file Word/PDF lên" — giới thiệu 2 chế độ Trắc nghiệm / Thẻ ghi nhớ.
  2. "Định dạng file" — ví dụ trắc nghiệm (Câu 1… A/B/C/D, đáp án gạch chân / in đậm / tô màu / dòng "Đáp án: B") và thẻ (`từ: nghĩa`, hoặc từ – nghĩa trên 2 dòng).
  3. "Kiểm tra rồi ôn tập" — màn xem lại, làm bài, lật thẻ; nhắc sao lưu.
- Ghi nhớ đã xem theo từng tài khoản. Trang chủ trống có nút "Tạo bộ đầu tiên".
