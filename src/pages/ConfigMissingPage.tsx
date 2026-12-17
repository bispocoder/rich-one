import { Logo } from '@/components/ui/Logo'

export function ConfigMissingPage() {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-lg space-y-4 rounded-card border border-line bg-surface p-8">
        <Logo />
        <h1 className="text-lg font-semibold">Configuração do Supabase pendente</h1>
        <p className="text-sm text-fg-muted">
          Crie o arquivo <code className="rounded bg-surface-2 px-1.5 py-0.5 text-brand-300">.env.local</code> na raiz do projeto
          com <code className="text-brand-300">VITE_SUPABASE_URL</code> e <code className="text-brand-300">VITE_SUPABASE_ANON_KEY</code> (veja
          <code className="text-brand-300"> .env.example</code>) e reinicie o servidor.
        </p>
      </div>
    </div>
  )
}
