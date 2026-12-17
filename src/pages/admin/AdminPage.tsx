import { ArrowLeft, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { EmptyState } from '@/components/ui/EmptyState'
import { controlClass } from '@/components/ui/Field'
import { Logo } from '@/components/ui/Logo'
import { SeasonBanner } from '@/components/ui/SeasonBanner'
import { UserMenu } from '@/components/layout/UserMenu'
import { useCompany } from '@/contexts/CompanyContext'
import { formatBRL, formatDateTime, formatDocument, SUBSCRIPTION_LABELS } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import type { CompanyStatus, SubscriptionStatus } from '@/types/domain'
import { Building2 } from 'lucide-react'

interface Overview {
  companies_total: number
  companies_active: number
  companies_suspended: number
  companies_canceled: number
  companies_last_30d: number
  users_total: number
  users_last_30d: number
  subscriptions_paying: number
  mrr_cents: number
  by_plan: Record<string, number>
}
interface AdminCompany {
  id: string
  name: string
  document: string | null
  plan_id: string
  status: CompanyStatus
  subscription_status: SubscriptionStatus | null
  members: number
  owner_name: string | null
  owner_email: string | null
  created_at: string
}
interface LogRow { created_at: string; action: string; company_name: string | null; actor_email: string | null; metadata: Record<string, string> }

const STATUS_LABEL: Record<CompanyStatus, string> = { active: 'Ativa', suspended: 'Suspensa', canceled: 'Cancelada' }
const PLAN_NAMES: Record<string, string> = { starter: 'Starter', professional: 'Professional', business: 'Business' }

export function AdminPage() {
  const { companies: myCompanies } = useCompany()
  const [overview, setOverview] = useState<Overview | null>(null)
  const [rows, setRows] = useState<AdminCompany[] | null>(null)
  const [log, setLog] = useState<LogRow[]>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | CompanyStatus>('all')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<AdminCompany | null>(null)

  const load = useCallback(async () => {
    const [o, c, l] = await Promise.all([
      supabase.rpc('admin_overview'),
      supabase.rpc('admin_list_companies'),
      supabase.rpc('admin_platform_log', { p_limit: 30 }),
    ])
    const err = o.error ?? c.error ?? l.error
    if (err) setError(errorMessage(err))
    setOverview(o.data as Overview | null)
    setRows((c.data ?? []) as AdminCompany[])
    setLog((l.data ?? []) as LogRow[])
  }, [])

  useEffect(() => { void load() }, [load])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (rows ?? []).filter((r) =>
      (filter === 'all' || r.status === filter) &&
      (!q || [r.name, r.owner_email, r.owner_name, r.document].some((v) => v?.toLowerCase().includes(q))))
  }, [rows, query, filter])

  const stats = overview ? [
    { label: 'Empresas', value: overview.companies_total, hint: `${overview.companies_last_30d} nos últimos 30 dias` },
    { label: 'Usuários', value: overview.users_total, hint: `${overview.users_last_30d} nos últimos 30 dias` },
    { label: 'Assinaturas pagas', value: overview.subscriptions_paying, hint: 'cobrança ainda não integrada' },
    { label: 'Receita mensal (MRR)', value: formatBRL(overview.mrr_cents), hint: 'só assinaturas ativas' },
  ] : []

  return (
    <div className="min-h-dvh">
      <SeasonBanner className="border-b border-line" />
      <header className="sticky top-0 z-30 border-b border-line bg-base/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-8">
          <Logo />
          <span className="rounded-full border border-line-strong px-2.5 py-0.5 text-[11px] text-fg-muted">Painel RICH</span>
          <div className="ml-auto flex items-center gap-1">
            {myCompanies.length > 0 && (
              <Link to="/" className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-fg-muted hover:text-fg sm:flex">
                <ArrowLeft className="size-3.5" /> Minhas empresas
              </Link>
            )}
            <UserMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 animate-page-in sm:px-8">
        <div className="stagger space-y-10">
          <div>
            <h1 className="text-[32px] font-light leading-tight tracking-[-0.02em]">Gestão da plataforma</h1>
            <p className="mt-1.5 text-sm text-fg-muted">
              Empresas clientes, planos e status. Os dados internos de cada empresa (financeiro, clientes, conversas) não aparecem aqui.
            </p>
          </div>

          {error && <Alert tone="error">{error}</Alert>}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.map((s) => (
              <Card key={s.label} className="p-5">
                <p className="text-[12px] text-fg-subtle">{s.label}</p>
                <p className="mt-2 text-[30px] font-light leading-none tracking-[-0.02em] tabular-nums">{s.value}</p>
                <p className="mt-2 text-[11px] text-fg-subtle">{s.hint}</p>
              </Card>
            ))}
          </div>

          <Card>
            <div className="flex flex-wrap items-center gap-3 px-6 pb-3 pt-5">
              <h2 className="mr-auto text-[15px]">Empresas</h2>
              <div className="flex gap-1">
                {(['all', 'active', 'suspended', 'canceled'] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setFilter(f)}
                    className={cn('rounded-full px-3 py-1 text-[12px] transition-colors', filter === f ? 'bg-white/[0.08] text-fg' : 'text-fg-muted hover:text-fg')}>
                    {f === 'all' ? 'Todas' : STATUS_LABEL[f]}
                  </button>
                ))}
              </div>
              <label className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" />
                <span className="sr-only">Buscar empresa</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome, e-mail ou CNPJ"
                  className={cn(controlClass, 'h-9 rounded-full pl-8 text-[13px]')} />
              </label>
            </div>
            {rows && visible.length === 0 ? (
              <EmptyState icon={Building2} title={rows.length ? 'Nenhuma empresa encontrada' : 'Nenhuma empresa cadastrada ainda'} />
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <table className="w-full min-w-[54rem] text-[13px]">
                  <thead>
                    <tr className="border-y border-line text-left text-[12px] text-fg-subtle">
                      <th className="px-6 py-2.5 font-normal">Empresa</th>
                      <th className="px-3 py-2.5 font-normal">Proprietário</th>
                      <th className="px-3 py-2.5 font-normal">Plano</th>
                      <th className="px-3 py-2.5 font-normal">Assinatura</th>
                      <th className="px-3 py-2.5 text-right font-normal">Membros</th>
                      <th className="px-3 py-2.5 font-normal">Desde</th>
                      <th className="px-6 py-2.5 font-normal" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visible.map((r) => (
                      <tr key={r.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2">
                            <span className="text-fg">{r.name}</span>
                            {r.status !== 'active' && <Badge tone={r.status === 'suspended' ? 'warning' : 'negative'}>{STATUS_LABEL[r.status]}</Badge>}
                          </div>
                          {r.document && <div className="text-[11px] text-fg-subtle">{formatDocument(r.document)}</div>}
                        </td>
                        <td className="px-3 py-3">
                          <div className="text-fg">{r.owner_name || '—'}</div>
                          <div className="text-[11px] text-fg-subtle">{r.owner_email}</div>
                        </td>
                        <td className="px-3 py-3 text-fg-muted">{PLAN_NAMES[r.plan_id] ?? r.plan_id}</td>
                        <td className="px-3 py-3 text-fg-muted">{r.subscription_status ? SUBSCRIPTION_LABELS[r.subscription_status] : '—'}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-fg-muted">{r.members}</td>
                        <td className="px-3 py-3 text-fg-muted">{new Date(r.created_at).toLocaleDateString('pt-BR')}</td>
                        <td className="px-6 py-3 text-right">
                          <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>Gerenciar</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <div className="px-6 pb-2 pt-5">
              <h2 className="text-[15px]">Ações da equipe RICH</h2>
              <p className="mt-1 text-[13px] text-fg-muted">Toda mudança feita por este painel fica registrada.</p>
            </div>
            {log.length === 0 ? (
              <p className="px-6 pb-6 pt-2 text-[13px] text-fg-subtle">Nenhuma ação registrada ainda.</p>
            ) : (
              <ul className="divide-y divide-line px-2 pb-2">
                {log.map((l, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-3 px-4 py-3 text-[13px]">
                    <span className="text-fg">
                      {l.action === 'platform.company_status'
                        ? `${l.company_name}: ${STATUS_LABEL[l.metadata.from as CompanyStatus]} → ${STATUS_LABEL[l.metadata.to as CompanyStatus]}`
                        : `${l.company_name}: plano ${PLAN_NAMES[l.metadata.from] ?? l.metadata.from} → ${PLAN_NAMES[l.metadata.to] ?? l.metadata.to}`}
                    </span>
                    {l.metadata.reason && <span className="text-fg-muted">“{l.metadata.reason}”</span>}
                    <span className="ml-auto text-[12px] text-fg-subtle">{l.actor_email} · {formatDateTime(l.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </main>

      {editing && <ManageDialog company={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void load() }} />}
    </div>
  )
}

function ManageDialog({ company, onClose, onDone }: { company: AdminCompany; onClose: () => void; onDone: () => void }) {
  const [plan, setPlan] = useState(company.plan_id)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  async function run(fn: () => PromiseLike<{ error: unknown }>) {
    setBusy(true)
    setError(null)
    const { error } = await fn()
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onDone()
  }

  const nextStatus: CompanyStatus = company.status === 'active' ? 'suspended' : 'active'

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm animate-fade" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Gerenciar ${company.name}`}
        className="w-full max-w-md rounded-card border border-line-strong bg-surface-2 p-6 shadow-2xl animate-pop" onMouseDown={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-light tracking-tight">{company.name}</h2>
        <p className="mt-1 text-[13px] text-fg-muted">{company.owner_email}</p>

        {error && <Alert tone="error" className="mt-4">{error}</Alert>}

        <div className="mt-6 space-y-2">
          <p className="text-[13px] text-fg-muted">Plano</p>
          <div className="flex gap-2">
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className={cn(controlClass, 'h-10 flex-1 [&>option]:bg-surface-2')}>
              {Object.entries(PLAN_NAMES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <Button variant="secondary" disabled={plan === company.plan_id} loading={busy}
              onClick={() => void run(() => supabase.rpc('admin_set_company_plan', { p_company_id: company.id, p_plan_id: plan }))}>
              Salvar plano
            </Button>
          </div>
        </div>

        <div className="mt-6 space-y-2 border-t border-line pt-6">
          <p className="text-[13px] text-fg-muted">{nextStatus === 'suspended' ? 'Suspender acesso' : 'Reativar acesso'}</p>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={300}
            placeholder="Motivo (fica registrado e é obrigatório)"
            className={cn(controlClass, 'resize-none py-2.5')} />
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={onClose}>Fechar</Button>
            <Button variant={nextStatus === 'suspended' ? 'danger' : 'primary'} disabled={!reason.trim()} loading={busy}
              onClick={() => void run(() => supabase.rpc('admin_set_company_status', { p_company_id: company.id, p_status: nextStatus, p_reason: reason.trim() }))}>
              {nextStatus === 'suspended' ? 'Suspender empresa' : 'Reativar empresa'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
