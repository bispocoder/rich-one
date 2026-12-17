import { Check, Copy, Link2, Trash2, UserMinus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Field'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import { formatDateTime, INVITABLE_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import type { AppRole, Invitation, Member } from '@/types/domain'
import { PermissionMatrix } from './PermissionMatrix'

export function TeamPage() {
  const { user } = useAuth()
  const { current, can, refresh } = useCompany()
  const navigate = useNavigate()
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invitation[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const manage = can('members.manage')
  const isOwner = current?.role === 'owner'

  const load = useCallback(async () => {
    if (!current) return
    const { data, error } = await supabase.rpc('list_company_members', { p_company_id: current.id })
    if (error) setError(errorMessage(error))
    else setMembers((data ?? []) as Member[])
    if (manage) {
      const { data: inv } = await supabase
        .from('company_invitations')
        .select('id, email, role, expires_at, accepted_at, revoked_at, created_at')
        .eq('company_id', current.id)
        .is('accepted_at', null).is('revoked_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
      setInvites((inv ?? []) as Invitation[])
    }
  }, [current, manage])

  useEffect(() => { void load() }, [load])

  /** Quem o usuário atual pode gerenciar (regra espelhada do banco) */
  const canManage = (m: Member) => manage && m.user_id !== user?.id && (isOwner || !['owner', 'admin'].includes(m.role))
  const assignableRoles: AppRole[] = isOwner ? ['owner', ...INVITABLE_ROLES] : INVITABLE_ROLES.filter((r) => r !== 'admin')

  async function run(key: string, fn: () => PromiseLike<{ error: unknown }>) {
    setBusy(key)
    setError(null)
    const { error } = await fn()
    setBusy(null)
    if (error) { setError(errorMessage(error)); return false }
    await load()
    return true
  }

  async function changeRole(m: Member, role: AppRole) {
    if (role === 'owner' && !window.confirm(`Tornar ${m.full_name || m.email} proprietário? Essa pessoa terá acesso total, inclusive para gerenciar você.`)) return
    await run(m.user_id, () => supabase.rpc('update_member', { p_company_id: current!.id, p_user_id: m.user_id, p_role: role, p_status: m.status }))
  }
  async function toggleStatus(m: Member) {
    await run(m.user_id, () => supabase.rpc('update_member', { p_company_id: current!.id, p_user_id: m.user_id, p_role: m.role, p_status: m.status === 'active' ? 'disabled' : 'active' }))
  }
  async function remove(m: Member) {
    const self = m.user_id === user?.id
    const msg = self ? `Sair da empresa ${current!.name}? Você perderá o acesso.` : `Remover ${m.full_name || m.email} da empresa?`
    if (!window.confirm(msg)) return
    const ok = await run(m.user_id, () => supabase.rpc('remove_member', { p_company_id: current!.id, p_user_id: m.user_id }))
    if (ok && self) { await refresh(); navigate('/', { replace: true }) }
  }

  return (
    <div className="stagger space-y-4">
      {error && <Alert tone="error">{error}</Alert>}

      {manage && <InviteForm companyId={current!.id} roles={INVITABLE_ROLES.filter((r) => isOwner || r !== 'admin')} onCreated={load} />}

      <Card>
        <CardHeader title="Membros" description={`${members.length} pessoa${members.length === 1 ? '' : 's'} com acesso a ${current?.name}`} />
        <ul className="divide-y divide-line px-2 pb-2">
          {members.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={m.full_name || m.email} path={m.avatar_path} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] text-fg">
                  {m.full_name || 'Sem nome'} {m.user_id === user?.id && <span className="text-fg-subtle">(você)</span>}
                </p>
                <p className="truncate text-xs text-fg-muted">{m.email}</p>
              </div>
              {m.status === 'disabled' && <Badge tone="negative">Desativado</Badge>}
              {canManage(m) ? (
                <select
                  aria-label={`Papel de ${m.email}`}
                  value={m.role}
                  disabled={busy === m.user_id}
                  onChange={(e) => void changeRole(m, e.target.value as AppRole)}
                  className="h-8 rounded-full border border-line bg-transparent px-3 text-[13px] text-fg focus:border-brand-400/60 focus:outline-none [&>option]:bg-surface-2"
                >
                  {assignableRoles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              ) : (
                <Badge tone={m.role === 'owner' ? 'brand' : 'neutral'}>{ROLE_LABELS[m.role]}</Badge>
              )}
              {canManage(m) && (
                <Button size="sm" variant="ghost" disabled={busy === m.user_id} onClick={() => void toggleStatus(m)}>
                  {m.status === 'active' ? 'Desativar' : 'Reativar'}
                </Button>
              )}
              {(canManage(m) || m.user_id === user?.id) && (
                <Button size="sm" variant="ghost" disabled={busy === m.user_id} onClick={() => void remove(m)}
                  aria-label={m.user_id === user?.id ? 'Sair da empresa' : `Remover ${m.email}`}
                  title={m.user_id === user?.id ? 'Sair da empresa' : 'Remover'}>
                  <UserMinus className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {manage && invites.length > 0 && (
        <Card>
          <CardHeader title="Convites pendentes" description="Válidos por 7 dias. O link só funciona para o e-mail convidado." />
          <ul className="divide-y divide-line px-2 pb-2">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg">{i.email}</p>
                  <p className="text-xs text-fg-subtle">Enviado em {formatDateTime(i.created_at)} · expira em {formatDateTime(i.expires_at)}</p>
                </div>
                <Badge>{ROLE_LABELS[i.role]}</Badge>
                <Button size="sm" variant="ghost" disabled={busy === i.id} aria-label={`Cancelar convite de ${i.email}`}
                  onClick={() => void run(i.id, () => supabase.rpc('revoke_invitation', { p_invitation_id: i.id }))}>
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <PermissionMatrix />
    </div>
  )
}

function InviteForm({ companyId, roles, onCreated }: { companyId: string; roles: AppRole[]; onCreated: () => void }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AppRole>('agent')
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const validEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!validEmail) return
    setLoading(true)
    setError(null)
    setLink(null)
    const { data, error } = await supabase.rpc('create_invitation', { p_company_id: companyId, p_email: email.trim(), p_role: role })
    setLoading(false)
    if (error) return setError(errorMessage(error))
    setLink(`${window.location.origin}/convite/${data as string}`)
    setCopied(false)
    setEmail('')
    onCreated()
  }

  async function copy() {
    if (!link) return
    await navigator.clipboard.writeText(link)
    setCopied(true)
  }

  return (
    <Card>
      <CardHeader title="Convidar pessoa" description="Gere um link de convite e envie para a pessoa pelo canal que preferir." />
      <form onSubmit={onSubmit} className="space-y-4 px-6 pb-6 pt-3" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
          <Input label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com.br" />
          <Select label="Papel" value={role} onChange={(e) => setRole(e.target.value as AppRole)}>
            {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </Select>
          <Button type="submit" loading={loading} disabled={!validEmail}><Link2 className="size-4" />Gerar convite</Button>
        </div>
        <p className="text-xs text-fg-subtle">{ROLE_DESCRIPTIONS[role]}</p>
        {link && (
          <div className="rounded-xl border border-line bg-white/[0.02] p-4 animate-pop">
            <p className="mb-3 text-[13px] text-fg-muted">Convite criado. Copie o link agora — por segurança ele não será exibido novamente.</p>
            <div className="flex gap-2">
              <input readOnly value={link} className="h-9 min-w-0 flex-1 rounded-full border border-line bg-transparent px-4 font-mono text-xs text-fg-muted" onFocus={(e) => e.target.select()} />
              <Button type="button" size="sm" variant="secondary" className="h-9" onClick={() => void copy()}>
                {copied ? <><Check className="size-4" />Copiado</> : <><Copy className="size-4" />Copiar</>}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Card>
  )
}
