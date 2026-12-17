import { cn } from './cn'
import { LogoMark } from './Logo'

export function Spinner({ className }: { className?: string }) {
  return (
    <span role="status" aria-label="Carregando"
      className={cn('inline-block size-5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent', className)} />
  )
}

export function FullScreenLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-base">
      <LogoMark className="size-8 animate-pulse" />
    </div>
  )
}
