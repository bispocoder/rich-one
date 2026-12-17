import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/Card'

export interface Metric {
  label: string
  /** Valor real vindo do banco. null = ainda não há fonte de dados. */
  value: string | null
  hint?: string
}

/** Grupo de indicadores. Sem fonte de dados mostra "—"; nunca números fictícios. */
export function MetricGroup({ title, icon: Icon, metrics, pendingNote }: {
  title: string
  icon: LucideIcon
  metrics: Metric[]
  pendingNote?: string
}) {
  return (
    <Card className="group bg-transparent p-6 transition-colors duration-300 hover:border-line-strong">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] text-fg-muted">
          <Icon className="size-4 text-fg-subtle transition-colors duration-300 group-hover:text-brand-400" strokeWidth={1.5} />
          {title}
        </div>
        {pendingNote && <span className="text-[11px] text-fg-subtle">{pendingNote}</span>}
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3">
        {metrics.map((m) => (
          <div key={m.label}>
            <dt className="text-[12px] text-fg-subtle">{m.label}</dt>
            <dd className="mt-1.5 truncate text-[20px] font-light tabular-nums leading-none tracking-[-0.02em] text-fg xl:text-[24px]">
              {m.value ?? <span className="text-fg-subtle/60">—</span>}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
