import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { cn } from '@/components/ui/cn'
import { PageHeader } from '@/components/ui/PageHeader'
import { useCompany } from '@/contexts/CompanyContext'
import type { Permission } from '@/types/domain'

const TABS: { to: string; label: string; permission?: Permission }[] = [
  { to: 'perfil', label: 'Meu perfil' },
  { to: 'empresa', label: 'Empresa' },
  { to: 'equipe', label: 'Equipe', permission: 'members.view' },
  { to: 'plano', label: 'Plano', permission: 'billing.view' },
  { to: 'atividades', label: 'Atividades', permission: 'audit.view' },
]

export function SettingsLayout() {
  const { can } = useCompany()
  const location = useLocation()
  return (
    <>
      <PageHeader title="Configurações" />
      <nav className="scrollbar-thin -mx-4 mb-8 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Seções de configuração">
        {TABS.filter((t) => !t.permission || can(t.permission)).map((t) => (
          <NavLink key={t.to} to={t.to}
            className={({ isActive }) => cn(
              'whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] transition-colors duration-200',
              isActive ? 'bg-white/[0.08] text-fg' : 'text-fg-muted hover:text-fg',
            )}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      <div key={location.pathname} className="animate-page-in">
        <Outlet />
      </div>
    </>
  )
}
