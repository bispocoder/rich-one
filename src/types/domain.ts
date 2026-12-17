// Tipos do domínio da Fase 1. Quando o projeto Supabase existir, gere os tipos
// completos com: npx supabase gen types typescript --project-id <id> > src/types/database.ts

export type AppRole = 'owner' | 'admin' | 'manager' | 'finance' | 'sales' | 'marketing' | 'agent'
export type CompanyStatus = 'active' | 'suspended' | 'canceled'
export type MemberStatus = 'active' | 'disabled'
export type SubscriptionStatus = 'pending' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'suspended'

export type Permission =
  | 'dashboard.view' | 'company.view' | 'company.update'
  | 'members.view' | 'members.manage' | 'billing.view' | 'audit.view'
  | 'finance.view' | 'finance.manage' | 'crm.view' | 'crm.manage'
  | 'whatsapp.view' | 'whatsapp.reply' | 'marketing.view' | 'marketing.manage'
  | 'tasks.view' | 'tasks.manage' | 'automations.manage' | 'reports.view' | 'ai.configure'

export interface Profile {
  id: string
  full_name: string | null
  avatar_path: string | null
  phone: string | null
  last_company_id: string | null
}

export interface CompanySummary {
  id: string
  name: string
  logo_path: string | null
  plan_id: string
  status: CompanyStatus
  role: AppRole
}

export interface Company {
  id: string
  name: string
  legal_name: string | null
  document: string | null
  email: string | null
  phone: string | null
  logo_path: string | null
  timezone: string
  currency: string
  plan_id: string
  status: CompanyStatus
  created_at: string
}

export interface Member {
  user_id: string
  email: string
  full_name: string | null
  avatar_path: string | null
  role: AppRole
  status: MemberStatus
  created_at: string
}

export interface Invitation {
  id: string
  email: string
  role: AppRole
  expires_at: string
  accepted_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface Plan {
  id: string
  name: string
  price_cents: number
  currency: string
  features: string[]
  sort_order: number
}

export interface Subscription {
  plan_id: string
  status: SubscriptionStatus
  current_period_end: string | null
  cancel_at: string | null
}

export interface Notification {
  id: string
  kind: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

export interface AuditLog {
  id: number
  actor_id: string | null
  action: string
  entity: string
  entity_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}
