import { Download, Printer } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { BarChart, HBarList, SERIES_COLORS } from '@/components/charts/BarChart'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { Input } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { useCompany } from '@/contexts/CompanyContext'
import { compactBRL, csvMoney, downloadCSV, formatDate, monthShort, toISODate, todayISO } from '@/lib/format'
import { formatBRL } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import { STAGE_LABEL, type DealStage } from '@/types/business'

type Preset = 'mes' | '3m' | '6m' | '12m' | 'ano' | 'custom'

interface Report {
  finance?: {
    monthly: { month: string; income: number; expense: number; fixed: number; cash_in: number; cash_out: number }[]
    by_category: { kind: 'income' | 'expense'; category: string; total: number }[]
    overdue: { count: number; total: number }
    overdue_receivable: { count: number; total: number }
    upcoming: { count: number; total: number }
  }
  crm?: {
    by_stage: Partial<Record<DealStage, { n: number; value: number }>>
    won: { n: number; value: number }
    lost: { n: number; value: number }
    new_contacts: number
    by_source: { source: string; contacts: number; won: number }[]
    lost_reasons: { reason: string; n: number }[]
    stale: number
  }
  tasks?: {
    by_assignee: { user_id: string | null; name: string | null; done: number; open: number; overdue: number }[]
    created: number
    done: number
  }
}

function presetRange(p: Preset): { from: string; to: string } {
  const now = new Date()
  const to = todayISO()
  const back = (months: number) => toISODate(new Date(now.getFullYear(), now.getMonth() - months + 1, 1))
  if (p === 'mes') return { from: back(1), to: toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) }
  if (p === '3m') return { from: back(3), to }
  if (p === '6m') return { from: back(6), to }
  if (p === 'ano') return { from: `${now.getFullYear()}-01-01`, to }
  return { from: back(12), to }
}

