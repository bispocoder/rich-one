import { useEffect, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { useCompany } from '@/contexts/CompanyContext'
import { formatBRL, SUBSCRIPTION_LABELS } from '@/lib/labels'
import { supabase } from '@/lib/supabase'
import type { Plan, Subscription } from '@/types/domain'

const FEATURE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  finance: 'Gestão financeira',
  crm: 'CRM e funil de vendas',
  tasks: 'Tarefas e equipe',
  reports_basic: 'Relatórios essenciais',
  reports_advanced: 'Relatórios avançados',
  ai_basic: 'IA com limite reduzido',
  whatsapp: 'Integração com WhatsApp',
  ai_agent: 'Agente de IA',
  social: 'Gestão de redes sociais',
  automations: 'Automações',
}

export function PlanPage() {
  const { current } = useCompany()
  const [plans, setPlans] = useState<Plan[]>([])
  const [sub, setSub] = useState<Subscription | null>(null)

  useEffect(() => {
    if (!current) return
    supabase.from('plans').select('id, name, price_cents, currency, features, sort_order').order('sort_order')
      .then(({ data }) => setPlans((data ?? []) as Plan[]))
    supabase.from('subscriptions').select('plan_id, status, current_period_end, cancel_at').eq('company_id', current.id).maybeSingle()
      .then(({ data }) => setSub(data as Subscription | null))
  }, [current])

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Assinatura atual" />
        <div className="flex flex-wrap items-center gap-3 p-5">
          <span className="text-lg font-semibold">{plans.find((p) => p.id === current?.plan_id)?.name ?? current?.plan_id}</span>
          {sub && <Badge tone={sub.status === 'active' ? 'positive' : sub.status === 'past_due' ? 'negative' : 'neutral'}>{SUBSCRIPTION_LABELS[sub.status]}</Badge>}
        </div>
        {sub?.status === 'pending' && (
          <div className="px-5 pb-5">
            <Alert tone="info">A cobrança recorrente ainda não está ativa no RICH ONE. Contratação e troca de plano serão liberadas quando o meio de pagamento for integrado.</Alert>
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const isCurrent = p.id === current?.plan_id
          return (
            <Card key={p.id} className={cn('p-5', isCurrent && 'border-brand-500/60 ring-1 ring-brand-500/30')}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{p.name}</h3>
                {isCurrent && <Badge tone="brand">Plano atual</Badge>}
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{formatBRL(p.price_cents)}<span className="text-sm font-normal text-fg-muted">/mês</span></p>
              <ul className="mt-4 space-y-1.5 text-sm text-fg-muted">
                {p.features.filter((f) => f !== 'dashboard').map((f) => <li key={f}>• {FEATURE_LABELS[f] ?? f}</li>)}
              </ul>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
