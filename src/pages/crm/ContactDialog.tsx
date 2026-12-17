import { X } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { controlClass, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import type { Person } from '@/hooks/usePeople'
import { formatDocument, isValidDocument } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import { CONTACT_SOURCES, type Contact } from '@/types/business'

export function ContactDialog({ initial, people, onClose, onSaved }: {
  initial: Contact | null; people: Person[]; onClose: () => void; onSaved: (c: Contact) => void
}) {
  const { user } = useAuth()
  const { current } = useCompany()
  const [name, setName] = useState(initial?.name ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [companyName, setCompanyName] = useState(initial?.company_name ?? '')
  const [doc, setDoc] = useState(formatDocument(initial?.document ?? null))
  const [address, setAddress] = useState(initial?.address ?? '')
  const [source, setSource] = useState(initial?.source ?? '')
  const [ownerId, setOwnerId] = useState(initial?.owner_id ?? user?.id ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [tags, setTags] = useState<string[]>(initial?.tags ?? [])
  const [tagInput, setTagInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function addTag() {
    const t = tagInput.trim().slice(0, 30)
    if (t && !tags.includes(t) && tags.length < 20) setTags([...tags, t])
    setTagInput('')
  }
  function onTagKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag() }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!current) return
    const digits = doc.replace(/\D/g, '')
    if (digits && !isValidDocument(digits)) return setError('CPF ou CNPJ inválido.')
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return setError('E-mail inválido.')
    setBusy(true)
    const row = {
      company_id: current.id, name: name.trim(), phone: phone.trim() || null, email: email.trim().toLowerCase() || null,
      company_name: companyName.trim() || null, document: digits || null, address: address.trim() || null,
      source: source || null, owner_id: ownerId || null, notes: notes.trim() || null,
      tags: tagInput.trim() ? [...new Set([...tags, tagInput.trim().slice(0, 30)])] : tags,
    }
    const { data, error } = initial
      ? await supabase.from('contacts').update(row).eq('id', initial.id).select().single()
      : await supabase.from('contacts').insert(row).select().single()
    setBusy(false)
    if (error || !data) return setError(errorMessage(error))
    onSaved(data as Contact)
  }

  return (
    <Modal wide onClose={onClose} title={initial ? 'Editar cliente' : 'Novo cliente'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="contact-form" loading={busy}>Salvar</Button></>}>
      <form id="contact-form" onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} required maxLength={160} autoFocus />
          <Input label="Empresa" value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={160} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Telefone / WhatsApp" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" />
          <Input label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="CPF ou CNPJ (opcional)" value={doc} onChange={(e) => setDoc(e.target.value)} maxLength={18} inputMode="numeric"
            onBlur={() => { const d = doc.replace(/\D/g, ''); if (d.length === 11 || d.length === 14) setDoc(formatDocument(d)) }} />
          <Select label="Origem" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Não informada</option>
            {CONTACT_SOURCES.map((s) => <option key={s}>{s}</option>)}
            {source && !CONTACT_SOURCES.includes(source) && <option>{source}</option>}
          </Select>
        </div>
        <Input label="Endereço" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Responsável" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">Sem responsável</option>
            {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name || 'Membro'}</option>)}
          </Select>
          <div className="space-y-2">
            <label htmlFor="tag-input" className="block text-[13px] text-fg-muted">Etiquetas</label>
            <div className={`${controlClass} flex min-h-11 flex-wrap items-center gap-1.5 py-1.5`}>
              {tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] py-0.5 pl-2.5 pr-1 text-[12px]">
                  {t}<button type="button" aria-label={`Remover ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}
                    className="grid size-4 place-items-center rounded-full text-fg-subtle hover:text-fg"><X className="size-3" /></button>
                </span>
              ))}
              <input id="tag-input" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={onTagKey} onBlur={addTag}
                placeholder={tags.length ? '' : 'Digite e tecle Enter'} className="min-w-24 flex-1 bg-transparent text-sm outline-none placeholder:text-fg-subtle" />
            </div>
          </div>
        </div>
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} rows={3} />
      </form>
    </Modal>
  )
}
