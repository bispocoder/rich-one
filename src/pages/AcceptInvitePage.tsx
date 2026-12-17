import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import { errorMessage, supabase } from '@/lib/supabase'
import { AuthLayout } from '@/pages/auth/AuthLayout'

export function AcceptInvitePage() {
  const { token } = useParams()
  const { user, signOut } = useAuth()
  const { refresh } = useCompany()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    supabase.rpc('accept_invitation', { p_token: token }).then(async ({ data, error }) => {
      if (error) return setError(errorMessage(error))
      await refresh(data as string)
      navigate('/', { replace: true })
    })
  }, [token, refresh, navigate])

  return (
    <AuthLayout title="Convite para equipe" subtitle={`Conectado como ${user?.email ?? ''}`}>
      {error ? (
        <div className="space-y-4">
          <Alert tone="error">{error}</Alert>
          <p className="text-sm text-fg-muted">
            O convite precisa ser aceito com o mesmo e-mail para o qual foi enviado.{' '}
            <button type="button" className="text-brand-400 hover:text-brand-300" onClick={() => void signOut()}>Entrar com outra conta</button>
          </p>
          <Link to="/" className="text-sm text-fg-muted hover:text-fg">Ir para o painel</Link>
        </div>
      ) : (
        <div className="flex items-center gap-3 text-sm text-fg-muted"><Spinner className="size-4 text-brand-400" /> Aceitando convite…</div>
      )}
    </AuthLayout>
  )
}
