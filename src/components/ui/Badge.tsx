import type { ReactNode } from 'react'
import { cn } from './cn'

type Tone = 'neutral' | 'brand' | 'positive' | 'negative' | 'warning'
const tones: Record<Tone, string> = {
  neutral: 'text-fg-muted border-line-strong',
  brand: 'text-brand-300 border-brand-400/30',
  positive: 'text-positive border-positive/30',
  negative: 'text-negative border-negative/30',
  warning: 'text-warning border-warning/30',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] leading-4', tones[tone], className)}>
      {children}
    </span>
  )
}
