# Triển khai QuizzFree

Gồm 3 phần:

- **MongoDB Atlas**: database lưu tài khoản, bộ câu hỏi, bộ thẻ, lượt quét AI.
- **Render**: chạy API (`server/`), nối với Atlas và Gemini.
- **Vercel**: chạy giao diện web. Mọi lời gọi `/api/...` được Vercel chuyển tiếp sang Render, nên cookie đăng nhập là cookie cùng tên miền.

Riêng việc **quét AI** gửi file thẳng tới Render (không qua Vercel, vì Vercel giới hạn dung lượng request), dùng một "vé quét" dùng một lần, hạn 5 phút.

Làm theo thứ tự dưới đây. Không dán key hay mật khẩu vào chat, issue hay commit.

---

## 1. MongoDB Atlas

1. Vào https://cloud.mongodb.com → tạo project → **Create cluster** → chọn gói **M0 (Free)**, vùng gần Việt Nam (ví dụ Singapore).
2. **Database Access** → *Add New Database User*: đặt tên và mật khẩu (chỉ dùng chữ và số cho dễ), quyền *Read and write to any database*.
3. **Network Access** → *Add IP Address* → `0.0.0.0/0` (Render gói miễn phí không có IP cố định).
4. **Database** → *Connect* → *Drivers* → chép chuỗi dạng
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority`
   rồi thay `<user>`, `<password>`. Đây là `MONGODB_URI`.

API tự tạo collection và index khi khởi động lần đầu.

## 2. Gemini API key (Google AI Studio)

1. Vào https://aistudio.google.com → **Get API key** → *Create API key*. Đây là `GEMINI_API_KEY`.
2. Xem đúng tên model ở trang *Rate limits* hoặc *Models* trong AI Studio, ghi vào:
   - `GEMINI_MODEL`: model chính (bản Flash),
   - `GEMINI_FALLBACK_MODEL`: model dự phòng khi model chính hết hạn mức (bản Flash-Lite).

   Nếu để trống, API dùng `gemini-3.8-flash` và `gemini-3.5-flash-lite`. Nếu AI Studio ghi tên khác thì phải sửa theo, nếu không lần quét đầu sẽ báo lỗi.

Lưu ý: gói AI trả phí cho cá nhân (Google AI Plus/Pro) **không** cộng thêm hạn mức cho API. API key dùng hạn mức miễn phí của AI Studio, vì vậy app giới hạn 5 lượt/tài khoản/ngày và 30 lượt chung/ngày.

## 3. Render (API)

1. https://render.com → **New** → **Blueprint** → chọn repo `QuizzFree`. Render đọc file `render.yaml`.
2. Điền các biến được hỏi:

   | Biến | Giá trị |
   |---|---|
   | `MONGODB_URI` | chuỗi ở bước 1 |
   | `GEMINI_API_KEY` | key ở bước 2 |
   | `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | tên model ở bước 2 |
   | `FRONTEND_ORIGIN` | địa chỉ web trên Vercel, ví dụ `https://quizzfree.vercel.app` (không có `/` cuối) |
   | `PUBLIC_API_URL` | địa chỉ của chính service này, ví dụ `https://quizzfree-api.onrender.com` |

   `SESSION_SECRET` được Render tự sinh. Đổi nó sẽ đăng xuất mọi người.
   `TRUST_PROXY=2` (đã có sẵn) để giới hạn đăng ký/đăng nhập tính theo IP người dùng chứ không phải IP của Vercel.
3. Deploy xong, mở `https://<tên-service>.onrender.com/api/health`. Phải thấy `{"ok":true}`.

`FRONTEND_ORIGIN` và `PUBLIC_API_URL` có thể điền sau khi có địa chỉ Vercel; sửa trong *Environment* rồi Render tự deploy lại.

Gói miễn phí của Render "ngủ" sau 15 phút không dùng. Lần mở đầu tiên sau đó mất khoảng 30–50 giây; web sẽ hiện "Đang khởi động máy chủ…".

## 4. Vercel (giao diện)

1. Sửa `vercel.json`: thay `RENDER_HOST` bằng tên miền Render, ví dụ `quizzfree-api.onrender.com`. Commit và push.
2. https://vercel.com → **Add New** → *Project* → chọn repo. Framework: **Vite**, Build: `npm run build`, Output: `dist`. Không cần biến môi trường.
3. Deploy xong, quay lại Render và kiểm tra `FRONTEND_ORIGIN` đúng bằng địa chỉ Vercel.

## 5. Kiểm tra

1. Mở web → **Tạo tài khoản** → bỏ qua hướng dẫn.
2. Import → Trắc nghiệm → tải `data_demo/trac_nghiem_dap_an_gach_chan.docx` → Lưu bộ.
3. Đăng xuất, đăng nhập lại (hoặc mở trên máy khác): bộ vẫn còn.
4. Import → Thẻ ghi nhớ → **Quét bằng AI** → tải `data_demo/tu_vung_anh_viet.docx` → Quét. Phải ra màn Xem lại, số lượt còn lại giảm 1.

Lỗi thường gặp:

| Hiện tượng | Nguyên nhân thường gặp |
|---|---|
| Render báo `Thiếu biến môi trường` | Chưa điền `MONGODB_URI` |
| Render báo lỗi kết nối Mongo | Chưa mở `0.0.0.0/0` ở Network Access, hoặc sai mật khẩu trong chuỗi |
| Đăng nhập xong vẫn bị đẩy về trang đăng nhập | `vercel.json` còn `RENDER_HOST`, hoặc sai tên miền |
| Quét AI báo "Không kết nối được máy chủ" | `FRONTEND_ORIGIN` khác địa chỉ web (thừa `/`, sai `https`), hoặc thiếu `PUBLIC_API_URL` |
| Quét AI báo "AI đang lỗi" | Sai `GEMINI_API_KEY` hoặc tên model, hoặc cả hai model đều quá tải; xem dòng `[ai]` trong log Render |
| Kết quả ghi "Đã quét bằng bản Lite" | Model chính đang quá tải hoặc hết lượt trong ngày, app tự chuyển sang bản Lite. Bình thường |

## Chạy trên máy

```bash
cp server/.env.example server/.env   # rồi điền MONGODB_URI, SESSION_SECRET, GEMINI_API_KEY
npm install
npm run server:dev   # API ở http://localhost:8787
npm run dev          # web ở http://localhost:5173, /api được chuyển sang 8787
```

Không có Atlas hay key: `npx tsx server/src/devFake.ts` chạy API với MongoDB trong bộ nhớ và AI giả (dữ liệu mất khi tắt).
