# Hướng dẫn soạn file cho QuizzFree

Soạn file Word (.docx) hoặc PDF theo các quy tắc dưới đây thì QuizzFree sẽ tự tạo bộ ôn tập chính xác.
Sau khi import luôn có **màn hình xem lại**: mục tô vàng là chỗ cần sửa (trong file, hoặc sửa ngay trên web).

> Trong web, trang này nằm ở menu tài khoản → **Định dạng file** (`/guide`).

---

## 1. Loại file

| | Hỗ trợ? | Ghi chú |
|---|---|---|
| Word `.docx` | ✅ | Chính xác nhất. Google Docs: Tệp → Tải xuống → .docx |
| PDF có chữ (copy được chữ) | ✅ | |
| Word `.doc` đời cũ | ❌ | Mở bằng Word → Lưu thành → `.docx` |
| PDF scan / ảnh chụp | ❌ | Chữ là hình, chưa đọc được |
| File có mật khẩu, > 20 MB | ❌ | |

- Hình ảnh, công thức trong file bị bỏ qua, chỉ lấy chữ.
- Tiêu đề, lời dặn ở **đầu file** (trước câu hỏi đầu tiên) được bỏ qua.

---

## 2. File trắc nghiệm

### 2.1 Câu hỏi

Mỗi câu bắt đầu **ở đầu dòng** bằng một trong các kiểu:

```
Câu 1: …     Câu 1. …     Câu hỏi 1: …     1. …     1) …
```

- Không phân biệt hoa thường. Đánh số tự động của Word cũng được.
- Câu hỏi dài có thể xuống nhiều dòng (được nối lại).
- Kiểu chỉ có số (`1.`) cần số liền mạch 1, 2, 3… Khuyên dùng `Câu 1:`.

### 2.2 Đáp án

Bắt đầu bằng chữ **A–F theo đúng thứ tự**, rồi `.` `)` hoặc `:` và **một dấu cách**:

```
A. Hồ Chí Minh
B. Hà Nội
C. Đà Nẵng
D. Huế
```

Nhiều đáp án trên một dòng: cách nhau bằng **Tab** hoặc **≥ 2 dấu cách**, hoặc đặt mỗi đáp án vào một ô bảng:

```
A. 54        B. 56        C. 58        D. 64
```

- 2–6 đáp án mỗi câu.
- ❌ Thứ tự sai (A, C, B), thiếu chữ (A, B, D), dính liền `A.Hà Nội`, các đáp án cùng dòng chỉ cách 1 dấu cách.

### 2.3 Đánh dấu đáp án đúng (chọn **một** cách cho mỗi câu)

| Cách | Ví dụ | Word | PDF |
|---|---|---|---|
| Dòng "Đáp án" ngay dưới câu | `Đáp án: B` | ✅ | ✅ |
| Gạch chân | <u>B. Hà Nội</u> | ✅ | ✅ |
| In đậm | **B. Hà Nội** | ✅ | ✅ |
| Tô màu chữ (khác màu chữ thường) | B. Hà Nội (đỏ/xanh…) | ✅ | ✅ |
| Tô nền / highlight | B. Hà Nội (nền vàng) | ✅ | ✅ |

- Dòng đáp án chấp nhận: `Đáp án: B`, `đáp án : b`, `ĐA: B`, `Answer: B`, `Key: B`.
- Chỉ cần đánh dấu phần lớn chữ của đáp án, hoặc riêng nhãn `B.`.
- `Câu 1:` hay câu hỏi in đậm **không** ảnh hưởng, chỉ phần đáp án được xét.
- Đánh dấu 2 đáp án → cảnh báo "Nhiều đáp án được đánh dấu".
- Cả 4 đáp án cùng đậm / cùng màu → coi như không đánh dấu.
- Có cả dòng "Đáp án:" và đánh dấu nhưng không khớp → theo dòng "Đáp án:", câu bị tô vàng để kiểm tra.
- ❌ Bảng đáp án gom cuối file (`1B 2C 3A`) chưa hỗ trợ → chuyển thành dòng `Đáp án: X` dưới mỗi câu.

### 2.4 Mẫu

```
ĐỀ ÔN TẬP CHƯƠNG 1              ← tiêu đề, bỏ qua

Câu 1: Thủ đô của Việt Nam là thành phố nào?
A. Hồ Chí Minh
B. Hà Nội                       ← gạch chân / in đậm / tô màu
C. Đà Nẵng
D. Huế

Câu 2: Kết quả của 7 × 8 là bao nhiêu?
A. 54        B. 56        C. 58        D. 64
Đáp án: B
```

---

## 3. File thẻ ghi nhớ (từ – nghĩa)

