import { History } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useCompany } from '@/contexts/CompanyContext'
import { AUDIT_LABELS, formatDateTime, ROLE_LABELS } from '@/lib/labels'
import { supabase } from '@/lib/supabase'
import type { AppRole, AuditLog } from '@/types/domain'

export function AuditPage() {
  const { current } = useCompany()
  const [logs, setLogs] = useState<AuditLog[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!current) return
    supabase.from('audit_logs').select('id, actor_id, action, entity, entity_id, metadata, created_at')
      .eq('company_id', current.id).order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => setLogs((data ?? []) as AuditLog[]))
    supabase.rpc('list_company_members', { p_company_id: current.id }).then(({ data }) => {
      const map: Record<string, string> = {}
      for (const m of (data ?? []) as { user_id: string; full_name: string | null; email: string }[]) map[m.user_id] = m.full_name || m.email
      setNames(map)
    })
  }, [current])

  function detail(log: AuditLog): string | null {
    const md = log.metadata as Record<string, string>
    if (log.action === 'invitation.created') return `${md.email} como ${ROLE_LABELS[md.role as AppRole] ?? md.role}`
    if (log.action === 'member.updated') return `${names[log.entity_id ?? ''] ?? 'membro'}: ${ROLE_LABELS[md.from_role as AppRole]} → ${ROLE_LABELS[md.to_role as AppRole]}${md.from_status !== md.to_status ? ` (${md.to_status === 'active' ? 'reativado' : 'desativado'})` : ''}`
    if (log.action === 'member.joined' || log.action === 'member.removed') return `${names[log.entity_id ?? ''] ?? 'ex-membro'} · ${ROLE_LABELS[md.role as AppRole] ?? ''}`
    return null
  }

  return (
    <Card>
      <CardHeader title="Registro de atividades" description="Ações administrativas feitas na empresa (últimos 100 registros)." />
      {logs && logs.length === 0 && <EmptyState icon={History} title="Nenhuma atividade registrada" />}
      <ul className="divide-y divide-line">
        {logs?.map((l) => (
          <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-5 py-3 text-sm">
            <span className="font-medium text-fg">{AUDIT_LABELS[l.action] ?? l.action}</span>
            {detail(l) && <span className="text-fg-muted">{detail(l)}</span>}
            <span className="ml-auto text-xs text-fg-subtle">
              {l.actor_id ? (names[l.actor_id] ?? 'Usuário removido') : 'Sistema'} · {formatDateTime(l.created_at)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
