import { formatBRL } from '@/lib/labels'

export interface DashboardSummary {
  finance?: {
    income_month: number; expense_month: number; income_prev: number; expense_prev: number
    received_month: number; paid_month: number; payable: number; receivable: number
    overdue_count: number; due_soon_count: number; balance: number; entries_total: number
    series: { month: string; income: number; expense: number }[]
  }
  crm?: {
    contacts_total: number; contacts_month: number; leads_open: number; leads_month: number
    won_month: number; won_value_month: number; won_90d: number; lost_90d: number; stale: number
    pipeline_value: number; by_source: { source: string; n: number }[]
  }
  tasks?: { open: number; overdue: number; mine: number; done_month: number }
}

function pct(now: number, prev: number): number | null {
  if (!prev) return null
  return Math.round(((now - prev) / prev) * 100)
}

/**
 * RICH Insights (versão por regras): frases montadas só com os números reais
 * da empresa. Nada é estimado ou inventado. A versão com IA entra na Fase 3.
 */
export function buildInsights(s: DashboardSummary): string[] {
  const out: string[] = []
  const f = s.finance
  if (f && f.entries_total > 0) {
    const inc = pct(f.income_month, f.income_prev)
    if (inc !== null && inc !== 0) out.push(`As receitas do mês estão ${Math.abs(inc)}% ${inc > 0 ? 'acima' : 'abaixo'} do mês passado (${formatBRL(f.income_month)}).`)
    else if (f.income_month > 0) out.push(`Este mês tem ${formatBRL(f.income_month)} em receitas lançadas.`)
    const exp = pct(f.expense_month, f.expense_prev)
    if (exp !== null && exp !== 0) out.push(`As despesas ${exp > 0 ? 'aumentaram' : 'caíram'} ${Math.abs(exp)}% em relação ao mês anterior.`)
    const result = f.income_month - f.expense_month
    if (f.income_month || f.expense_month) out.push(`O resultado do mês até agora é ${formatBRL(result)}${result < 0 ? ', as despesas estão maiores que as receitas' : ''}.`)
    if (f.overdue_count > 0) out.push(`${f.overdue_count} ${f.overdue_count === 1 ? 'lançamento está vencido' : 'lançamentos estão vencidos'} sem baixa.`)
    if (f.due_soon_count > 0) out.push(`${f.due_soon_count} ${f.due_soon_count === 1 ? 'conta vence' : 'contas vencem'} nos próximos 7 dias.`)
  }
  const c = s.crm
  if (c && (c.contacts_total > 0 || c.leads_open > 0)) {
    if (c.contacts_month > 0) out.push(`${c.contacts_month} ${c.contacts_month === 1 ? 'cliente novo cadastrado' : 'clientes novos cadastrados'} neste mês.`)
    if (c.won_month > 0) out.push(`${c.won_month} ${c.won_month === 1 ? 'venda concluída' : 'vendas concluídas'} no mês, somando ${formatBRL(c.won_value_month)}.`)
    if (c.stale > 0) out.push(`${c.stale} ${c.stale === 1 ? 'oportunidade está' : 'oportunidades estão'} sem nenhuma atividade há mais de 7 dias.`)
    if (c.leads_open > 0 && c.pipeline_value > 0) out.push(`Há ${formatBRL(c.pipeline_value)} em negociação no funil.`)
  }
  const t = s.tasks
  if (t && t.overdue > 0) out.push(`${t.overdue} ${t.overdue === 1 ? 'tarefa está atrasada' : 'tarefas estão atrasadas'}.`)
  return out
}
