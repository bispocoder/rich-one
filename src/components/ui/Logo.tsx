import { cn } from './cn'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-6', className)} aria-hidden="true">
      <rect width="24" height="24" rx="7" className="fill-brand-500" />
      <path d="M8 17V7h4.6c2.1 0 3.4 1.2 3.4 3 0 1.3-.7 2.3-1.9 2.7L16.4 17h-2.5l-2-3.7H10.3V17H8Zm2.3-5.6h2.2c.8 0 1.3-.5 1.3-1.1s-.5-1.1-1.3-1.1h-2.2v2.2Z" fill="white" />
    </svg>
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
