import { Bell, BellOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/components/ui/cn'
import { EmptyState } from '@/components/ui/EmptyState'
import { useAuth } from '@/contexts/AuthContext'
import { useDismiss } from '@/hooks/useDismiss'
import { formatDateTime } from '@/lib/labels'
import { supabase } from '@/lib/supabase'
import type { Notification } from '@/types/domain'

export function NotificationsMenu() {
  const { user } = useAuth()
  const { open, setOpen, ref } = useDismiss<HTMLDivElement>()
  const [items, setItems] = useState<Notification[]>([])
  const navigate = useNavigate()

  const load = useCallback(async () => {
    if (!user) return
    const { data } = await supabase
      .from('notifications')
      .select('id, kind, title, body, link, read_at, created_at')
      .order('created_at', { ascending: false })
      .limit(20)
    setItems((data ?? []) as Notification[])
  }, [user])

  useEffect(() => {
    void load()
    const t = setInterval(() => { void load() }, 60_000)
    return () => clearInterval(t)
  }, [load])

  const unread = items.filter((n) => !n.read_at)

  async function markAllRead() {
    const ids = unread.map((n) => n.id)
    if (!ids.length) return
    const now = new Date().toISOString()
    setItems((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read_at: now } : n)))
    await supabase.from('notifications').update({ read_at: now }).in('id', ids)
  }

  async function openItem(n: Notification) {
    if (!n.read_at) {
      const now = new Date().toISOString()
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: now } : x)))
      await supabase.from('notifications').update({ read_at: now }).eq('id', n.id)
    }
    if (n.link) { setOpen(false); navigate(n.link) }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => { setOpen(!open); if (!open) void load() }}
        className="relative grid size-9 place-items-center rounded-full text-fg-muted transition-colors hover:bg-white/[0.04] hover:text-fg"
        aria-label={`Notificações${unread.length ? ` (${unread.length} não lidas)` : ''}`}
        aria-expanded={open}
      >
        <Bell className="size-4" strokeWidth={1.5} />
        {unread.length > 0 && (
          <span className="absolute right-2 top-2 size-1.5 rounded-full bg-brand-400 animate-fade" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line-strong bg-surface-2/95 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl animate-pop origin-top-right">
          <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
            <p className="text-sm">Notificações</p>
            {unread.length > 0 && (
              <button type="button" onClick={() => void markAllRead()} className="text-xs text-brand-400 hover:text-brand-300">
                Marcar todas como lidas
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <EmptyState icon={BellOff} title="Nenhuma notificação">Avisos sobre sua equipe e sua empresa aparecerão aqui.</EmptyState>
          ) : (
            <ul className="scrollbar-thin max-h-96 overflow-y-auto p-1.5">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void openItem(n)}
                    className="flex w-full gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-white/[0.05]"
                  >
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-brand-500')} />
                    <span className="min-w-0">
                      <span className="block text-sm text-fg">{n.title}</span>
                      {n.body && <span className="block text-xs text-fg-muted">{n.body}</span>}
                      <span className="mt-0.5 block text-[11px] text-fg-subtle">{formatDateTime(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
