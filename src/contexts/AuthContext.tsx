import type { Session, User } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/types/domain'

interface AuthState {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  /** Usuário faz parte da equipe RICH Technologies (painel administrativo) */
  isPlatformAdmin: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) { setProfile(null); setIsPlatformAdmin(false); return }
    const { data: admin } = await supabase.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle()
    setIsPlatformAdmin(Boolean(admin))
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_path, phone, last_company_id')
      .eq('id', userId)
      .maybeSingle()
    setProfile((data as Profile | null) ?? null)
  }, [])

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      if (active) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      // Evita chamar o Supabase dentro do callback (recomendação da lib)
      setTimeout(() => { void loadProfile(next?.user.id) }, 0)
    })
    return () => { active = false; sub.subscription.unsubscribe() }
  }, [loadProfile])

  const value = useMemo<AuthState>(() => ({
    session,
    user: session?.user ?? null,
    profile,
    loading,
    isPlatformAdmin,
    refreshProfile: () => loadProfile(session?.user.id),
    signOut: async () => { await supabase.auth.signOut() },
  }), [session, profile, loading, isPlatformAdmin, loadProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return ctx
}
