import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { errorMessage, supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'

const MIN_PASSWORD = 8

export function SignupPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = params.get('next')
  const [form, setForm] = useState({ name: '', email: '', password: '', accept: false })
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const passwordError = form.password && form.password.length < MIN_PASSWORD ? `Use pelo menos ${MIN_PASSWORD} caracteres.` : null
  const valid = form.name.trim().length >= 2 && form.email.includes('@') && form.password.length >= MIN_PASSWORD && form.accept

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    setError(null)
    setLoading(true)
    const redirect = `${window.location.origin}${next && next.startsWith('/') ? next : '/'}`
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: { data: { full_name: form.name.trim() }, emailRedirectTo: redirect },
    })
    setLoading(false)
    if (error) return setError(errorMessage(error))
    // Se a confirmação de e-mail estiver desligada no Supabase, a sessão já vem pronta.
    if (data.session) return navigate(next && next.startsWith('/') ? next : '/', { replace: true })
    setSent(true)
  }

  if (sent) {
    return (
      <AuthLayout title="Confirme seu e-mail" subtitle={<>Enviamos um link de confirmação para <strong className="text-fg">{form.email}</strong>. Abra o link para ativar sua conta.</>}
        footer={<Link to="/entrar" className="text-brand-400 hover:text-brand-300">Voltar para o login</Link>}>
        <Alert tone="info">Não recebeu? Verifique a caixa de spam ou tente se cadastrar novamente em alguns minutos.</Alert>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Criar conta"
      subtitle="Comece a organizar sua empresa no RICH ONE."
      footer={<>Já tem conta? <Link to={`/entrar${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="text-brand-400 hover:text-brand-300">Entrar</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Nome completo" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="E-mail" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input label="Senha" type="password" autoComplete="new-password" required value={form.password}
          error={passwordError} hint={`Mínimo de ${MIN_PASSWORD} caracteres.`}
          onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <label className="flex items-start gap-2.5 text-sm text-fg-muted">
          <input type="checkbox" className="mt-0.5 size-4 accent-brand-500" checked={form.accept} onChange={(e) => setForm({ ...form, accept: e.target.checked })} />
          <span>Concordo com o tratamento dos meus dados pela RICH Technologies para uso da plataforma, conforme a LGPD.</span>
        </label>
        <Button type="submit" className="w-full" loading={loading} disabled={!valid}>Criar conta</Button>
      </form>
    </AuthLayout>
  )
}
