import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** true quando as variáveis do Supabase foram configuradas em .env.local */
export const isSupabaseConfigured = Boolean(url && anonKey)

// Apenas a chave PÚBLICA (anon/publishable) vai para o navegador.
// A segurança dos dados é garantida pelo Row Level Security no banco.
export const supabase: SupabaseClient = createClient(
  url ?? 'http://localhost:54321',
  anonKey ?? 'missing-key',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
)

/** Mensagem amigável para erros vindos do Supabase/PostgREST */
export function errorMessage(err: unknown): string {
  if (!err) return 'Erro desconhecido.'
  const msg = typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err)
  const map: Record<string, string> = {
    'Invalid login credentials': 'E-mail ou senha incorretos.',
    'Email not confirmed': 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.',
    'User already registered': 'Já existe uma conta com este e-mail.',
    'Password should be at least 6 characters.': 'A senha precisa ter pelo menos 6 caracteres.',
  }
  return map[msg] ?? msg
}
