import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Page } from '../components/ui'

function Ex({ children }: { children: ReactNode }) {
  return <pre className="mt-3 overflow-x-auto rounded-2xl border border-line bg-surface p-4 text-[15px] leading-7">{children}</pre>
}
function H2({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="mt-10 scroll-mt-20 text-xl font-extrabold">{children}</h2>
}
function Rule({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span aria-hidden className={`mt-0.5 font-bold ${ok ? 'text-good' : 'text-bad'}`}>{ok ? '✓' : '✗'}</span>
      <span><span className="sr-only">{ok ? 'Nhận được: ' : 'Không nhận: '}</span>{children}</span>
    </li>
  )
}

export function GuidePage() {
  return (
    <Page>
      <h1 className="text-2xl font-extrabold sm:text-3xl">Định dạng file</h1>
      <p className="mt-2 text-ink-soft">
        Soạn file theo các quy tắc dưới đây thì QuizzFree sẽ đọc đúng. Sau khi import luôn có màn hình xem lại: mục tô vàng là chỗ cần bạn sửa trong file hoặc sửa ngay trên web.
      </p>
      <nav className="mt-4 flex flex-wrap gap-2 text-[15px]">
        <a href="#chung" className="rounded-lg bg-brand-soft px-3 py-1.5 font-semibold text-brand">Loại file</a>
        <a href="#trac-nghiem" className="rounded-lg bg-brand-soft px-3 py-1.5 font-semibold text-brand">Trắc nghiệm</a>
        <a href="#the" className="rounded-lg bg-brand-soft px-3 py-1.5 font-semibold text-brand">Thẻ ghi nhớ</a>
        <a href="#loi" className="rounded-lg bg-brand-soft px-3 py-1.5 font-semibold text-brand">Sửa lỗi thường gặp</a>
      </nav>

      <H2 id="chung">Loại file được hỗ trợ</H2>
      <ul className="mt-3 space-y-2">
        <Rule ok>Word <b>.docx</b> (Word 2007 trở lên, Google Docs tải về dạng .docx). Đọc chính xác nhất.</Rule>
        <Rule ok>PDF có chữ, tức là bôi đen và copy được chữ.</Rule>
        <Rule ok={false}>File .doc đời cũ. Mở bằng Word rồi chọn Lưu thành → .docx.</Rule>
        <Rule ok={false}>PDF scan hoặc chụp ảnh (chữ là hình). Chưa hỗ trợ.</Rule>
        <Rule ok={false}>File có mật khẩu, file lớn hơn 20 MB.</Rule>
      </ul>
      <p className="mt-3 text-[15px] text-ink-soft">Hình ảnh và công thức trong file sẽ bị bỏ qua, chỉ lấy chữ. Có thể có tiêu đề, lời dặn ở đầu file, chúng sẽ được bỏ qua.</p>

      <H2 id="trac-nghiem">Trắc nghiệm</H2>
      <h3 className="mt-5 text-lg font-bold">1. Câu hỏi</h3>
      <p className="mt-1">Mỗi câu bắt đầu ở <b>đầu dòng</b> bằng một trong các kiểu:</p>
      <Ex>{`Câu 1: …      Câu 1. …      Câu hỏi 1: …
1. …          1) …`}</Ex>
      <ul className="mt-3 space-y-2 text-[15px]">
        <Rule ok>Không phân biệt hoa thường (CÂU 1, câu 1). Đánh số tự động của Word cũng được.</Rule>
        <Rule ok>Câu hỏi dài có thể xuống nhiều dòng, các dòng sẽ được nối lại.</Rule>
        <Rule ok={false}>Kiểu chỉ có số "1." mà số không liền mạch (1, 2, 5…) có thể bị hiểu nhầm. Nên dùng "Câu 1:".</Rule>
      </ul>

      <h3 className="mt-6 text-lg font-bold">2. Đáp án</h3>
      <p className="mt-1">Đáp án bắt đầu bằng chữ cái <b>A đến F</b>, theo đúng thứ tự, sau đó là dấu chấm, ngoặc hoặc hai chấm và một khoảng trắng:</p>
      <Ex>{`A. Hồ Chí Minh       A) …       A: …       a. …
B. Hà Nội
C. Đà Nẵng
D. Huế`}</Ex>
      <p className="mt-3">Nhiều đáp án trên <b>cùng một dòng</b> cũng được, miễn là cách nhau bằng phím <b>Tab</b> hoặc ít nhất <b>2 dấu cách</b>, hoặc đặt trong bảng (mỗi ô một đáp án):</p>
      <Ex>{`A. 54        B. 56        C. 58        D. 64`}</Ex>
      <ul className="mt-3 space-y-2 text-[15px]">
        <Rule ok>Từ 2 đến 6 đáp án mỗi câu.</Rule>
        <Rule ok={false}>Đáp án không theo thứ tự (A, C, B) hoặc thiếu chữ cái (A, B, D).</Rule>
        <Rule ok={false}>Nhãn dính liền chữ "A.Hà Nội" (thiếu dấu cách) hoặc các đáp án trên một dòng chỉ cách nhau 1 dấu cách.</Rule>
      </ul>

      <h3 className="mt-6 text-lg font-bold">3. Đánh dấu đáp án đúng</h3>
      <p className="mt-1">Dùng <b>một</b> trong các cách sau cho mỗi câu (hệ thống tự nhận, không cần chọn):</p>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full text-left text-[15px]">
          <thead><tr className="border-b border-line text-ink-soft"><th className="p-3 font-semibold">Cách đánh dấu</th><th className="p-3 font-semibold">Ví dụ</th><th className="p-3 font-semibold">Word</th><th className="p-3 font-semibold">PDF</th></tr></thead>
          <tbody>
            <tr className="border-b border-line"><td className="p-3">Dòng "Đáp án" ngay dưới câu</td><td className="p-3"><code>Đáp án: B</code></td><td className="p-3">✓</td><td className="p-3">✓</td></tr>
            <tr className="border-b border-line"><td className="p-3">Gạch chân đáp án đúng</td><td className="p-3"><u>B. Hà Nội</u></td><td className="p-3">✓</td><td className="p-3">✓</td></tr>
            <tr className="border-b border-line"><td className="p-3">In đậm đáp án đúng</td><td className="p-3"><b>B. Hà Nội</b></td><td className="p-3">✓</td><td className="p-3">✓</td></tr>
            <tr className="border-b border-line"><td className="p-3">Tô màu chữ đáp án đúng</td><td className="p-3"><span className="text-bad">B. Hà Nội</span></td><td className="p-3">✓</td><td className="p-3">✓</td></tr>
            <tr><td className="p-3">Tô nền / highlight</td><td className="p-3"><span className="marker">B. Hà Nội</span></td><td className="p-3">✓</td><td className="p-3">✓</td></tr>
          </tbody>
        </table>
      </div>
      <ul className="mt-3 space-y-2 text-[15px]">
        <Rule ok>Dòng đáp án viết kiểu nào cũng được: <code>Đáp án: B</code>, <code>đáp án : b</code>, <code>ĐA: B</code>, <code>Answer: B</code>.</Rule>
        <Rule ok>Chỉ cần đánh dấu phần lớn chữ của đáp án, hoặc chỉ chữ cái "B." cũng được.</Rule>
        <Rule ok>Câu hỏi in đậm, "Câu 1:" in đậm không sao, chỉ phần đáp án mới được xét.</Rule>
        <Rule ok={false}>Đánh dấu 2 đáp án trong một câu → câu đó bị tô vàng "Nhiều đáp án được đánh dấu".</Rule>
        <Rule ok={false}>Cả 4 đáp án cùng in đậm, cùng màu → coi như không đánh dấu.</Rule>
        <Rule ok={false}>Bảng đáp án gom ở cuối file (1B 2C 3A…). Chưa hỗ trợ: hãy chuyển thành dòng "Đáp án: X" dưới mỗi câu.</Rule>
      </ul>
      <p className="mt-3 text-[15px] text-ink-soft">Nếu có cả dòng "Đáp án:" lẫn đánh dấu mà không khớp nhau, hệ thống theo dòng "Đáp án:" và tô vàng câu đó để bạn kiểm tra.</p>

      <h3 className="mt-6 text-lg font-bold">Mẫu đầy đủ</h3>
      <Ex>{`ĐỀ ÔN TẬP CHƯƠNG 1          ← tiêu đề, được bỏ qua

Câu 1: Thủ đô của Việt Nam là thành phố nào?
A. Hồ Chí Minh
`}<u>B. Hà Nội</u>{`
C. Đà Nẵng
D. Huế

Câu 2: Kết quả của 7 × 8 là bao nhiêu?
A. 54        B. 56        C. 58        D. 64
Đáp án: B`}</Ex>

      <H2 id="the">Thẻ ghi nhớ</H2>
      <p className="mt-2">Có 2 kiểu soạn, hệ thống tự nhận ra:</p>

      <h3 className="mt-5 text-lg font-bold">Kiểu 1: từ và nghĩa trên cùng một dòng</h3>
      <Ex>{`apple: quả táo
book - quyển sách
teacher = giáo viên`}</Ex>
      <ul className="mt-3 space-y-2 text-[15px]">
        <Rule ok>Dấu phân cách: <b>:</b> &nbsp; <b> - </b> (có dấu cách hai bên) &nbsp; <b>|</b> &nbsp; <b>=</b> &nbsp; phím Tab, hoặc bảng 2 cột (cột 1 là từ, cột 2 là nghĩa).</Rule>
        <Rule ok>Nghĩa được phép chứa thêm dấu đó: <code>ratio: tỉ lệ: a chia b</code> → từ "ratio", nghĩa "tỉ lệ: a chia b".</Rule>
        <Rule ok={false}>Dùng lẫn nhiều kiểu dấu trong cùng một file. Hệ thống chọn dấu xuất hiện nhiều nhất, các dòng khác bị tô vàng.</Rule>
        <Rule ok={false}><code>well-known</code> có dấu gạch nối không cách là một phần của từ, không phải dấu phân cách.</Rule>
      </ul>

      <h3 className="mt-6 text-lg font-bold">Kiểu 2: từ ở một dòng, nghĩa ở dòng ngay dưới</h3>
      <Ex>{`Bài 1: Gốc 人 (Nhân - Người)                  ← tiêu đề, được bỏ qua
1. 인간 (人間)
   [Nhân gian] Con người, loài người (사람이라는 존재…)
2. 인공 (人工)
   [Nhân công] Nhân tạo (사람의 힘이나 기술로…)`}</Ex>
      <ul className="mt-3 space-y-2 text-[15px]">
        <Rule ok>File Word: dòng từ dùng <b>danh sách đánh số tự động</b> (nút 1, 2, 3 trên thanh công cụ), dòng nghĩa là đoạn thường ngay dưới. Nghĩa dài nhiều dòng sẽ được nối lại. Số thứ tự không đưa vào thẻ.</Rule>
        <Rule ok>Không có đánh số (ví dụ PDF): dòng 1 là từ, dòng 2 là nghĩa, cứ thế xen kẽ. Nếu số dòng lẻ thì dòng đầu tiên được coi là tiêu đề.</Rule>
        <Rule ok={false}>Kiểu 2 mà nghĩa nằm trên nhiều dòng trong PDF sẽ bị lệch cặp. Hãy dùng file Word có đánh số, hoặc chuyển sang kiểu 1.</Rule>
      </ul>

      <h3 className="mt-6 text-lg font-bold">Dán chữ trực tiếp</h3>
      <p className="mt-1">Ở trang Import → Thẻ ghi nhớ → Dán chữ: mỗi dòng <code>từ : nghĩa</code>, tách ở dấu <b>:</b> đầu tiên.</p>

      <H2 id="loi">Sửa lỗi thường gặp</H2>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full text-left text-[15px]">
          <thead><tr className="border-b border-line text-ink-soft"><th className="p-3 font-semibold">Cảnh báo</th><th className="p-3 font-semibold">Cách sửa trong file</th></tr></thead>
          <tbody>
            {[
              ['Chưa có đáp án đúng', 'Gạch chân, in đậm, tô màu đáp án đúng hoặc thêm dòng "Đáp án: X" ngay dưới câu.'],
              ['Nhiều đáp án được đánh dấu', 'Bỏ định dạng thừa: chỉ để lại đúng một đáp án có gạch chân, in đậm hoặc màu.'],
              ["Dòng 'Đáp án' khác với đáp án được đánh dấu", 'Sửa cho dòng "Đáp án:" và phần đánh dấu chỉ cùng một đáp án.'],
              ['Ít hơn 2 đáp án', 'Kiểm tra nhãn A. B. C. D. ở đầu dòng, đủ dấu chấm và dấu cách.'],
              ['Không tìm thấy câu hỏi nào', 'Mỗi câu phải bắt đầu ở đầu dòng bằng "Câu 1:" hoặc "1.".'],
              ['Không tách được từ – nghĩa', 'Thêm dấu ":" giữa từ và nghĩa, hoặc dùng kiểu 2 dòng có đánh số.'],
              ['File PDF không có chữ', 'Dùng bản Word gốc, xuất lại PDF từ Word, hoặc dùng "Quét bằng AI" để đọc bản scan.'],
            ].map(([w, f]) => (
              <tr key={w} className="border-b border-line last:border-0"><td className="p-3 font-medium text-warn">{w}</td><td className="p-3">{f}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <H2 id="ai">Quét bằng AI</H2>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>Dùng khi file không theo các mẫu trên: bản scan, ảnh chụp đề, bảng phức tạp, hoặc chỉ muốn lấy một phần.</li>
        <li>Import → chọn loại bộ → tab <b>Quét bằng AI</b> → chọn file (.docx, .pdf, ảnh) → gõ yêu cầu nếu cần, ví dụ "Lấy từ và nghĩa tiếng Việt, bỏ ví dụ".</li>
        <li>File có chữ: AI nhận chữ kèm định dạng (đậm, gạch chân, màu), nên vẫn nhận ra đáp án được đánh dấu. Bản scan hoặc khi bật <b>Đọc như ảnh</b>: AI đọc thẳng trang file (tối đa 30 trang, 15 MB).</li>
        <li>Mỗi tài khoản có 5 lượt mỗi ngày. Quét lỗi hoặc bấm Hủy không mất lượt.</li>
        <li>AI có thể sai: luôn kiểm tra ở màn Xem lại. Câu AI không chắc đáp án sẽ được tô vàng.</li>
      </ul>
      <p className="mt-6"><Link to="/import" className="font-semibold text-brand">Đến trang Import</Link></p>
    </Page>
  )
}
