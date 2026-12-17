import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { errorMessage, supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'

export function LoginPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const next = params.get('next')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setLoading(false)
    if (error) return setError(errorMessage(error))
    navigate(next && next.startsWith('/') ? next : '/', { replace: true })
  }

  return (
    <AuthLayout
      title="Entrar"
      subtitle="Acesse o painel da sua empresa."
      footer={<>Ainda não tem conta? <Link to={`/cadastro${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="text-brand-400 hover:text-brand-300">Criar conta</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="flex justify-end">
          <Link to="/esqueci-senha" className="text-sm text-fg-muted hover:text-fg">Esqueci minha senha</Link>
        </div>
        <Button type="submit" className="w-full" loading={loading} disabled={!email || !password}>Entrar</Button>
      </form>
    </AuthLayout>
  )
}
