import type { AppRole, SubscriptionStatus } from '@/types/domain'

export const ROLE_LABELS: Record<AppRole, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  manager: 'Gerente',
  finance: 'Financeiro',
  sales: 'Comercial',
  marketing: 'Marketing',
  agent: 'Atendente',
}

export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  owner: 'Acesso total, incluindo gerenciar proprietários e administradores.',
  admin: 'Acesso total à empresa, exceto gerenciar proprietários e administradores.',
  manager: 'Gestão das áreas comercial, atendimento, marketing, tarefas e relatórios.',
  finance: 'Financeiro completo e relatórios.',
  sales: 'CRM, funil de vendas e atendimento.',
  marketing: 'Redes sociais e conteúdo.',
  agent: 'Atendimento de conversas e consulta de clientes.',
}

/** Papéis que podem ser atribuídos por convite (proprietário é por transferência) */
export const INVITABLE_ROLES: AppRole[] = ['admin', 'manager', 'finance', 'sales', 'marketing', 'agent']

export const SUBSCRIPTION_LABELS: Record<SubscriptionStatus, string> = {
  pending: 'Cobrança não configurada',
  trialing: 'Período de teste',
  active: 'Ativa',
  past_due: 'Pagamento pendente',
  canceled: 'Cancelada',
  suspended: 'Suspensa',
}

export const AUDIT_LABELS: Record<string, string> = {
  'company.created': 'Empresa criada',
  'company.updated': 'Dados da empresa alterados',
  'invitation.created': 'Convite enviado',
  'invitation.revoked': 'Convite cancelado',
  'member.joined': 'Membro entrou na equipe',
  'member.updated': 'Acesso de membro alterado',
  'member.removed': 'Membro removido',
  'member.left': 'Membro saiu da empresa',
  'finance_entries.deleted': 'Lançamento financeiro excluído',
  'contacts.deleted': 'Cliente excluído',
  'deals.deleted': 'Oportunidade excluída',
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function initials(name: string | null | undefined, fallback = '?'): string {
  const src = (name ?? '').trim()
  if (!src) return fallback
  const parts = src.split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** Formata CPF (11) ou CNPJ (14) a partir de dígitos */
export function formatDocument(doc: string | null): string {
  if (!doc) return ''
  if (doc.length === 11) return doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (doc.length === 14) return doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return doc
}

/** Valida CPF/CNPJ pelos dígitos verificadores */
export function isValidDocument(raw: string): boolean {
  const d = raw.replace(/\D/g, '')
  if (d.length === 11) {
    if (/^(\d)\1+$/.test(d)) return false
    const calc = (len: number) => {
      let sum = 0
      for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i)
      const r = (sum * 10) % 11
      return r === 10 ? 0 : r
    }
    return calc(9) === Number(d[9]) && calc(10) === Number(d[10])
  }
  if (d.length === 14) {
    if (/^(\d)\1+$/.test(d)) return false
    const calc = (len: number) => {
      const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      const sum = weights.reduce((acc, w, i) => acc + Number(d[i]) * w, 0)
      const r = sum % 11
      return r < 2 ? 0 : 11 - r
    }
    return calc(12) === Number(d[12]) && calc(13) === Number(d[13])
  }
  return false
}