### Kiểu 1 — cùng một dòng

```
apple: quả táo
book - quyển sách
teacher = giáo viên
```

- Dấu phân cách: `:` , ` - ` (có cách hai bên), `|`, `=`, Tab, hoặc **bảng 2 cột** (cột 1 từ, cột 2 nghĩa).
- Tách ở dấu **đầu tiên**: `ratio: tỉ lệ: a chia b` → từ `ratio`, nghĩa `tỉ lệ: a chia b`.
- Cả file nên dùng **một** loại dấu. Hệ thống chọn loại xuất hiện nhiều nhất; dòng khác bị tô vàng.
- `well-known` (gạch nối không cách) là một phần của từ.

### Kiểu 2 — từ một dòng, nghĩa dòng dưới

```
Bài 1: Gốc 人 (Nhân - Người)                     ← tiêu đề, bỏ qua
1. 인간 (人間)
   [Nhân gian] Con người, loài người (사람이라는 존재…)
2. 인공 (人工)
   [Nhân công] Nhân tạo (…)
```

- **Word:** dòng từ dùng **danh sách đánh số tự động** (nút 1, 2, 3), dòng nghĩa là đoạn thường bên dưới. Nghĩa nhiều dòng được nối lại. Số thứ tự không vào thẻ.
- **Không có đánh số (PDF):** dòng 1 = từ, dòng 2 = nghĩa, xen kẽ. Số dòng lẻ → dòng đầu là tiêu đề.
- ❌ Nghĩa xuống nhiều dòng trong PDF làm lệch cặp → dùng Word có đánh số, hoặc kiểu 1.
- Kiểu 2 chỉ dùng khi **ít hơn một nửa** số dòng có dấu phân cách của kiểu 1.

### Dán chữ trực tiếp

Import → Thẻ ghi nhớ → **Dán chữ**: mỗi dòng `từ : nghĩa`, tách ở dấu `:` đầu tiên.

---

## 4. Cảnh báo và cách sửa

| Cảnh báo | Sửa trong file |
|---|---|
| Chưa có đáp án đúng | Gạch chân / in đậm / tô màu đáp án đúng, hoặc thêm `Đáp án: X` dưới câu |
| Nhiều đáp án được đánh dấu | Chỉ để lại định dạng trên **một** đáp án |
| Dòng 'Đáp án' khác với đáp án được đánh dấu | Cho dòng `Đáp án:` và phần đánh dấu khớp nhau |
| Ít hơn 2 đáp án | Kiểm tra nhãn `A.` `B.` … ở đầu dòng, đủ dấu chấm + dấu cách |
| Câu hỏi trống | Viết nội dung câu ngay sau `Câu n:` hoặc dòng dưới |
| Không tìm thấy câu hỏi nào | Mỗi câu bắt đầu ở đầu dòng bằng `Câu 1:` hoặc `1.` |
| Không tách được từ – nghĩa / Thiếu dấu : | Thêm `:` giữa từ và nghĩa, hoặc dùng kiểu 2 có đánh số |
| Thiếu từ hoặc nghĩa | Dòng có dấu phân cách nhưng một bên trống |
| File PDF không có chữ | Dùng file Word gốc, xuất PDF từ Word, hoặc dùng **Quét bằng AI** |

---

## 5. Quét bằng AI

Dùng khi file không theo các mẫu ở trên: bản scan, ảnh chụp đề, bảng phức tạp, hoặc khi chỉ muốn lấy một phần nội dung.

- Import → chọn loại bộ → tab **Quét bằng AI** → chọn file `.docx`, `.pdf` hoặc ảnh (`.png`, `.jpg`, `.webp`).
- Ô **Yêu cầu cho AI** (không bắt buộc, tối đa 500 ký tự), ví dụ: `Lấy từ và nghĩa tiếng Việt, bỏ ví dụ`, `Đáp án đúng là chữ màu đỏ`.
- File có chữ: AI nhận chữ kèm định dạng (đậm, gạch chân, màu, tô nền), nên vẫn nhận ra đáp án được đánh dấu.
- PDF scan, ảnh, hoặc khi bật **Đọc như ảnh**: AI đọc thẳng trang file. Giới hạn 30 trang, 15 MB.
- Mỗi tài khoản **5 lượt / ngày** (đặt lại lúc 0:00 giờ Việt Nam). Quét lỗi, không ra kết quả, hoặc bấm Hủy thì không mất lượt.
- Kết quả luôn qua màn **Xem lại**. AI có thể sai; câu AI không chắc đáp án được tô vàng.
- Nội dung file được gửi cho Google Gemini để xử lý.
