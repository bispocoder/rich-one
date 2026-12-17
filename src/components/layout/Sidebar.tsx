import { X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cn } from '@/components/ui/cn'
import { Logo } from '@/components/ui/Logo'
import { useCompany } from '@/contexts/CompanyContext'
import { NAVIGATION } from './navigation'

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { can } = useCompany()

  return (
    <>
      <div
        className={cn('fixed inset-0 z-30 bg-black/70 backdrop-blur-sm transition-opacity duration-300 lg:hidden', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-base transition-transform duration-300 ease-[var(--ease-out-soft)] lg:translate-x-0',
          'border-r border-line lg:border-r-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Menu principal"
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Logo />
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-fg-muted hover:text-fg lg:hidden" aria-label="Fechar menu">
            <X className="size-4" />
          </button>
        </div>

        <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 pb-6 pt-2">
          {NAVIGATION.map((section) => {
            const items = section.items.filter((i) => can(i.permission))
            if (!items.length) return null
            return (
              <div key={section.title}>
                <p className="mb-1 px-3 text-[11px] text-fg-subtle">{section.title}</p>
                <ul className="space-y-px">
                  {items.map((item) => {
                    const Icon = item.icon
                    if (!item.to) {
                      return (
                        <li key={item.label} title={`Disponível na Fase ${item.phase}`}
                          className="flex cursor-default items-center gap-3 rounded-full px-3 py-2 text-[13px] text-fg-subtle">
                          <Icon className="size-4" strokeWidth={1.5} />
                          <span className="flex-1">{item.label}</span>
                          <span className="text-[10px]">em breve</span>
                        </li>
                      )
                    }
                    return (
                      <li key={item.label}>
                        <NavLink
                          to={item.to}
                          end={item.to === '/'}
                          onClick={onClose}
                          className={({ isActive }) => cn(
                            'flex items-center gap-3 rounded-full px-3 py-2 text-[13px] transition-colors duration-200',
                            isActive ? 'bg-white/[0.06] text-fg' : 'text-fg-muted hover:bg-white/[0.03] hover:text-fg',
                          )}
                        >
                          {({ isActive }) => (
                            <>
                              <Icon className={cn('size-4 transition-colors', isActive && 'text-brand-400')} strokeWidth={1.5} />
                              {item.label}
                            </>
                          )}
                        </NavLink>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </nav>

        <div className="px-6 py-4 text-[11px] text-fg-subtle">RICH Technologies</div>
      </aside>
    </>
  )
}
