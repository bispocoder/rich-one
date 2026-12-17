import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/components/ui/cn'
import { useCompany } from '@/contexts/CompanyContext'
import { useDismiss } from '@/hooks/useDismiss'
import { ROLE_LABELS } from '@/lib/labels'

export function CompanySwitcher() {
  const { companies, current, switchCompany } = useCompany()
  const { open, setOpen, ref } = useDismiss<HTMLDivElement>()
  const navigate = useNavigate()
  if (!current) return null

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-9 min-w-0 max-w-64 items-center gap-2.5 rounded-full py-1 pl-1 pr-3 text-left transition-colors hover:bg-white/[0.04]"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/[0.06] text-fg-muted">
          <Building2 className="size-3.5" strokeWidth={1.5} />
        </span>
        <span className="truncate text-[13px] text-fg">{current.name}</span>
        <span className="hidden text-[13px] text-fg-subtle sm:inline">{ROLE_LABELS[current.role]}</span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-fg-subtle" />
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-2 w-72 rounded-2xl border border-line-strong bg-surface-2/95 p-1.5 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl animate-pop origin-top">
          <p className="px-2.5 py-1.5 text-[11px] text-fg-subtle">Suas empresas</p>
          <ul role="listbox" className="max-h-72 overflow-y-auto">
            {companies.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.id === current.id}
                  onClick={() => { void switchCompany(c.id); setOpen(false); navigate('/') }}
                  className={cn('flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-white/[0.05]', c.id === current.id && 'bg-white/[0.05]')}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-fg">{c.name}</span>
                    <span className="text-[11px] text-fg-subtle">{ROLE_LABELS[c.role]}</span>
                  </span>
                  {c.status === 'suspended' && <Badge tone="warning">Suspensa</Badge>}
                  {c.id === current.id && <Check className="size-4 text-brand-400" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-line pt-1">
            <button
              type="button"
              onClick={() => { setOpen(false); navigate('/empresa/nova') }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-fg-muted hover:bg-white/[0.05] hover:text-fg"
            >
              <Plus className="size-4" /> Cadastrar nova empresa
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
