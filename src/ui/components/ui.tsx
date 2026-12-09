import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'
import { AlertTriangle } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark shadow-[0_2px_0_0_var(--color-brand-dark)] active:translate-y-px active:shadow-none',
  secondary: 'bg-surface text-ink border border-line hover:border-brand/50',
  ghost: 'text-ink-soft hover:text-ink hover:bg-brand-soft',
  danger: 'bg-bad text-white hover:opacity-90',
}

export function Button({ variant = 'primary', className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </button>
  )
}

export function Field({ label, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-soft">{label}</span>
      <input
        {...rest}
        className="min-h-12 w-full rounded-xl border border-line bg-surface px-3.5 text-base text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
      />
      {error && <span className="mt-1 block text-sm text-bad">{error}</span>}
    </label>
  )
}

export function TextArea({ label, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-soft">{label}</span>
      <textarea
        {...rest}
        className="w-full rounded-xl border border-line bg-surface p-3.5 font-mono text-[15px] leading-7 text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
      />
    </label>
  )
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-1">
      <span className="text-[15px]">{label}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-brand peer-focus-visible:ring-4 peer-focus-visible:ring-brand/30 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  )
}

export function WarningTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-warn-soft px-2 py-1 text-[13px] font-medium text-warn">
      <AlertTriangle size={14} aria-hidden /> {children}
    </span>
  )
}

/** Sticky action bar at the bottom on phones, inline on wider screens. */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="pb-safe sticky bottom-0 z-10 -mx-4 mt-6 border-t border-line bg-paper/90 px-4 pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
      <div className="flex gap-3">{children}</div>
    </div>
  )
}

export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <main className={`mx-auto w-full px-4 pb-10 pt-6 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>{children}</main>
}
