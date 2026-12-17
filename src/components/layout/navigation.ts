import {
  BarChart3, Bot, Building2, CheckSquare, LayoutDashboard, MessageCircle,
  Share2, Users, Wallet, Workflow, type LucideIcon,
} from 'lucide-react'
import type { Permission } from '@/types/domain'

export interface NavItem {
  label: string
  icon: LucideIcon
  /** Rota do módulo. Sem rota = módulo ainda não lançado (aparece como "Em breve", sem clique). */
  to?: string
  /** Permissão necessária para o item aparecer */
  permission: Permission
  /** Fase do roadmap em que o módulo entra */
  phase?: number
}

export interface NavSection {
  title: string
  items: NavItem[]
}

// Menu organizado por departamentos. Módulos sem rota ficam visíveis como
// roadmap, mas não são clicáveis (nenhum botão sem funcionalidade).
export const NAVIGATION: NavSection[] = [
  {
    title: 'Visão geral',
    items: [{ label: 'Dashboard', icon: LayoutDashboard, to: '/', permission: 'dashboard.view' }],
  },
  {
    title: 'Gestão',
    items: [
      { label: 'Financeiro', icon: Wallet, permission: 'finance.view', phase: 2 },
      { label: 'Clientes (CRM)', icon: Users, permission: 'crm.view', phase: 2 },
      { label: 'Tarefas', icon: CheckSquare, permission: 'tasks.view', phase: 2 },
    ],
  },
  {
    title: 'Atendimento',
    items: [
      { label: 'WhatsApp', icon: MessageCircle, permission: 'whatsapp.view', phase: 3 },
      { label: 'Agente de IA', icon: Bot, permission: 'ai.configure', phase: 3 },
    ],
  },
  {
    title: 'Marketing',
    items: [{ label: 'Redes sociais', icon: Share2, permission: 'marketing.view', phase: 4 }],
  },
  {
    title: 'Inteligência',
    items: [
      { label: 'Automações', icon: Workflow, permission: 'automations.manage', phase: 5 },
      { label: 'Relatórios', icon: BarChart3, permission: 'reports.view', phase: 2 },
    ],
  },
  {
    title: 'Empresa',
    items: [{ label: 'Configurações', icon: Building2, to: '/configuracoes', permission: 'company.view' }],
  },
]
