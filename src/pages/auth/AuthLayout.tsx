import type { ReactNode } from 'react'
import { Logo } from '@/components/ui/Logo'
import { SeasonBanner } from '@/components/ui/SeasonBanner'
import { Snowfall } from '@/components/ui/Snowfall'

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Snowfall />
      <SeasonBanner className="border-b border-line" />
      <header className="flex h-16 items-center px-6 sm:px-10 animate-fade">
        <Logo />
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-[380px] stagger">
          <h1 className="text-[32px] font-light leading-tight tracking-[-0.02em]">{title}</h1>
          {subtitle ? <p className="mt-2 text-sm leading-relaxed text-fg-muted">{subtitle}</p> : <span />}
          <div className="mt-8">{children}</div>
          {footer ? <div className="mt-8 text-center text-[13px] text-fg-muted">{footer}</div> : <span />}
        </div>
      </main>
      <footer className="px-6 pb-6 text-center text-[11px] text-fg-subtle sm:px-10">RICH ONE é um produto da RICH Technologies</footer>
    </div>
  )
}