export function ReportsPage() {
  const { current } = useCompany()
  const [preset, setPreset] = useState<Preset>('6m')
  const [range, setRange] = useState(presetRange('6m'))
  const [data, setData] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!current) return
    const { data, error } = await supabase.rpc('report_summary', { p_company_id: current.id, p_from: range.from, p_to: range.to })
    setError(error ? errorMessage(error) : null)
    setData((data ?? {}) as Report)
  }, [current, range])
  useEffect(() => { void load() }, [load])

  function choose(p: Preset) {
    setPreset(p)
    if (p !== 'custom') setRange(presetRange(p))
  }

  function exportFinance() {
    const f = data?.finance
    if (!f) return
    downloadCSV(`relatorio-financeiro-${range.from}-a-${range.to}.csv`,
      ['Mês', 'Receitas (R$)', 'Despesas (R$)', 'Custos fixos (R$)', 'Resultado (R$)', 'Entrou no caixa (R$)', 'Saiu do caixa (R$)', 'Fluxo de caixa (R$)'],
      f.monthly.map((m) => [m.month, csvMoney(m.income), csvMoney(m.expense), csvMoney(m.fixed), csvMoney(m.income - m.expense),
        csvMoney(m.cash_in), csvMoney(m.cash_out), csvMoney(m.cash_in - m.cash_out)]))
  }

  if (!current) return null
  const f = data?.finance
  const c = data?.crm
  const t = data?.tasks
  const totals = f?.monthly.reduce((a, m) => ({
    income: a.income + m.income, expense: a.expense + m.expense, fixed: a.fixed + m.fixed, cashIn: a.cashIn + m.cash_in, cashOut: a.cashOut + m.cash_out,
  }), { income: 0, expense: 0, fixed: 0, cashIn: 0, cashOut: 0 })
  const conversion = c && c.won.n + c.lost.n > 0 ? Math.round((c.won.n / (c.won.n + c.lost.n)) * 100) : null

  return (
    <div className="space-y-8 print:space-y-6">
      <PageHeader title="Relatórios" description={`${current.name} · ${formatDate(range.from)} a ${formatDate(range.to)}`}
        action={<div className="flex gap-2 print:hidden">
          {f && <Button variant="secondary" onClick={exportFinance}><Download className="size-4" />CSV</Button>}
          <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" />PDF</Button>
        </div>} />

      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <Tabs value={preset} onChange={choose} items={[
          { value: 'mes', label: 'Este mês' }, { value: '3m', label: '3 meses' }, { value: '6m', label: '6 meses' },
          { value: '12m', label: '12 meses' }, { value: 'ano', label: 'Este ano' }, { value: 'custom', label: 'Período' },
        ]} />
        {preset === 'custom' && (
          <div className="flex gap-2">
            <div className="w-40"><Input label="De" type="date" value={range.from} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} /></div>
            <div className="w-40"><Input label="Até" type="date" value={range.to} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} /></div>
          </div>
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {data && !f && !c && !t && <p className="text-[13px] text-fg-muted">Seu papel não tem acesso a dados para relatórios.</p>}

      {f && totals && (
        <section className="space-y-4">
          <h2 className="text-[13px] text-fg-muted">Financeiro</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Mini label="Faturamento bruto" value={formatBRL(totals.income)} />
            <Mini label="Despesas totais" value={formatBRL(totals.expense)} note={`fixos ${formatBRL(totals.fixed)} · variáveis ${formatBRL(totals.expense - totals.fixed)}`} />
            <Mini label="Resultado operacional estimado" value={formatBRL(totals.income - totals.expense)} tone={totals.income - totals.expense < 0 ? 'negative' : 'positive'} />
            <Mini label="Fluxo de caixa" value={formatBRL(totals.cashIn - totals.cashOut)} note={`entrou ${formatBRL(totals.cashIn)} · saiu ${formatBRL(totals.cashOut)}`} />
          </div>
          <Card className="p-6">
            <p className="mb-4 text-[13px] text-fg-muted">Receitas e despesas por mês</p>
            <BarChart ariaLabel="Receitas e despesas por mês" format={formatBRL} axisFormat={compactBRL}
              series={[{ key: 'income', label: 'Receitas' }, { key: 'expense', label: 'Despesas' }]}
              data={f.monthly.map((m) => ({ label: monthShort(m.month), values: { income: m.income, expense: m.expense } }))} />
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Comparação entre meses" />
              <div className="overflow-x-auto px-2 pb-3">
                <table className="w-full text-[13px]">
                  <thead><tr className="text-left text-[12px] text-fg-subtle">
                    <th className="px-4 py-2 font-normal">Mês</th><th className="px-4 py-2 text-right font-normal">Resultado</th>
                    <th className="px-4 py-2 text-right font-normal">Fluxo de caixa</th>
                  </tr></thead>
                  <tbody className="divide-y divide-line">
                    {f.monthly.map((m) => (
                      <tr key={m.month}>
                        <td className="px-4 py-2.5 text-fg-muted">{monthShort(m.month)}</td>
                        <td className={cn('px-4 py-2.5 text-right tabular-nums', m.income - m.expense < 0 && 'text-negative')}>{formatBRL(m.income - m.expense)}</td>
                        <td className={cn('px-4 py-2.5 text-right tabular-nums', m.cash_in - m.cash_out < 0 && 'text-negative')}>{formatBRL(m.cash_in - m.cash_out)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card className="p-6">
              <p className="mb-4 text-[13px] text-fg-muted">Contas</p>
              <dl className="space-y-3 text-[13px]">
                <Row label="Contas a pagar vencidas" value={`${f.overdue.count} · ${formatBRL(f.overdue.total)}`} tone={f.overdue.count ? 'negative' : undefined} />
                <Row label="Contas a receber vencidas" value={`${f.overdue_receivable.count} · ${formatBRL(f.overdue_receivable.total)}`} tone={f.overdue_receivable.count ? 'negative' : undefined} />
                <Row label="Contas a pagar futuras" value={`${f.upcoming.count} · ${formatBRL(f.upcoming.total)}`} />
              </dl>
              <p className="mb-3 mt-6 text-[13px] text-fg-muted">Despesas por categoria</p>
              {f.by_category.filter((x) => x.kind === 'expense').length === 0 ? <p className="text-[13px] text-fg-subtle">Sem despesas no período.</p> : (
                <HBarList format={formatBRL} color={SERIES_COLORS[1]}
                  items={f.by_category.filter((x) => x.kind === 'expense').slice(0, 8).map((x) => ({ label: x.category, value: x.total }))} />
              )}
            </Card>
          </div>
          <p className="text-[12px] text-fg-subtle">Faturamento e resultado usam a data de vencimento (competência). Fluxo de caixa usa a data em que o dinheiro entrou ou saiu.</p>
        </section>
      )}

      {c && (
        <section className="space-y-4 print:break-before-page">
          <h2 className="text-[13px] text-fg-muted">Comercial</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Mini label="Novos clientes" value={String(c.new_contacts)} />
            <Mini label="Vendas concluídas" value={String(c.won.n)} note={formatBRL(c.won.value)} />
            <Mini label="Vendas perdidas" value={String(c.lost.n)} note={formatBRL(c.lost.value)} />
            <Mini label="Taxa de conversão" value={conversion === null ? '—' : `${conversion}%`} note="concluídas ÷ (concluídas + perdidas)" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-6">
              <p className="mb-4 text-[13px] text-fg-muted">Origem dos clientes</p>
              {c.by_source.length === 0 ? <p className="text-[13px] text-fg-subtle">Nenhum cliente no período.</p> : (
                <HBarList format={(v) => String(v)} items={c.by_source.map((s) => ({ label: s.source, value: s.contacts, note: s.won ? `${s.won} ${s.won === 1 ? 'venda' : 'vendas'}` : undefined }))} />
              )}
            </Card>
            <Card className="p-6">
              <p className="mb-4 text-[13px] text-fg-muted">Oportunidades criadas no período, por etapa atual</p>
              {Object.keys(c.by_stage).length === 0 ? <p className="text-[13px] text-fg-subtle">Nenhuma oportunidade no período.</p> : (
                <HBarList format={(v) => String(v)} items={(Object.keys(STAGE_LABEL) as DealStage[]).filter((s) => c.by_stage[s])
                  .map((s) => ({ label: STAGE_LABEL[s], value: c.by_stage[s]!.n, note: formatBRL(c.by_stage[s]!.value) }))} />
              )}
              {c.lost_reasons.length > 0 && (
                <>
                  <p className="mb-3 mt-6 text-[13px] text-fg-muted">Motivos de perda</p>
                  <HBarList format={(v) => String(v)} color={SERIES_COLORS[1]} items={c.lost_reasons.map((r) => ({ label: r.reason, value: r.n }))} />
                </>
              )}
              {c.stale > 0 && <p className="mt-6 text-[13px] text-warning">{c.stale} oportunidades em aberto sem atividade há mais de 7 dias.</p>}
            </Card>
          </div>
        </section>
      )}

      {t && (
        <section className="space-y-4">
          <h2 className="text-[13px] text-fg-muted">Produtividade</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Mini label="Tarefas criadas" value={String(t.created)} />
            <Mini label="Tarefas concluídas" value={String(t.done)} />
          </div>
          {t.by_assignee.length > 0 && (
            <Card>
              <div className="overflow-x-auto px-2 py-3">
                <table className="w-full text-[13px]">
                  <thead><tr className="text-left text-[12px] text-fg-subtle">
                    <th className="px-4 py-2 font-normal">Pessoa</th><th className="px-4 py-2 text-right font-normal">Concluídas no período</th>
                    <th className="px-4 py-2 text-right font-normal">Em aberto hoje</th><th className="px-4 py-2 text-right font-normal">Atrasadas hoje</th>
                  </tr></thead>
                  <tbody className="divide-y divide-line">
                    {t.by_assignee.map((p) => (
                      <tr key={p.user_id ?? 'none'}>
                        <td className="px-4 py-2.5">{p.user_id ? p.name || 'Membro' : 'Sem responsável'}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{p.done}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-fg-muted">{p.open}</td>
                        <td className={cn('px-4 py-2.5 text-right tabular-nums', p.overdue ? 'text-negative' : 'text-fg-subtle')}>{p.overdue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </section>
      )}
    </div>
  )
}

function Mini({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'positive' | 'negative' }) {
  return (
    <Card className="p-5">
      <p className="text-[12px] text-fg-muted">{label}</p>
      <p className={cn('mt-2 truncate text-[22px] font-light tabular-nums tracking-[-0.02em]', tone === 'negative' && 'text-negative', tone === 'positive' && 'text-positive')}>{value}</p>
      {note && <p className="mt-1 truncate text-[11px] text-fg-subtle">{note}</p>}
    </Card>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'negative' }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-fg-muted">{label}</dt>
      <dd className={cn('tabular-nums', tone === 'negative' && 'text-negative')}>{value}</dd>
    </div>
  )
}
