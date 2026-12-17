import { ArrowRight, Bot, Building2, CheckSquare, Lock, MessageCircle, Share2, ShieldCheck, Users, Wallet, Workflow } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/components/ui/cn'
import { Logo } from '@/components/ui/Logo'
import { Reveal } from '@/components/ui/Reveal'
import { SeasonBanner } from '@/components/ui/SeasonBanner'
import { Snowfall } from '@/components/ui/Snowfall'
import { formatBRL } from '@/lib/labels'
import { SEASON } from '@/lib/season'

const pill = 'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-[background-color,transform] duration-200 active:scale-[0.97]'

const AVAILABLE = [
  { icon: Building2, title: 'Várias empresas, uma conta', text: 'Cada empresa tem seu ambiente, sua equipe e seus dados separados. Troque de empresa em um clique.' },
  { icon: Users, title: 'Equipe com permissões', text: 'Sete papéis prontos, de Proprietário a Atendente. Cada pessoa vê só o que precisa.' },
  { icon: ShieldCheck, title: 'Segurança no banco de dados', text: 'Isolamento por empresa aplicado direto no banco, com registro de todas as ações administrativas.' },
]

const COMING = [
  { icon: Wallet, title: 'Financeiro', text: 'Receitas, despesas, custos fixos e fluxo de caixa, sem confundir faturamento com lucro.' },
  { icon: Users, title: 'CRM e funil de vendas', text: 'Clientes, histórico e um funil em Kanban do primeiro contato à venda.' },
  { icon: MessageCircle, title: 'WhatsApp oficial', text: 'Caixa de entrada compartilhada pela API oficial da Meta, sem risco de bloqueio.' },
  { icon: Bot, title: 'Agente de IA', text: 'Atendimento automático treinado com as informações da sua empresa, sem inventar preços.' },
  { icon: Share2, title: 'Redes sociais', text: 'Calendário editorial, legendas com IA e aprovação antes de publicar.' },
  { icon: CheckSquare, title: 'Tarefas', text: 'Kanban e lista de tarefas com prazos, responsáveis e comentários.' },
  { icon: Workflow, title: 'Automações', text: 'Regras com gatilhos e ações para tirar o trabalho repetitivo da equipe.' },
]

const PLANS = [
  { name: 'Starter', price: 9900, items: ['Gestão financeira básica', 'CRM básico', 'Gestão de tarefas', 'Relatórios essenciais', 'IA com limite reduzido'] },
  { name: 'Professional', price: 19900, featured: true, items: ['Tudo do Starter', 'Integração com WhatsApp', 'Agente de IA', 'Redes sociais', 'Automações e relatórios avançados'] },
  { name: 'Business', price: 29900, items: ['Tudo do Professional', 'Mais usuários', 'Mais atendimentos de IA', 'Mais automações', 'Mais integrações'] },
]

