import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { cn } from './cn'

/** Diálogo modal: fecha com Esc ou clique fora. */
export function Modal({ title, description, onClose, children, footer, wide }: {
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm animate-fade sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true"
        className={cn('flex max-h-[92dvh] w-full flex-col rounded-t-card border border-line-strong bg-surface-2 shadow-2xl animate-pop sm:rounded-card',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}
        onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
          <div className="min-w-0">
            <h2 className="text-lg font-light tracking-tight">{title}</h2>
            {description && <p className="mt-1 text-[13px] text-fg-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar"
            className="-mr-2 grid size-8 shrink-0 place-items-center rounded-full text-fg-muted transition-colors hover:bg-white/[0.05] hover:text-fg">
            <X className="size-4" />
          </button>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-3">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  )
}
