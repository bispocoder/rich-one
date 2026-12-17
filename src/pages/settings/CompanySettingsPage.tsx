import { useEffect, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Spinner'
import { useCompany } from '@/contexts/CompanyContext'
import { formatDocument, isValidDocument } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import type { Company } from '@/types/domain'

const TIMEZONES = ['America/Sao_Paulo', 'America/Manaus', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Cuiaba', 'America/Porto_Velho', 'America/Rio_Branco', 'America/Noronha']

export function CompanySettingsPage() {
  const { current, can, refresh } = useCompany()
  const [company, setCompany] = useState<Company | null>(null)
  const [form, setForm] = useState({ name: '', legal_name: '', document: '', email: '', phone: '', timezone: 'America/Sao_Paulo' })
  const [status, setStatus] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const editable = can('company.update')

  useEffect(() => {
    if (!current) return
    supabase.from('companies').select('*').eq('id', current.id).single().then(({ data }) => {
      const c = data as Company
      setCompany(c)
      setForm({
        name: c.name, legal_name: c.legal_name ?? '', document: formatDocument(c.document),
        email: c.email ?? '', phone: c.phone ?? '', timezone: c.timezone,
      })
    })
  }, [current])

  const digits = form.document.replace(/\D/g, '')
  const docError = digits && !isValidDocument(digits) ? 'CPF ou CNPJ inválido.' : null
  const emailError = form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email) ? 'E-mail inválido.' : null

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!company || docError || emailError || form.name.trim().length < 2) return
    setSaving(true)
    setStatus(null)
    const { error } = await supabase.from('companies').update({
      name: form.name.trim(),
      legal_name: form.legal_name.trim() || null,
      document: digits || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      timezone: form.timezone,
    }).eq('id', company.id)
    setSaving(false)
    if (error) return setStatus({ tone: 'error', msg: errorMessage(error) })
    setStatus({ tone: 'success', msg: 'Dados da empresa atualizados.' })
    await refresh(company.id)
  }

  if (!company) return <div className="py-10 text-center text-brand-400"><Spinner /></div>

  return (
    <Card>
      <CardHeader title="Dados da empresa" description={editable ? 'Essas informações identificam a empresa nos relatórios e no atendimento.' : 'Somente proprietários e administradores podem editar.'} />
      <form onSubmit={onSubmit} className="space-y-5 px-6 pb-6 pt-3" noValidate>
        {status && <Alert tone={status.tone}>{status.msg}</Alert>}
        <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2">
          <Input label="Nome da empresa" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Razão social" value={form.legal_name} onChange={(e) => setForm({ ...form, legal_name: e.target.value })} />
          <Input label="CNPJ ou CPF" inputMode="numeric" error={docError} value={form.document} onChange={(e) => setForm({ ...form, document: e.target.value })} />
          <Input label="E-mail de contato" type="email" error={emailError} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Telefone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Select label="Fuso horário" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
            {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz.replace('America/', '').replace('_', ' ')}</option>)}
          </Select>
        </fieldset>
        {editable && (
          <div className="flex justify-end">
            <Button type="submit" loading={saving} disabled={Boolean(docError || emailError) || form.name.trim().length < 2}>Salvar alterações</Button>
          </div>
        )}
      </form>
    </Card>
  )
}
