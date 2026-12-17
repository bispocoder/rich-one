import { SEASON } from '@/lib/season'
import { cn } from './cn'

/** Faixa fina de boas festas, só na temporada. */
export function SeasonBanner({ className }: { className?: string }) {
  if (SEASON !== 'natal') return null
  return (
    <div className={cn('flex items-center justify-center gap-2 py-2 text-[12px] text-fg-muted', className)}>
      <span className="text-[var(--color-gold)]">✦</span>
      Boas festas da RICH Technologies. Que 2027 venha com a sua empresa mais organizada.
      <span className="text-[var(--color-gold)]">✦</span>
    </div>
  )
}