export function LandingPage() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const natal = SEASON === 'natal'

  return (
    <div className="min-h-dvh overflow-x-clip">
      <Snowfall />
      <header className={cn('sticky top-0 z-40 transition-colors duration-300', scrolled ? 'bg-base/80 backdrop-blur-xl' : 'bg-transparent')}>
        <SeasonBanner className="border-b border-line" />
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
          <Link to="/" aria-label="RICH ONE"><Logo /></Link>
          <nav className="ml-6 hidden gap-6 text-[13px] text-fg-muted md:flex">
            <a href="#recursos" className="transition-colors hover:text-fg">Recursos</a>
            <a href="#planos" className="transition-colors hover:text-fg">Planos</a>
            <a href="#seguranca" className="transition-colors hover:text-fg">Segurança</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/entrar" className={cn(pill, 'h-9 px-4 text-[13px] text-fg-muted hover:text-fg')}>Entrar</Link>
            <Link to="/cadastro" className={cn(pill, 'h-9 bg-brand-500 px-4 text-[13px] text-white hover:bg-brand-400')}>Criar conta</Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative mx-auto max-w-6xl px-5 pb-16 pt-16 text-center sm:px-8 sm:pt-24">
          <div className="stagger">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-[12px] text-fg-muted">
              <span className="size-1.5 rounded-full bg-brand-400" />
              {natal ? 'Comece 2027 com a operação organizada' : 'Plataforma de gestão para pequenas e médias empresas'}
            </p>
            <h1 className="mx-auto mt-6 max-w-3xl text-[40px] font-light leading-[1.05] tracking-[-0.035em] sm:text-[64px]">
              Toda a gestão da sua empresa em um só lugar
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-fg-muted">
              Financeiro, clientes, atendimento, marketing e automações com inteligência artificial, com os dados de cada empresa isolados e protegidos.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/cadastro" className={cn(pill, 'group h-11 bg-brand-500 px-6 text-sm text-white hover:bg-brand-400')}>
                Criar conta <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <a href="#recursos" className={cn(pill, 'h-11 border border-line-strong px-6 text-sm text-fg hover:bg-white/[0.04]')}>Conhecer recursos</a>
            </div>
          </div>

          <Reveal className="relative mx-auto mt-16 max-w-5xl" delay={150}>
            <div className="pointer-events-none absolute -inset-x-10 -top-10 bottom-1/2 rounded-full bg-brand-500/15 blur-3xl" />
            <div className="relative overflow-hidden rounded-[1.25rem] border border-line-strong bg-surface p-1.5 shadow-[0_40px_120px_-40px_rgb(0_0_0/0.9)]">
              <img src="/produto.png" alt="Tela do painel do RICH ONE" className="w-full rounded-[0.9rem]" loading="eager" />
            </div>
          </Reveal>
        </section>

        {/* Disponível hoje */}
        <section id="recursos" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20 sm:px-8">
          <Reveal>
            <h2 className="max-w-xl text-[32px] font-light leading-tight tracking-[-0.02em] sm:text-[40px]">A base já está pronta</h2>
            <p className="mt-3 max-w-xl text-fg-muted">O que você já pode usar hoje no RICH ONE.</p>
          </Reveal>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {AVAILABLE.map((f, i) => (
              <Reveal key={f.title} delay={i * 80}>
                <div className="h-full rounded-card border border-line bg-surface p-6 transition-colors duration-300 hover:border-line-strong">
                  <f.icon className="size-5 text-brand-400" strokeWidth={1.5} />
                  <h3 className="mt-5 text-[15px]">{f.title}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-fg-muted">{f.text}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal className="mt-20">
            <h2 className="max-w-xl text-[32px] font-light leading-tight tracking-[-0.02em] sm:text-[40px]">O que vem por aí</h2>
            <p className="mt-3 max-w-xl text-fg-muted">Os próximos módulos, lançados em etapas.</p>
          </Reveal>
          <div className="mt-10 grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {COMING.map((f, i) => (
              <Reveal key={f.title} delay={(i % 4) * 60} className="bg-base">
                <div className="h-full p-6">
                  <div className="flex items-center justify-between">
                    <f.icon className="size-5 text-fg-subtle" strokeWidth={1.5} />
                    <span className="text-[11px] text-fg-subtle">em breve</span>
                  </div>
                  <h3 className="mt-5 text-[15px]">{f.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">{f.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20 sm:px-8">
          <Reveal className="text-center">
            <h2 className="text-[32px] font-light leading-tight tracking-[-0.02em] sm:text-[40px]">Planos simples</h2>
            <p className="mt-3 text-fg-muted">Valores mensais. A contratação dos planos será liberada em breve.</p>
          </Reveal>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {PLANS.map((p, i) => (
              <Reveal key={p.name} delay={i * 80}>
                <div className={cn('flex h-full flex-col rounded-card border p-7',
                  p.featured ? 'border-brand-400/40 bg-brand-500/[0.06]' : 'border-line bg-surface')}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[15px]">{p.name}</h3>
                    {p.featured && <span className="rounded-full border border-brand-400/30 px-2 py-0.5 text-[11px] text-brand-300">mais completo</span>}
                  </div>
                  <p className="mt-5 text-[40px] font-light leading-none tracking-[-0.03em] tabular-nums">
                    {formatBRL(p.price).replace(',00', '')}<span className="text-[14px] text-fg-muted">/mês</span>
                  </p>
                  <ul className="mt-6 flex-1 space-y-2.5 text-[14px] text-fg-muted">
                    {p.items.map((it) => <li key={it} className="flex gap-2.5"><span className="mt-2 size-1 shrink-0 rounded-full bg-fg-subtle" />{it}</li>)}
                  </ul>
                  <Link to="/cadastro" className={cn(pill, 'mt-8 h-10 text-sm',
                    p.featured ? 'bg-brand-500 text-white hover:bg-brand-400' : 'border border-line-strong text-fg hover:bg-white/[0.04]')}>
                    Criar conta
                  </Link>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Segurança */}
        <section id="seguranca" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20 sm:px-8">
          <Reveal>
            <div className="grid gap-10 rounded-card border border-line bg-surface p-8 sm:p-12 lg:grid-cols-[1fr_1.2fr]">
              <div>
                <Lock className="size-5 text-brand-400" strokeWidth={1.5} />
                <h2 className="mt-5 text-[28px] font-light leading-tight tracking-[-0.02em] sm:text-[34px]">Seus dados ficam com a sua empresa</h2>
              </div>
              <ul className="space-y-5 text-[14px] leading-relaxed text-fg-muted">
                <li><span className="text-fg">Isolamento por empresa.</span> Regras de segurança no próprio banco impedem que uma empresa veja dados de outra.</li>
                <li><span className="text-fg">Acesso por papel.</span> O Financeiro não vê conversas, o Atendente não vê o caixa. Você decide quem acessa o quê.</li>
                <li><span className="text-fg">LGPD.</span> A equipe da RICH não tem acesso livre aos dados internos dos clientes, e cada ação administrativa fica registrada.</li>
              </ul>
            </div>
          </Reveal>
        </section>

        {/* CTA final */}
        <section className="mx-auto max-w-6xl px-5 pb-24 pt-8 text-center sm:px-8">
          <Reveal>
            <h2 className="mx-auto max-w-2xl text-[32px] font-light leading-tight tracking-[-0.02em] sm:text-[44px]">
              {natal ? 'Feche o ano organizado e comece o próximo no controle' : 'Organize sua empresa a partir de hoje'}
            </h2>
            <Link to="/cadastro" className={cn(pill, 'group mt-8 h-11 bg-brand-500 px-6 text-sm text-white hover:bg-brand-400')}>
              Criar conta <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-[12px] text-fg-subtle sm:px-8">
          <Logo />
          <p>© {new Date().getFullYear()} RICH Technologies. RICH ONE é um produto da RICH Technologies.</p>
        </div>
      </footer>
    </div>
  )
}
