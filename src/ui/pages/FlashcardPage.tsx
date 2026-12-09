import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import * as repo from '../../data/repo'
import { buildCardQueue, type CardItem } from '../../study/cardSession'
import { Button, Page } from '../components/ui'
import { reportError } from '../components/ErrorBanner'

interface CardOpts { shuffle: boolean; reverse: boolean; onlyUnknown: boolean }

export function FlashcardPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const loc = useLocation()
  const baseOpts = useMemo<CardOpts>(() => (loc.state as CardOpts) ?? { shuffle: true, reverse: false, onlyUnknown: false }, [loc.state])
  const [round, setRound] = useState<{ opts: CardOpts; key: number }>({ opts: baseOpts, key: 0 })
  const [queue, setQueue] = useState<CardItem[] | null>(null)
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [unknownCount, setUnknownCount] = useState(0)
  const touch = useRef<number | null>(null)

  useEffect(() => {
    repo.getCards(id).then((cs) => {
      setQueue(buildCardQueue(cs, round.opts)); setI(0); setFlipped(false); setUnknownCount(0)
    }).catch(reportError)
  }, [id, round])

  const card = queue?.[i]
  const mark = useCallback(async (known: boolean) => {
    if (!card) return
    await repo.setCardKnown(card.cardId, known).catch(reportError)
    if (!known) setUnknownCount((n) => n + 1)
    setFlipped(false)
    setI((x) => x + 1)
  }, [card])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card) return
      if (e.key === ' ') { e.preventDefault(); setFlipped((f) => !f) }
      else if (e.key === 'ArrowRight') mark(true)
      else if (e.key === 'ArrowLeft') mark(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [card, mark])

  if (!queue) return null

  if (!card) {
    return (
      <Page>
        <section className="pt-10 text-center">
          <h1 className="text-2xl font-extrabold">{queue.length === 0 ? 'Không có thẻ nào để ôn' : 'Xong một lượt!'}</h1>
          {queue.length > 0 && <p className="mt-2 text-ink-soft">Đã thuộc {queue.length - unknownCount}/{queue.length} thẻ.</p>}
          <div className="mx-auto mt-8 flex max-w-sm flex-col gap-3">
            {unknownCount > 0 && (
              <Button onClick={() => setRound({ opts: { ...round.opts, onlyUnknown: true }, key: round.key + 1 })}>{`Ôn lại thẻ chưa thuộc (${unknownCount})`}</Button>
            )}
            <Button variant="secondary" onClick={() => setRound({ opts: { ...baseOpts, onlyUnknown: false }, key: round.key + 1 })}>Ôn lại tất cả</Button>
            <Button variant="ghost" onClick={() => nav(`/deck/${id}`)}>Về bộ thẻ</Button>
          </div>
        </section>
      </Page>
    )
  }

  return (
    <Page>
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold text-ink-soft">{`${i + 1}/${queue.length}`}</span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(i / queue.length) * 100}%` }} /></div>
        <button type="button" onClick={() => nav(`/deck/${id}`)} className="text-sm font-semibold text-ink-soft hover:text-ink">Thoát</button>
      </div>

      <div className="flip mt-6">
        <button
          type="button"
          aria-label={flipped ? `Mặt sau: ${card.back}` : `${card.front}. Chạm để lật`}
          onClick={() => setFlipped((f) => !f)}
          onTouchStart={(e) => { touch.current = e.touches[0].clientX }}
          onTouchEnd={(e) => {
            if (touch.current === null) return
            const dx = e.changedTouches[0].clientX - touch.current
            touch.current = null
            if (flipped && Math.abs(dx) > 70) { e.preventDefault(); mark(dx > 0) }
          }}
          className={`flip-inner relative block h-[min(60vh,380px)] w-full ${flipped ? 'is-flipped' : ''}`}
        >
          <span className="flip-face absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-line bg-surface p-6 shadow-[0_6px_0_0_var(--color-line)]">
            <span className="text-center text-3xl font-bold leading-snug sm:text-4xl">{card.front}</span>
            <span className="absolute bottom-5 text-sm text-ink-soft">Chạm để lật</span>
          </span>
          <span className="flip-face flip-back absolute inset-0 flex items-center justify-center overflow-y-auto rounded-3xl border border-brand/30 bg-brand-soft p-6 shadow-[0_6px_0_0_var(--color-line)]">
            <span className="text-center text-xl font-medium leading-relaxed sm:text-2xl">{card.back}</span>
          </span>
        </button>
      </div>

      <div className="pb-safe mt-6 grid grid-cols-2 gap-3">
        <Button variant="secondary" className="min-h-14 border-bad/40 !text-bad" onClick={() => mark(false)}>Chưa thuộc</Button>
        <Button className="min-h-14 bg-good shadow-none hover:bg-good/90" onClick={() => mark(true)}>Đã thuộc</Button>
      </div>
      <p className="mt-3 hidden text-center text-sm text-ink-soft sm:block">Phím tắt: Space lật thẻ, ← chưa thuộc, → đã thuộc</p>
      <p className="mt-3 text-center text-sm text-ink-soft sm:hidden">Lật thẻ rồi vuốt phải nếu đã thuộc, vuốt trái nếu chưa</p>
    </Page>
  )
}
