import { Menu } from 'lucide-react'
import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { SeasonBanner } from '@/components/ui/SeasonBanner'
import { Snowfall } from '@/components/ui/Snowfall'
import { useCompany } from '@/contexts/CompanyContext'
import { CompanySwitcher } from './CompanySwitcher'
import { NotificationsMenu } from './NotificationsMenu'
import { Sidebar } from './Sidebar'
import { UserMenu } from './UserMenu'

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { current } = useCompany()
  const location = useLocation()
  // Transição por seção (as abas de Configurações animam o próprio conteúdo)
  const section = location.pathname.split('/')[1] ?? ''

  return (
    <div className="min-h-dvh">
      <Snowfall count={22} />
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="lg:pl-60">
        <div className="min-h-dvh lg:py-2 lg:pr-2">
          <div className="min-h-[calc(100dvh-1rem)] bg-surface lg:rounded-[1.5rem] lg:border lg:border-line">
            <header className="sticky top-0 z-20 flex h-16 items-center gap-2 bg-surface/80 px-4 backdrop-blur-xl sm:px-8 lg:rounded-t-[1.5rem]">
              <button type="button" onClick={() => setMenuOpen(true)}
                className="grid size-9 place-items-center rounded-full text-fg-muted hover:bg-white/[0.04] hover:text-fg lg:hidden" aria-label="Abrir menu">
                <Menu className="size-4" />
              </button>
              <CompanySwitcher />
              <div className="ml-auto flex items-center gap-1">
                <NotificationsMenu />
                <UserMenu />
              </div>
            </header>
            <SeasonBanner className="px-4" />
            <main key={section} className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 animate-page-in sm:px-8 lg:pt-10">
              {current?.status === 'suspended' && (
                <Alert tone="error" className="mb-6">
                  Esta empresa está suspensa. Entre em contato com a RICH Technologies para regularizar o acesso.
                </Alert>
              )}
              <Outlet />
            </main>
          </div>
        </div>
      </div>
    </div>
  )
}
