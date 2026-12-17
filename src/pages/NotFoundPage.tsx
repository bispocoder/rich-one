import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="py-24 text-center">
      <p className="text-sm font-medium text-brand-400">404</p>
      <h1 className="mt-2 text-2xl font-semibold">Página não encontrada</h1>
      <p className="mt-2 text-sm text-fg-muted">O endereço acessado não existe ou foi movido.</p>
      <Link to="/" className="mt-6 inline-block text-sm text-brand-400 hover:text-brand-300">Voltar ao dashboard</Link>
    </div>
  )
}
