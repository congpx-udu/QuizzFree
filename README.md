# QuizzFree

Website ôn tập cá nhân: tải file **Word (.docx)** hoặc **PDF**, hoặc dán chữ, để tạo **bộ trắc nghiệm A/B/C/D** hoặc **bộ thẻ ghi nhớ**, sau đó làm bài và lật thẻ.

- Tự nhận đáp án đúng khi đáp án được gạch chân, in đậm, tô màu, highlight, hoặc có dòng `Đáp án: X`.
- Bộ thẻ có 2 chế độ: lật thẻ, và làm bài (hiện từ, hỏi nghĩa).
- Khi làm bài, chọn một hoặc nhiều dạng câu hỏi để trộn: Trắc nghiệm, Đúng / Sai, Điền đáp án (gõ, chấp nhận thiếu dấu kèm nhắc), Chọn trong danh sách.
- Thẻ ghi nhớ: `từ: nghĩa` trên một dòng, bảng 2 cột, hoặc từ và nghĩa trên 2 dòng (danh sách đánh số của Word).
- Có màn hình xem lại sau khi import: mục chưa chắc được tô vàng để sửa.
- Tài khoản (đăng ký/đăng nhập), hướng dẫn lần đầu (onboarding), sao lưu/khôi phục JSON.
- Mọi thứ chạy trên trình duyệt, file không gửi đi đâu.

📄 **Quy tắc soạn file:** [docs/HUONG_DAN_DINH_DANG_FILE.md](docs/HUONG_DAN_DINH_DANG_FILE.md) (trong web: menu tài khoản → Định dạng file).

## Chạy trên máy

Yêu cầu Node.js 20 trở lên.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # chạy test (vitest)
npm run build      # build ra thư mục dist/
```

File mẫu để thử nằm trong `data_demo/`.

## Deploy lên Vercel

1. Import repo này trên Vercel.
2. Framework: **Vite**, Build command: `npm run build`, Output: `dist`.
3. `vercel.json` đã có rewrite để các đường dẫn như `/deck/...` chạy được khi tải lại trang.

**Render** chưa cần dùng. Nó dành cho giai đoạn sau, khi có backend (database thật, đồng bộ tài khoản, API cho AI hỗ trợ scan file).

## Lưu ý về tài khoản và dữ liệu (giai đoạn hiện tại)

- Tài khoản và dữ liệu lưu trong **localStorage của trình duyệt**. Mật khẩu được băm (PBKDF2-SHA256), không lưu mật khẩu gốc.
- Cách này chỉ tách dữ liệu giữa những người dùng chung **một trình duyệt**. Đây **chưa phải bảo mật kiểu máy chủ** và **không đồng bộ** giữa các máy.
- Xóa dữ liệu trình duyệt sẽ mất dữ liệu, nên hãy dùng **Sao lưu** thường xuyên.
- Lớp lưu trữ đi qua interface `Store` (`src/data/store.ts`) và các hàm trong `src/auth/auth.ts`, để sau này thay bằng API/DB mà không phải sửa giao diện.

## Cấu trúc

```
src/import/   đọc file (extractDocx, extractPdf), tách câu hỏi (parseMcq), tách thẻ (parseFlashcards)
src/data/     lưu trữ localStorage theo tài khoản, sao lưu/khôi phục
src/auth/     đăng ký, đăng nhập (local)
src/study/    logic làm bài, lật thẻ
src/ui/       giao diện (React + Tailwind)
tests/        test, gồm cả test trên file mẫu trong data_demo/
docs/         thiết kế, kế hoạch, hướng dẫn định dạng file
```
