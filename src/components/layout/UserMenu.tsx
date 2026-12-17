import { LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Avatar } from '@/components/ui/Avatar'
import { useAuth } from '@/contexts/AuthContext'
import { useDismiss } from '@/hooks/useDismiss'

export function UserMenu() {
  const { user, profile, signOut, isPlatformAdmin } = useAuth()
  const { open, setOpen, ref } = useDismiss<HTMLDivElement>()
  const navigate = useNavigate()
  const name = profile?.full_name || user?.email || ''

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-white/[0.04]"
        aria-label="Menu do usuário"
        aria-expanded={open}
      >
        <Avatar name={name} path={profile?.avatar_path} />
        <span className="hidden max-w-40 truncate pr-2 text-[13px] text-fg md:block">{profile?.full_name || user?.email}</span>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-line-strong bg-surface-2/95 p-1.5 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl animate-pop origin-top">
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-medium text-fg">{profile?.full_name || 'Sem nome'}</p>
            <p className="truncate text-xs text-fg-subtle">{user?.email}</p>
          </div>
          <div className="mx-2.5 my-1 h-px bg-line" />
          <button
            type="button"
            onClick={() => { setOpen(false); navigate('/configuracoes/perfil') }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-fg-muted hover:bg-white/[0.05] hover:text-fg"
          >
            <UserRound className="size-4" /> Meu perfil
          </button>
          {isPlatformAdmin && (
            <button
              type="button"
              onClick={() => { setOpen(false); navigate('/admin') }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-fg-muted hover:bg-white/[0.05] hover:text-fg"
            >
              <ShieldCheck className="size-4" /> Painel RICH
            </button>
          )}
          <button
            type="button"
            onClick={() => { void signOut().then(() => navigate('/entrar')) }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-fg-muted hover:bg-white/[0.05] hover:text-fg"
          >
            <LogOut className="size-4" /> Sair
          </button>
        </div>
      )}
    </div>
  )
}
