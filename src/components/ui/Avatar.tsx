import { initials } from '@/lib/labels'
import { supabase } from '@/lib/supabase'
import { cn } from './cn'

export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
}

export function Avatar({ name, path, className }: { name: string | null | undefined; path?: string | null; className?: string }) {
  const url = avatarUrl(path)
  return (
    <span className={cn('relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-3 text-[11px] font-medium text-fg-muted', className)}>
      {url ? <img src={url} alt="" className="size-full object-cover animate-fade" /> : initials(name)}
    </span>
  )
}
