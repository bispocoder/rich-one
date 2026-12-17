import { cn } from './cn'

/** Abas em pílula, controladas por estado (para páginas com várias visões) */
export function Tabs<T extends string>({ value, onChange, items, className }: {
  value: T
  onChange: (v: T) => void
  items: { value: T; label: string; count?: number }[]
  className?: string
}) {
  return (
    <div role="tablist" className={cn('scrollbar-thin flex gap-1 overflow-x-auto', className)}>
      {items.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cn('whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] transition-colors duration-200',
            value === t.value ? 'bg-white/[0.08] text-fg' : 'text-fg-muted hover:text-fg')}>
          {t.label}
          {t.count != null && <span className="ml-1.5 tabular-nums text-fg-subtle">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}
