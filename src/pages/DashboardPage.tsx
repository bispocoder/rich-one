import { ArrowUpRight, Check, CheckSquare, ShoppingBag, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart } from '@/components/charts/BarChart'
import { MetricGroup } from '@/components/dashboard/MetricGroup'
import { Card } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import { compactBRL, monthShort } from '@/lib/format'
import { buildInsights, type DashboardSummary } from '@/lib/insights'
import { formatBRL, ROLE_LABELS } from '@/lib/labels'
import { SEASON } from '@/lib/season'
import { supabase } from '@/lib/supabase'
import type { AppRole, Company } from '@/types/domain'


export function DashboardPage() {
  const { profile } = useAuth()
  const { current, can } = useCompany()
  const [company, setCompany] = useState<Company | null>(null)
  const [roleCounts, setRoleCounts] = useState<Partial<Record<AppRole, number>> | null>(null)
  const [summary, setSummary] = useState<DashboardSummary | null>(null)

  useEffect(() => {
    if (!current) return
    let active = true
    supabase.from('companies').select('*').eq('id', current.id).maybeSingle()
      .then(({ data }) => { if (active) setCompany(data as Company | null) })
    const loadSummary = () => supabase.rpc('dashboard_summary', { p_company_id: current.id })
      .then(({ data }) => { if (active) setSummary((data ?? {}) as DashboardSummary) })
    // custos fixos do mês entram antes de calcular os indicadores
    if (can('finance.manage')) void supabase.rpc('generate_recurring_entries', { p_company_id: current.id }).then(loadSummary)
    else void loadSummary()
    if (can('members.view')) {
      supabase.from('company_members').select('role').eq('company_id', current.id).eq('status', 'active')
        .then(({ data }) => {
          if (!active) return
          const counts: Partial<Record<AppRole, number>> = {}
          for (const row of (data ?? []) as { role: AppRole }[]) counts[row.role] = (counts[row.role] ?? 0) + 1
          setRoleCounts(counts)
        })
    }
    return () => { active = false }
  }, [current, can])

  if (!current) return null
  const firstName = profile?.full_name?.split(' ')[0]
  const todayRaw = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const today = todayRaw.charAt(0).toUpperCase() + todayRaw.slice(1)
  const memberTotal = roleCounts ? Object.values(roleCounts).reduce((a, b) => a + (b ?? 0), 0) : null

  const steps = [
    { done: Boolean(company?.document), label: 'Completar os dados da empresa', to: '/configuracoes/empresa', show: can('company.update') },
    { done: (memberTotal ?? 0) > 1, label: 'Convidar a equipe', to: '/configuracoes/equipe', show: can('members.manage') },
    { done: Boolean(profile?.avatar_path), label: 'Adicionar sua foto de perfil', to: '/configuracoes/perfil', show: true },
  ].filter((s) => s.show)
  const pending = steps.filter((s) => !s.done)
  const insights = summary ? buildInsights(summary) : []
  const f = summary?.finance
  const c = summary?.crm
  const t = summary?.tasks
  const money = (v: number | undefined) => (v == null ? null : formatBRL(v))
  const conversion = c && c.won_90d + c.lost_90d > 0 ? `${Math.round((c.won_90d / (c.won_90d + c.lost_90d)) * 100)}%` : null

  return (
    <div className="stagger space-y-10">
      <div>
        <p className="text-[13px] text-fg-subtle">{today}{SEASON === 'natal' && ' · Boas festas'}</p>
        <h1 className="mt-1 text-[32px] font-light leading-tight tracking-[-0.02em] sm:text-[40px]">
          {firstName ? <>Olá, {firstName}</> : 'Visão geral'}
        </h1>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card className="p-6">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13px] text-fg-muted">RICH Insights</p>
            <p className="text-[11px] text-fg-subtle">calculado com os dados da empresa</p>
          </div>
          {summary === null ? <p className="mt-3 text-[13px] text-fg-subtle">Carregando…</p>
            : insights.length === 0 ? (
              <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-fg">
                Quando houver lançamentos, clientes e tarefas, você verá aqui um resumo do mês feito a partir dos dados reais da {current.name}.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {insights.slice(0, 6).map((t) => (
                  <li key={t} className="flex gap-2.5 text-[14px] leading-relaxed text-fg">
                    <span className="mt-2.5 size-1 shrink-0 rounded-full bg-brand-400" />{t}
                  </li>
                ))}
              </ul>
            )}
        </Card>

        {pending.length > 0 ? (
          <Card className="p-6">
            <div className="flex items-baseline justify-between">
              <p className="text-[13px] text-fg-muted">Para começar</p>
              <p className="text-[12px] tabular-nums text-fg-subtle">{steps.length - pending.length}/{steps.length}</p>
            </div>
            <div className="mt-3 h-px w-full overflow-hidden rounded-full bg-line">
              <div className="h-full bg-brand-400 transition-[width] duration-700 ease-[var(--ease-out-soft)]"
                style={{ width: `${((steps.length - pending.length) / steps.length) * 100}%` }} />
            </div>
            <ul className="mt-4 space-y-1">
              {steps.map((s) => (
                <li key={s.label}>
                  <Link to={s.to} className={cn('group flex items-center gap-3 rounded-xl py-2 text-[13px] transition-colors',
                    s.done ? 'pointer-events-none text-fg-subtle' : 'text-fg hover:text-brand-300')}>
                    <span className={cn('grid size-4 place-items-center rounded-full border',
                      s.done ? 'border-transparent bg-positive/15 text-positive' : 'border-line-strong')}>
                      {s.done && <Check className="size-2.5" strokeWidth={3} />}
                    </span>
                    <span className="flex-1">{s.label}</span>
                    {!s.done && <ArrowUpRight className="size-3.5 text-fg-subtle transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-300" />}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : roleCounts ? (
          <Card className="p-6">
            <p className="text-[13px] text-fg-muted">Equipe</p>
            <p className="mt-3 text-[40px] font-light leading-none tracking-[-0.02em] tabular-nums">{memberTotal}</p>
            <p className="mt-2 text-[13px] text-fg-subtle">
              {(Object.keys(ROLE_LABELS) as AppRole[]).filter((r) => roleCounts[r]).map((r) => `${roleCounts[r]} ${ROLE_LABELS[r].toLowerCase()}`).join(' · ')}
            </p>
          </Card>
        ) : <span />}
      </div>

      <section className="space-y-4">
        <h2 className="text-[13px] text-fg-muted">Indicadores do mês</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {can('finance.view') && (
            <Link to="/financeiro" className="block">
              <MetricGroup title="Financeiro" icon={Wallet} metrics={[
                { label: 'Faturamento do mês', value: money(f?.income_month) },
                { label: 'Despesas do mês', value: money(f?.expense_month) },
                { label: 'Lucro estimado', value: f ? formatBRL(f.income_month - f.expense_month) : null },
                { label: 'Saldo calculado', value: money(f?.balance) },
                { label: 'A pagar', value: money(f?.payable) },
                { label: 'A receber', value: money(f?.receivable) },
              ]} />
            </Link>
          )}
          {can('crm.view') && (
            <Link to="/clientes" className="block">
              <MetricGroup title="Comercial" icon={ShoppingBag} metrics={[
                { label: 'Clientes', value: c ? String(c.contacts_total) : null },
                { label: 'Novos clientes', value: c ? String(c.contacts_month) : null },
                { label: 'Leads no mês', value: c ? String(c.leads_month) : null },
                { label: 'Vendas no mês', value: c ? String(c.won_month) : null },
                { label: 'Conversão (90 dias)', value: conversion },
                { label: 'Em negociação', value: c ? `R$ ${compactBRL(c.pipeline_value)}` : null },
              ]} />
            </Link>
          )}
          {can('tasks.view') && t && (
            <Link to="/tarefas" className="block">
              <MetricGroup title="Tarefas" icon={CheckSquare} metrics={[
                { label: 'Em aberto', value: String(t.open) },
                { label: 'Atrasadas', value: String(t.overdue) },
                { label: 'Minhas', value: String(t.mine) },
                { label: 'Concluídas no mês', value: String(t.done_month) },
              ]} />
            </Link>
          )}
          {f && f.entries_total > 0 && (
            <Card className="p-6">
              <p className="mb-4 text-[13px] text-fg-muted">Receitas e despesas · últimos 6 meses</p>
              <BarChart ariaLabel="Receitas e despesas dos últimos 6 meses" height={170} format={formatBRL} axisFormat={compactBRL}
                series={[{ key: 'income', label: 'Receitas' }, { key: 'expense', label: 'Despesas' }]}
                data={f.series.map((m) => ({ label: monthShort(m.month), values: { income: m.income, expense: m.expense } }))} />
            </Card>
          )}
        </div>
        <p className="text-[12px] text-fg-subtle">Atendimentos pela IA e redes sociais aparecem aqui quando esses módulos forem lançados.</p>
      </section>
    </div>
  )
}
