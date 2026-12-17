// Tipos dos módulos de gestão (Fase 2)
export type EntryKind = 'income' | 'expense'
export type EntryStatus = 'pending' | 'paid' | 'canceled'
export type CostType = 'fixed' | 'variable'
export type DealStage = 'new' | 'contacted' | 'negotiation' | 'proposal' | 'waiting' | 'won' | 'lost'
export type TaskStatus = 'todo' | 'doing' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface FinanceAccount { id: string; company_id: string; name: string; opening_balance_cents: number; archived: boolean }

export interface FinanceEntry {
  id: string
  company_id: string
  kind: EntryKind
  description: string
  amount_cents: number
  due_date: string
  paid_date: string | null
  status: EntryStatus
  category: string | null
  cost_type: CostType
  payment_method: string | null
  contact_id: string | null
  supplier: string | null
  account_id: string | null
  recurring_id: string | null
  deal_id: string | null
  attachment_path: string | null
  notes: string | null
  created_at: string
  contacts?: { name: string } | null
}

export interface FinanceRecurring {
  id: string
  company_id: string
  kind: EntryKind
  description: string
  amount_cents: number
  category: string | null
  supplier: string | null
  payment_method: string | null
  account_id: string | null
  day_of_month: number
  start_month: string
  end_month: string | null
  active: boolean
}

export interface Contact {
  id: string
  company_id: string
  name: string
  phone: string | null
  email: string | null
  company_name: string | null
  document: string | null
  address: string | null
  notes: string | null
  tags: string[]
  source: string | null
  owner_id: string | null
  created_at: string
}

export interface Deal {
  id: string
  company_id: string
  contact_id: string
  title: string
  value_cents: number
  stage: DealStage
  position: number
  owner_id: string | null
  expected_close: string | null
  lost_reason: string | null
  closed_at: string | null
  last_activity_at: string
  created_at: string
  contacts?: { name: string; phone: string | null } | null
}

export interface Interaction {
  id: string
  contact_id: string
  deal_id: string | null
  kind: 'note' | 'call' | 'email' | 'meeting' | 'whatsapp' | 'stage'
  body: string
  created_by: string | null
  created_at: string
}

export interface Department { id: string; company_id: string; name: string }

export interface Task {
  id: string
  company_id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
  assignee_id: string | null
  department_id: string | null
  contact_id: string | null
  deal_id: string | null
  position: number
  completed_at: string | null
  created_by: string | null
  created_at: string
}

export interface TaskComment { id: string; task_id: string; author_id: string | null; body: string; created_at: string }

export const STAGES: { id: DealStage; label: string }[] = [
  { id: 'new', label: 'Novo lead' },
  { id: 'contacted', label: 'Primeiro contato' },
  { id: 'negotiation', label: 'Em negociação' },
  { id: 'proposal', label: 'Proposta enviada' },
  { id: 'waiting', label: 'Aguardando resposta' },
  { id: 'won', label: 'Venda concluída' },
  { id: 'lost', label: 'Venda perdida' },
]
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.id, s.label])) as Record<DealStage, string>

export const TASK_STATUSES: { id: TaskStatus; label: string }[] = [
  { id: 'todo', label: 'A fazer' },
  { id: 'doing', label: 'Em andamento' },
  { id: 'review', label: 'Em revisão' },
  { id: 'done', label: 'Concluída' },
]
export const TASK_STATUS_LABEL = Object.fromEntries(TASK_STATUSES.map((s) => [s.id, s.label])) as Record<TaskStatus, string>
export const PRIORITY_LABEL: Record<TaskPriority, string> = { low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' }

export const INTERACTION_LABEL: Record<Interaction['kind'], string> = {
  note: 'Anotação', call: 'Ligação', email: 'E-mail', meeting: 'Reunião', whatsapp: 'WhatsApp', stage: 'Etapa',
}

export const EXPENSE_CATEGORIES = ['Aluguel', 'Internet', 'Energia', 'Água', 'Salários', 'Assinaturas', 'Fornecedores',
  'Impostos', 'Marketing', 'Transporte', 'Material', 'Outros']
export const INCOME_CATEGORIES = ['Vendas', 'Serviços', 'Mensalidades', 'Comissões', 'Outros']
export const PAYMENT_METHODS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência']
export const CONTACT_SOURCES = ['Indicação', 'Instagram', 'Facebook', 'Google', 'Site', 'WhatsApp', 'Loja física', 'Evento', 'Outro']
