import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import type { CompanySummary, Permission } from '@/types/domain'

interface CompanyState {
  companies: CompanySummary[]
  current: CompanySummary | null
  permissions: Set<Permission>
  loading: boolean
  /** true quando as permissões da empresa atual já foram carregadas */
  permissionsReady: boolean
  can: (permission: Permission) => boolean
  switchCompany: (companyId: string) => Promise<void>
  refresh: (preferId?: string) => Promise<void>
}

const CompanyContext = createContext<CompanyState | null>(null)
const STORAGE_KEY = 'richone.company'

export function CompanyProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth()
  const [companies, setCompanies] = useState<CompanySummary[]>([])
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [perm, setPerm] = useState<{ companyId: string | null; set: Set<Permission> }>({ companyId: null, set: new Set() })
  // Para qual usuário a lista de empresas já foi carregada (undefined = ainda nada)
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined)

  const refresh = useCallback(async (preferId?: string) => {
    if (!user) { setCompanies([]); setCurrentId(null); setLoadedFor(null); return }
    const { data, error } = await supabase.rpc('my_companies')
    const list = error ? [] : ((data ?? []) as CompanySummary[])
    setCompanies(list)
    const candidates = [preferId, localStorage.getItem(STORAGE_KEY), profile?.last_company_id, list[0]?.id]
    const next = candidates.find((id) => id && list.some((c) => c.id === id)) ?? null
    setCurrentId(next ?? null)
    setLoadedFor(user.id)
  }, [user, profile?.last_company_id])

  useEffect(() => { void refresh() }, [refresh])

  // Permissões vêm do banco (fonte da verdade); a UI apenas esconde o que o RLS já bloqueia.
  useEffect(() => {
    if (!currentId) { setPerm({ companyId: null, set: new Set() }); return }
    let active = true
    supabase.rpc('my_permissions', { p_company_id: currentId }).then(({ data }) => {
      if (active) setPerm({ companyId: currentId, set: new Set((data ?? []) as Permission[]) })
    })
    localStorage.setItem(STORAGE_KEY, currentId)
    return () => { active = false }
  }, [currentId])

  const switchCompany = useCallback(async (companyId: string) => {
    setCurrentId(companyId)
    if (user) await supabase.from('profiles').update({ last_company_id: companyId }).eq('id', user.id)
  }, [user])

  const loading = loadedFor !== (user?.id ?? null)

  const value = useMemo<CompanyState>(() => ({
    companies,
    current: companies.find((c) => c.id === currentId) ?? null,
    permissions: perm.set,
    loading,
    permissionsReady: perm.companyId === currentId,
    can: (p) => perm.companyId === currentId && perm.set.has(p),
    switchCompany,
    refresh,
  }), [companies, currentId, perm, loading, switchCompany, refresh])

  return <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>
}

export function useCompany() {
  const ctx = useContext(CompanyContext)
  if (!ctx) throw new Error('useCompany precisa estar dentro de <CompanyProvider>')
  return ctx
}
