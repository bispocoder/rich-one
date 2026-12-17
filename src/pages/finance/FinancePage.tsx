import { ChevronLeft, ChevronRight, Download, Paperclip, Plus, Repeat, Search, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { EmptyState } from '@/components/ui/EmptyState'
import { controlClass } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { useCompany } from '@/contexts/CompanyContext'
import { formatBRL } from '@/lib/labels'
import { csvMoney, currentMonth, downloadCSV, formatDate, monthLong, monthRange, shiftMonth, todayISO } from '@/lib/format'
import { errorMessage, supabase } from '@/lib/supabase'
import type { Contact, FinanceAccount, FinanceEntry } from '@/types/business'
import { AccountsTab } from './AccountsTab'
import { EntryDialog } from './EntryDialog'
import { RecurringTab } from './RecurringTab'

type Tab = 'lancamentos' | 'fixos' | 'contas'
type KindFilter = 'all' | 'income' | 'expense'
type StatusFilter = 'all' | 'pending' | 'overdue' | 'paid' | 'canceled'

export function FinancePage() {
  const { current, can } = useCompany()
  const canManage = can('finance.manage')
  const [tab, setTab] = useState<Tab>('lancamentos')
  const [month, setMonth] = useState(currentMonth())
  const [entries, setEntries] = useState<FinanceEntry[] | null>(null)
  const [accounts, setAccounts] = useState<FinanceAccount[]>([])
  const [contacts, setContacts] = useState<Pick<Contact, 'id' | 'name'>[]>([])
  const [summary, setSummary] = useState<{ balance: number; payable: number; receivable: number; overdue_count: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [kind, setKind] = useState<KindFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<FinanceEntry | 'income' | 'expense' | null>(null)
  const [generated, setGenerated] = useState(false)

  const companyId = current?.id

  // Custos fixos: gera os lançamentos do mês atual e do próximo (idempotente no banco)
  useEffect(() => {
    if (!companyId) return
    if (!canManage) { setGenerated(true); return }
    supabase.rpc('generate_recurring_entries', { p_company_id: companyId }).then(() => setGenerated(true))
  }, [companyId, canManage])

  const load = useCallback(async () => {
    if (!companyId) return
    const { from, to } = monthRange(month)
    const [e, a, c, s] = await Promise.all([
      supabase.from('finance_entries').select('*, contacts(name)').eq('company_id', companyId)
        .gte('due_date', from).lte('due_date', to).order('due_date').order('created_at'),
      supabase.from('finance_accounts').select('*').eq('company_id', companyId).order('name'),
      supabase.from('contacts').select('id, name').eq('company_id', companyId).order('name').limit(1000),
      supabase.rpc('dashboard_summary', { p_company_id: companyId }),
    ])
    const err = e.error ?? a.error ?? s.error
    setError(err ? errorMessage(err) : null)
    setEntries((e.data ?? []) as FinanceEntry[])
    setAccounts((a.data ?? []) as FinanceAccount[])
    setContacts((c.data ?? []) as Pick<Contact, 'id' | 'name'>[])
    setSummary((s.data as { finance?: typeof summary } | null)?.finance ?? null)
  }, [companyId, month])

  useEffect(() => { if (generated) void load() }, [load, generated])

  const today = todayISO()
  const isOverdue = (e: FinanceEntry) => e.status === 'pending' && e.due_date < today

  const totals = useMemo(() => {
    const t = { income: 0, expense: 0, received: 0, paid: 0 }
    for (const e of entries ?? []) {
      if (e.status === 'canceled') continue
      if (e.kind === 'income') { t.income += e.amount_cents; if (e.status === 'paid') t.received += e.amount_cents }
      else { t.expense += e.amount_cents; if (e.status === 'paid') t.paid += e.amount_cents }
    }
    return t
  }, [entries])

  const categories = useMemo(() => [...new Set((entries ?? []).map((e) => e.category).filter(Boolean) as string[])].sort(), [entries])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (entries ?? []).filter((e) =>
      (kind === 'all' || e.kind === kind) &&
      (status === 'all' || (status === 'overdue' ? isOverdue(e) : e.status === status)) &&
      (!category || e.category === category) &&
      (!q || [e.description, e.supplier, e.contacts?.name, e.category].some((v) => v?.toLowerCase().includes(q))))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, kind, status, category, query])

  async function markPaid(e: FinanceEntry) {
    const { error } = await supabase.from('finance_entries').update({ status: 'paid', paid_date: today }).eq('id', e.id)
    if (error) return setError(errorMessage(error))
    void load()
  }

  function exportCSV() {
    downloadCSV(`financeiro-${month}.csv`,
      ['Tipo', 'Descrição', 'Categoria', 'Custo', 'Cliente/Fornecedor', 'Vencimento', 'Pagamento', 'Status', 'Forma de pagamento', 'Valor (R$)'],
      visible.map((e) => [e.kind === 'income' ? 'Receita' : 'Despesa', e.description, e.category, e.kind === 'expense' ? (e.cost_type === 'fixed' ? 'Fixo' : 'Variável') : '',
        e.contacts?.name ?? e.supplier, formatDate(e.due_date), formatDate(e.paid_date),
        isOverdue(e) ? 'Vencido' : statusLabel(e), e.payment_method, (e.kind === 'expense' ? '-' : '') + csvMoney(e.amount_cents)]))
  }

  if (!current) return null
  const result = totals.income - totals.expense

  return (
    <div className="space-y-8">
      <PageHeader title="Financeiro" description="Receitas, despesas, custos fixos e contas da empresa."
        action={canManage && tab === 'lancamentos' && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEditing('expense')}><Plus className="size-4" />Despesa</Button>
            <Button onClick={() => setEditing('income')}><Plus className="size-4" />Receita</Button>
          </div>
        )} />

      {error && <Alert tone="error">{error}</Alert>}

      <Tabs value={tab} onChange={setTab} items={[
        { value: 'lancamentos', label: 'Lançamentos' },
        { value: 'fixos', label: 'Custos fixos' },
        { value: 'contas', label: 'Contas e saldo' },
      ]} />

      {tab === 'fixos' && <RecurringTab accounts={accounts} canManage={canManage} onChanged={async () => { await supabase.rpc('generate_recurring_entries', { p_company_id: current.id }); void load() }} />}
      {tab === 'contas' && <AccountsTab accounts={accounts} canManage={canManage} onChanged={load} />}

      {tab === 'lancamentos' && (
        <div key="l" className="space-y-6 animate-page-in">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></Button>
            <p className="min-w-44 text-center text-[15px]">{monthLong(month)}</p>
            <Button variant="ghost" size="sm" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></Button>
            {month !== currentMonth() && <Button variant="ghost" size="sm" onClick={() => setMonth(currentMonth())}>Hoje</Button>}
          </div>

          <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Receitas do mês" value={formatBRL(totals.income)} note={`${formatBRL(totals.received)} recebido`} />
            <Stat label="Despesas do mês" value={formatBRL(totals.expense)} note={`${formatBRL(totals.paid)} pago`} />
            <Stat label="Resultado do mês" value={formatBRL(result)} tone={result < 0 ? 'negative' : result > 0 ? 'positive' : undefined}
              note="receitas − despesas (competência)" />
            <Stat label="Saldo calculado" value={summary ? formatBRL(summary.balance) : '—'}
              note={summary ? `a receber ${formatBRL(summary.receivable)} · a pagar ${formatBRL(summary.payable)}` : ''} />
          </div>

          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <Tabs value={kind} onChange={setKind} items={[
                { value: 'all', label: 'Tudo' }, { value: 'income', label: 'Receitas' }, { value: 'expense', label: 'Despesas' },
              ]} />
              <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}
                className={cn(controlClass, 'h-9 w-auto! [&>option]:bg-surface-2')}>
                <option value="all">Todos os status</option>
                <option value="pending">Pendentes</option>
                <option value="overdue">Vencidos</option>
                <option value="paid">Pagos</option>
                <option value="canceled">Cancelados</option>
              </select>
              <select aria-label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)}
                className={cn(controlClass, 'h-9 w-auto! [&>option]:bg-surface-2')}>
                <option value="">Todas as categorias</option>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </select>
              <div className="relative ml-auto min-w-48 flex-1 sm:max-w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" aria-label="Buscar lançamentos"
                  className={cn(controlClass, 'h-9 pl-9')} />
              </div>
              <Button variant="ghost" size="sm" onClick={exportCSV} disabled={!visible.length}><Download className="size-4" />CSV</Button>
            </div>

            {entries === null ? (
              <p className="px-6 py-10 text-center text-[13px] text-fg-subtle">Carregando…</p>
            ) : visible.length === 0 ? (
              <EmptyState icon={Wallet} title={entries.length ? 'Nada com esses filtros' : 'Nenhum lançamento neste mês'}>
                {canManage && !entries.length && 'Cadastre uma receita ou despesa, ou configure seus custos fixos.'}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {visible.map((e) => (
                  <li key={e.id}>
                    <div role="button" tabIndex={0} onClick={() => canManage && setEditing(e)}
                      onKeyDown={(ev) => { if (ev.key === 'Enter' && canManage) setEditing(e) }}
                      className={cn('flex items-center gap-4 px-5 py-3.5 transition-colors', canManage && 'cursor-pointer hover:bg-white/[0.02]',
                        e.status === 'canceled' && 'opacity-50')}>
                      <div className="w-14 shrink-0 text-[12px] tabular-nums text-fg-subtle">{formatDate(e.due_date).slice(0, 5)}</div>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-[14px] text-fg">
                          {e.description}
                          {e.recurring_id && <Repeat className="size-3 shrink-0 text-fg-subtle" aria-label="Custo fixo" />}
                          {e.attachment_path && <Paperclip className="size-3 shrink-0 text-fg-subtle" aria-label="Com anexo" />}
                        </p>
                        <p className="truncate text-[12px] text-fg-subtle">
                          {[e.category, e.contacts?.name ?? e.supplier, e.payment_method].filter(Boolean).join(' · ') || (e.kind === 'income' ? 'Receita' : 'Despesa')}
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        {isOverdue(e) ? <Badge tone="negative">Vencido</Badge>
                          : e.status === 'paid' ? <Badge tone="positive">{e.kind === 'income' ? 'Recebido' : 'Pago'}</Badge>
                          : e.status === 'canceled' ? <Badge>Cancelado</Badge> : <Badge tone="warning">Pendente</Badge>}
                      </div>
                      <div className={cn('w-28 shrink-0 text-right text-[14px] tabular-nums', e.kind === 'income' ? 'text-positive' : 'text-fg')}>
                        {e.kind === 'expense' ? '−' : '+'}{formatBRL(e.amount_cents).replace('R$', '').trim()}
                      </div>
                      {canManage && (
                        <div className="hidden w-24 shrink-0 justify-end md:flex">
                          {e.status === 'pending' && (
                            <Button size="sm" variant="ghost" onClick={(ev) => { ev.stopPropagation(); void markPaid(e) }}>
                              {e.kind === 'income' ? 'Recebi' : 'Paguei'}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="text-[12px] text-fg-subtle">
            Resultado do mês considera receitas e despesas pela data de vencimento (competência), não é lucro contábil.
            Saldo calculado = saldos iniciais das contas + tudo que foi recebido − tudo que foi pago.
          </p>
        </div>
      )}

      {editing && (
        <EntryDialog
          initial={typeof editing === 'string' ? null : editing}
          kind={typeof editing === 'string' ? editing : editing.kind}
          accounts={accounts} contacts={contacts}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load() }} />
      )}
    </div>
  )
}

function statusLabel(e: FinanceEntry) {
  if (e.status === 'paid') return e.kind === 'income' ? 'Recebido' : 'Pago'
  return e.status === 'canceled' ? 'Cancelado' : 'Pendente'
}

export function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'positive' | 'negative' }) {
  return (
    <Card className="p-5">
      <p className="text-[12px] text-fg-muted">{label}</p>
      <p className={cn('mt-2 truncate text-[22px] font-light tabular-nums tracking-[-0.02em] sm:text-[26px]',
        tone === 'positive' && 'text-positive', tone === 'negative' && 'text-negative')}>{value}</p>
      {note && <p className="mt-1 truncate text-[11px] text-fg-subtle">{note}</p>}
    </Card>
  )
}
