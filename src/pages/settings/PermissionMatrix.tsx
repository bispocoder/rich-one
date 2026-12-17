import { Check, Minus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Card, CardHeader } from '@/components/ui/Card'
import { ROLE_LABELS } from '@/lib/labels'
import { supabase } from '@/lib/supabase'
import type { AppRole } from '@/types/domain'

const ROLES = Object.keys(ROLE_LABELS) as AppRole[]
// Ordem de exibição agrupada por área
const ORDER = [
  'dashboard.view', 'company.view', 'company.update', 'members.view', 'members.manage', 'billing.view', 'audit.view',
  'finance.view', 'finance.manage', 'crm.view', 'crm.manage', 'whatsapp.view', 'whatsapp.reply',
  'marketing.view', 'marketing.manage', 'tasks.view', 'tasks.manage', 'automations.manage', 'reports.view', 'ai.configure',
]
const rank = (k: string) => { const i = ORDER.indexOf(k); return i === -1 ? ORDER.length : i }

/** Matriz de permissões lida do banco (mesma fonte usada pelo RLS). */
export function PermissionMatrix() {
  const [perms, setPerms] = useState<{ key: string; description: string }[]>([])
  const [grants, setGrants] = useState<Set<string>>(new Set())

  useEffect(() => {
    Promise.all([
      supabase.from('permissions').select('key, description').order('key'),
      supabase.from('role_permissions').select('role, permission'),
    ]).then(([p, rp]) => {
      setPerms(((p.data ?? []) as { key: string; description: string }[]).sort((a, b) => rank(a.key) - rank(b.key)))
      setGrants(new Set(((rp.data ?? []) as { role: string; permission: string }[]).map((g) => `${g.role}:${g.permission}`)))
    })
  }, [])

  if (!perms.length) return null

  return (
    <Card>
      <CardHeader title="Permissões por papel" description="O que cada papel pode fazer. Essas regras são aplicadas no banco de dados." />
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[46rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-fg-muted">
              <th className="px-5 py-2.5 font-medium">Permissão</th>
              {ROLES.map((r) => <th key={r} className="px-2 py-2.5 text-center font-medium">{ROLE_LABELS[r]}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {perms.map((p) => (
              <tr key={p.key} className="hover:bg-surface-2/50">
                <td className="px-5 py-2 text-fg">{p.description}</td>
                {ROLES.map((r) => (
                  <td key={r} className="px-2 py-2 text-center">
                    {grants.has(`${r}:${p.key}`)
                      ? <Check className="mx-auto size-4 text-positive" aria-label="Sim" />
                      : <Minus className="mx-auto size-4 text-fg-subtle/50" aria-label="Não" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
