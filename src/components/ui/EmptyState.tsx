import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <Icon className="mb-3 size-5 text-fg-subtle" strokeWidth={1.5} />
      <p className="text-sm text-fg">{title}</p>
      {children && <div className="mt-1 max-w-sm text-[13px] text-fg-muted">{children}</div>}
    </div>
  )
}
