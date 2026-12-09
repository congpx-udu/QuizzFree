import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth/AuthContext'
import { Button } from '../components/ui'

function Slide1({ name }: { name: string }) {
  return (
    <>
      <h1 className="text-3xl font-extrabold leading-tight">Xin chào, {name}!</h1>
      <p className="mt-3 text-lg text-ink-soft">Tải file Word hoặc PDF lên, QuizzFree sẽ tự tạo bộ ôn tập cho bạn. Có hai loại bộ:</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="font-bold">Trắc nghiệm</div>
          <p className="mt-1 text-[15px] text-ink-soft">Câu hỏi có đáp án A, B, C, D. Làm bài và biết đúng sai ngay.</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="font-bold">Thẻ ghi nhớ</div>
          <p className="mt-1 text-[15px] text-ink-soft">Từ và nghĩa. Lật thẻ để học thuộc, hoặc làm trắc nghiệm chọn nghĩa đúng.</p>
        </div>
      </div>
    </>
  )
}

function Slide2() {
  return (
    <>
      <h1 className="text-3xl font-extrabold leading-tight">Soạn file thế nào?</h1>
      <p className="mt-3 text-lg text-ink-soft">Đánh dấu đáp án đúng theo một trong các cách quen thuộc:</p>
      <pre className="mt-5 overflow-x-auto rounded-2xl border border-line bg-surface p-4 text-[15px] leading-7">
{`Câu 1: Thủ đô của Việt Nam là?
A. Hồ Chí Minh
`}<span className="marker font-semibold">B. Hà Nội</span>{`   ← gạch chân, in đậm hoặc tô màu
C. Đà Nẵng
D. Huế
Đáp án: B      ← hoặc ghi dòng này`}
      </pre>
      <pre className="mt-3 overflow-x-auto rounded-2xl border border-line bg-surface p-4 text-[15px] leading-7">
{`apple: quả táo        ← thẻ ghi nhớ, mỗi dòng một thẻ
인간 (人間)            ← hoặc từ ở một dòng,
[Nhân gian] Con người ←    nghĩa ở dòng ngay dưới`}
      </pre>
      <p className="mt-3 text-[15px] text-ink-soft">
        Xem đầy đủ quy tắc trong <Link to="/guide" className="font-semibold text-brand">Định dạng file</Link>.
      </p>
      <p className="mt-3 text-[15px] text-ink-soft">
        File không theo mẫu, bản scan hay ảnh chụp đề? Dùng <b>Quét bằng AI</b> ở trang Import và gõ yêu cầu, ví dụ "lấy từ và nghĩa tiếng Việt".
      </p>
    </>
  )
}

function Slide3() {
  return (
    <>
      <h1 className="text-3xl font-extrabold leading-tight">Kiểm tra rồi ôn tập</h1>
      <ul className="mt-5 space-y-4 text-lg">
        <li><span className="font-bold">Xem lại sau khi import.</span> <span className="text-ink-soft">Câu nào chưa chắc sẽ được tô vàng để bạn sửa, chạm vào đáp án để chọn lại.</span></li>
        <li><span className="font-bold">Làm bài, lật thẻ.</span> <span className="text-ink-soft">Có xáo câu, làm lại câu sai, ôn lại thẻ chưa thuộc.</span></li>
        <li><span className="font-bold">Học ở đâu cũng được.</span> <span className="text-ink-soft">Dữ liệu lưu theo tài khoản, đăng nhập máy khác vẫn thấy đủ.</span></li>
      </ul>
    </>
  )
}

export function OnboardingPage() {
  const { user, finishOnboarding } = useAuth()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const done = () => { void finishOnboarding().catch(() => {}); nav('/', { replace: true }) }
  const slides = [<Slide1 key={0} name={user?.displayName ?? ''} />, <Slide2 key={1} />, <Slide3 key={2} />]
  const last = step === slides.length - 1
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5" aria-label={`Bước ${step + 1}/${slides.length}`}>
          {slides.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-8 bg-brand' : 'w-4 bg-line'}`} />)}
        </div>
        <Button variant="ghost" onClick={done}>Bỏ qua</Button>
      </div>
      <section className="flex-1 py-8" aria-live="polite">{slides[step]}</section>
      <div className="pb-safe flex gap-3">
        {step > 0 && <Button variant="secondary" onClick={() => setStep(step - 1)}>Quay lại</Button>}
        <Button className="flex-1" onClick={() => (last ? done() : setStep(step + 1))}>{last ? 'Bắt đầu' : 'Tiếp'}</Button>
      </div>
    </main>
  )
}
