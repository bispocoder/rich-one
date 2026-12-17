import { useEffect, useState } from 'react'
import { useCompany } from '@/contexts/CompanyContext'
import { supabase } from '@/lib/supabase'

export interface Person { user_id: string; full_name: string | null; avatar_path: string | null }

/** Membros ativos da empresa atual (nome e foto) para escolher responsáveis */
export function usePeople() {
  const { current } = useCompany()
  const [people, setPeople] = useState<Person[]>([])
  useEffect(() => {
    if (!current) return
    let active = true
    supabase.rpc('company_people', { p_company_id: current.id })
      .then(({ data }) => { if (active) setPeople((data ?? []) as Person[]) })
    return () => { active = false }
  }, [current])
  return people
}

export function personName(people: Person[], id: string | null | undefined): string {
  if (!id) return ''
  return people.find((p) => p.user_id === id)?.full_name || 'Membro'
}
