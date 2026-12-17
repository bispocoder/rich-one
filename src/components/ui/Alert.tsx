import type { ReactNode } from 'react'
import { cn } from './cn'

type Tone = 'info' | 'success' | 'error'
const dot: Record<Tone, string> = { info: 'bg-brand-400', success: 'bg-positive', error: 'bg-negative' }

export function Alert({ tone = 'info', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-xl border border-line bg-white/[0.02] px-4 py-3 text-[13px] text-fg-muted animate-pop', className)}>
      <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', dot[tone])} />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
