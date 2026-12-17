import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { FullScreenLoader } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import { LandingPage } from '@/pages/LandingPage'
import type { Permission } from '@/types/domain'

/** Exige usuário logado; senão manda para /entrar preservando o destino. */
export function RequireAuth() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader />
  if (!session) {
    // Visitante na raiz do site vê a landing page
    if (location.pathname === '/') return <LandingPage />
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/entrar?next=${next}`} replace />
  }
  return <Outlet />
}

/** Só para visitantes (login/cadastro). */
export function GuestOnly() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader />
  if (session) {
    const next = new URLSearchParams(location.search).get('next')
    return <Navigate to={next && next.startsWith('/') ? next : '/'} replace />
  }
  return <Outlet />
}

/** Exige pelo menos uma empresa; senão leva ao cadastro da primeira empresa. */
export function RequireCompany() {
  const { current, companies, loading, permissionsReady } = useCompany()
  const { isPlatformAdmin } = useAuth()
  if (loading) return <FullScreenLoader />
  if (!companies.length || !current) return <Navigate to={isPlatformAdmin ? '/admin' : '/empresa/nova'} replace />
  if (!permissionsReady) return <FullScreenLoader />
  return <Outlet />
}

/** Exige uma permissão na empresa atual. */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can, permissionsReady } = useCompany()
  if (!permissionsReady) return <FullScreenLoader />
  if (!can(permission)) return <Navigate to="/" replace />
  return <>{children}</>
}

/** Só para a equipe RICH Technologies. */
export function RequirePlatformAdmin() {
  const { isPlatformAdmin, profile, loading, session } = useAuth()
  // o perfil carrega junto com a checagem de admin
  if (loading || (session && !profile)) return <FullScreenLoader />
  if (!isPlatformAdmin) return <Navigate to="/" replace />
  return <Outlet />
}
