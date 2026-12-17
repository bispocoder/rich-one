import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { useCompany } from '@/contexts/CompanyContext'
import { isValidDocument } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import { AuthLayout } from '@/pages/auth/AuthLayout'
import type { Company } from '@/types/domain'

export function CreateCompanyPage() {
  const navigate = useNavigate()
  const { companies, refresh } = useCompany()
  const [name, setName] = useState('')
  const [legalName, setLegalName] = useState('')
  const [document, setDocument] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const docDigits = document.replace(/\D/g, '')
  const docError = docDigits && !isValidDocument(docDigits) ? 'CPF ou CNPJ inválido.' : null
  const valid = name.trim().length >= 2 && !docError

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    setError(null)
    setLoading(true)
    const { data, error } = await supabase.rpc('create_company', {
      p_name: name.trim(),
      p_document: docDigits || null,
      p_legal_name: legalName.trim() || null,
    })
    if (error) { setLoading(false); return setError(errorMessage(error)) }
    await refresh((data as Company).id)
    setLoading(false)
    navigate('/', { replace: true })
  }

  return (
    <AuthLayout
      title={companies.length ? 'Nova empresa' : 'Cadastre sua empresa'}
      subtitle="Cada empresa tem um ambiente próprio, com dados, equipe e configurações separados. Você será o proprietário."
      footer={companies.length ? <Link to="/" className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg"><ArrowLeft className="size-4" />Voltar ao painel</Link> : undefined}
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Nome da empresa" placeholder="Como seus clientes conhecem a empresa" required value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="Razão social" hint="Opcional." value={legalName} onChange={(e) => setLegalName(e.target.value)} />
        <Input label="CNPJ ou CPF" inputMode="numeric" hint="Opcional. Pode ser informado depois." error={docError} value={document} onChange={(e) => setDocument(e.target.value)} />
        <Button type="submit" className="w-full" loading={loading} disabled={!valid}>Criar empresa</Button>
      </form>
    </AuthLayout>
  )
}
