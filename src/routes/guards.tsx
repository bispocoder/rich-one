import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { FullScreenLoader } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import type { Permission } from '@/types/domain'

/** Exige usuário logado; senão manda para /entrar preservando o destino. */
export function RequireAuth() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenLoader />
  if (!session) {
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
  if (loading) return <FullScreenLoader />
  if (!companies.length || !current) return <Navigate to="/empresa/nova" replace />
  if (!permissionsReady) return <FullScreenLoader />
  return <Outlet />
}

/** Exige uma permissão na empresa atual. */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can } = useCompany()
  if (!can(permission)) return <Navigate to="/" replace />
  return <>{children}</>
}
