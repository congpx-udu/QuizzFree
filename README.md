# QuizzFree

Website ôn tập cá nhân: tải file **Word (.docx)** hoặc **PDF**, hoặc dán chữ, để tạo **bộ trắc nghiệm A/B/C/D** hoặc **bộ thẻ ghi nhớ**, sau đó làm bài và lật thẻ.

- Tự nhận đáp án đúng khi đáp án được gạch chân, in đậm, tô màu, highlight, hoặc có dòng `Đáp án: X`.
- Bộ thẻ có 2 chế độ: lật thẻ, và làm bài (hiện từ, hỏi nghĩa).
- Khi làm bài, chọn một hoặc nhiều dạng câu hỏi để trộn: Trắc nghiệm, Đúng / Sai, Điền đáp án (gõ, chấp nhận thiếu dấu kèm nhắc), Chọn trong danh sách.
- Thẻ ghi nhớ: `từ: nghĩa` trên một dòng, bảng 2 cột, hoặc từ và nghĩa trên 2 dòng (danh sách đánh số của Word).
- Có màn hình xem lại sau khi import: mục chưa chắc được tô vàng để sửa.
- **Quét bằng AI** (Google Gemini): cho file không theo mẫu, bản scan, ảnh chụp đề; gõ yêu cầu như "lấy từ và nghĩa tiếng Việt, bỏ ví dụ". 5 lượt/tài khoản/ngày.
- Tài khoản trên máy chủ: dữ liệu lưu trong MongoDB theo từng tài khoản, đăng nhập máy nào cũng thấy. Có sao lưu/khôi phục JSON.

📄 **Quy tắc soạn file:** [docs/HUONG_DAN_DINH_DANG_FILE.md](docs/HUONG_DAN_DINH_DANG_FILE.md) (trong web: menu tài khoản → Định dạng file).
🚀 **Triển khai (Atlas + Render + Vercel):** [docs/DEPLOY.md](docs/DEPLOY.md)

## Kiến trúc

```
Trình duyệt ──/api──▶ Vercel (web tĩnh, chuyển tiếp /api) ──▶ Render (Express API) ──▶ MongoDB Atlas
     └──── quét AI: gửi file thẳng tới Render kèm vé dùng một lần ────▶ Gemini API
```

- Đọc file Word/PDF và tách câu hỏi/thẻ chạy **trên trình duyệt**. Server chỉ nhận kết quả đã tách.
- Khi quét bằng AI: file có chữ được gửi dưới dạng chữ kèm thẻ định dạng (`[b]`, `[u]`, `[c=#FF0000]`…); bản scan và ảnh được gửi nguyên file.
- Đăng nhập bằng cookie `httpOnly`, mật khẩu băm bcrypt.

## Chạy trên máy

Yêu cầu Node.js 22 trở lên.

```bash
npm install
cp server/.env.example server/.env   # điền MONGODB_URI, SESSION_SECRET, GEMINI_API_KEY
npm run server:dev   # API: http://localhost:8787
npm run dev          # web: http://localhost:5173
npm test             # chạy test (vitest, có MongoDB trong bộ nhớ)
npm run build        # build web ra dist/
```

Chưa có Atlas hay key AI: chạy `npx tsx server/src/devFake.ts` thay cho `npm run server:dev` (MongoDB trong bộ nhớ, AI giả).

File mẫu để thử nằm trong `data_demo/`.

## Cấu trúc

```
src/import/   đọc file (extractDocx, extractPdf), tách câu hỏi/thẻ, chuyển sang chữ có thẻ định dạng cho AI (markup)
src/data/     Backend (HttpBackend gọi API), repo, sao lưu
src/auth/     trạng thái đăng nhập
src/study/    logic làm bài, lật thẻ
src/ui/       giao diện (React + Tailwind)
server/src/   API Express: auth, decks, backup, ai (Gemini, hạn mức, vé quét)
tests/        test giao diện, logic, API (supertest + mongodb-memory-server)
docs/         thiết kế, kế hoạch, hướng dẫn định dạng file, triển khai
```
