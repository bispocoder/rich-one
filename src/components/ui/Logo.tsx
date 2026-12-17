import { SEASON } from '@/lib/season'
import { cn } from './cn'

function SantaHat() {
  return (
    <svg viewBox="0 0 24 18" className="pointer-events-none absolute -right-2 -top-2.5 w-4 rotate-[18deg]" aria-hidden="true">
      <path d="M3 14 C 6 4, 14 1, 20 6 L 17 8 C 14 6, 10 8, 8 14 Z" fill="#dc2626" />
      <rect x="1" y="12.5" width="10" height="4" rx="2" fill="#f5f5f5" />
      <circle cx="20.5" cy="6.5" r="2.4" fill="#f5f5f5" />
    </svg>
  )
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn('relative inline-block size-6 shrink-0', className)}>
      <svg viewBox="0 0 24 24" className="size-full" aria-hidden="true">
        <rect width="24" height="24" rx="7" className="fill-brand-500" />
        <path d="M8 17V7h4.6c2.1 0 3.4 1.2 3.4 3 0 1.3-.7 2.3-1.9 2.7L16.4 17h-2.5l-2-3.7H10.3V17H8Zm2.3-5.6h2.2c.8 0 1.3-.5 1.3-1.1s-.5-1.1-1.3-1.1h-2.2v2.2Z" fill="white" />
      </svg>
      {SEASON === 'natal' && <SantaHat />}
    </span>
  )
}

export function Logo({ className }: { className?: string; subtitle?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-fg">RICH <span className="font-normal text-fg-muted">ONE</span></span>
    </div>
  )
}
