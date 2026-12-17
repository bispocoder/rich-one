import { ArrowLeft, Mail, MapPin, Phone, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { controlClass } from '@/components/ui/Field'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import { personName, usePeople } from '@/hooks/usePeople'
import { formatDate } from '@/lib/format'
import { formatBRL, formatDateTime, formatDocument } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import { INTERACTION_LABEL, STAGE_LABEL, type Contact, type Deal, type FinanceEntry, type Interaction } from '@/types/business'
import { ContactDialog } from './ContactDialog'
import { DealDialog } from './DealDialog'

const KINDS: Interaction['kind'][] = ['note', 'call', 'whatsapp', 'email', 'meeting']

export function ContactPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { current, can } = useCompany()
  const canManage = can('crm.manage')
  const people = usePeople()
  const navigate = useNavigate()
  const [contact, setContact] = useState<Contact | null | undefined>(undefined)
  const [deals, setDeals] = useState<Deal[]>([])
  const [interactions, setInteractions] = useState<Interaction[]>([])
  const [purchases, setPurchases] = useState<FinanceEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [dealDialog, setDealDialog] = useState<Deal | 'new' | null>(null)
  const [kind, setKind] = useState<Interaction['kind']>('note')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const load = useCallback(async () => {
    if (!id || !current) return
    const [c, d, i] = await Promise.all([
      supabase.from('contacts').select('*').eq('id', id).eq('company_id', current.id).maybeSingle(),
      supabase.from('deals').select('*').eq('contact_id', id).order('created_at', { ascending: false }),
      supabase.from('contact_interactions').select('*').eq('contact_id', id).order('created_at', { ascending: false }).limit(200),
    ])
    setContact((c.data as Contact | null) ?? null)
    setDeals((d.data ?? []) as Deal[])
    setInteractions((i.data ?? []) as Interaction[])
    if (can('finance.view')) {
      const f = await supabase.from('finance_entries').select('*').eq('contact_id', id).eq('kind', 'income').neq('status', 'canceled')
        .order('due_date', { ascending: false })
      setPurchases((f.data ?? []) as FinanceEntry[])
    }
  }, [id, current, can])
  useEffect(() => { void load() }, [load])

  async function addInteraction(e: FormEvent) {
    e.preventDefault()
    if (!current || !contact || !body.trim()) return
    setBusy(true)
    const { error } = await supabase.from('contact_interactions').insert({
      company_id: current.id, contact_id: contact.id, kind, body: body.trim(), created_by: user?.id,
    })
    setBusy(false)
    if (error) return setError(errorMessage(error))
    setBody('')
    void load()
  }

  async function removeInteraction(i: Interaction) {
    const { error } = await supabase.from('contact_interactions').delete().eq('id', i.id)
    if (error) return setError(errorMessage(error))
    setInteractions((prev) => prev.filter((x) => x.id !== i.id))
  }

  async function removeContact() {
    if (!contact) return
    const { error } = await supabase.from('contacts').delete().eq('id', contact.id)
    if (error) return setError(errorMessage(error))
    navigate('/clientes')
  }

  if (contact === undefined) return <p className="py-10 text-center text-[13px] text-fg-subtle">Carregando…</p>
  if (contact === null) return (
    <div className="py-16 text-center">
      <p className="text-fg-muted">Cliente não encontrado.</p>
      <Link to="/clientes" className="mt-3 inline-block text-[13px] text-brand-300">Voltar para clientes</Link>
    </div>
  )

  const won = deals.filter((d) => d.stage === 'won')
  const totalBought = purchases ? purchases.reduce((a, p) => a + p.amount_cents, 0) : won.reduce((a, d) => a + d.value_cents, 0)

  return (
    <div className="space-y-6">
      <Link to="/clientes" className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg"><ArrowLeft className="size-3.5" />Clientes</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-light leading-tight tracking-[-0.02em] sm:text-[32px]">{contact.name}</h1>
          <p className="mt-1 text-[13px] text-fg-muted">
            {[contact.company_name, contact.source && `origem: ${contact.source}`, `desde ${formatDate(contact.created_at)}`].filter(Boolean).join(' · ')}
          </p>
          {contact.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{contact.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>}
        </div>
        {canManage && (
          <div className="flex gap-2">
            {confirmDelete
              ? <Button variant="danger" onClick={() => void removeContact()}>Excluir cliente e oportunidades</Button>
              : <Button variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" /></Button>}
            <Button variant="secondary" onClick={() => setEditing(true)}>Editar</Button>
            <Button onClick={() => setDealDialog('new')}><Plus className="size-4" />Oportunidade</Button>
          </div>
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
        <div className="space-y-4">
          <Card className="space-y-3 p-6 text-[13px]">
            {contact.phone && <p className="flex items-center gap-2.5"><Phone className="size-4 text-fg-subtle" />{contact.phone}</p>}
            {contact.email && <p className="flex items-center gap-2.5"><Mail className="size-4 text-fg-subtle" /><a href={`mailto:${contact.email}`} className="hover:text-brand-300">{contact.email}</a></p>}
            {contact.address && <p className="flex items-start gap-2.5"><MapPin className="mt-0.5 size-4 text-fg-subtle" />{contact.address}</p>}
            {contact.document && <p className="text-fg-muted">CPF/CNPJ {formatDocument(contact.document)}</p>}
            {contact.owner_id && <p className="text-fg-muted">Responsável: {personName(people, contact.owner_id)}</p>}
            {contact.notes && <p className="whitespace-pre-wrap border-t border-line pt-3 text-fg-muted">{contact.notes}</p>}
            {!contact.phone && !contact.email && !contact.address && !contact.notes && <p className="text-fg-subtle">Sem dados de contato.</p>}
          </Card>

          <Card>
            <CardHeader title="Oportunidades" description={`${won.length} ${won.length === 1 ? 'venda concluída' : 'vendas concluídas'}`} />
            {deals.length === 0 ? <p className="px-6 pb-5 text-[13px] text-fg-subtle">Nenhuma oportunidade ainda.</p> : (
              <ul className="divide-y divide-line px-2 pb-2">
                {deals.map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => setDealDialog(d)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-[13px] hover:bg-white/[0.02]">
                      <span className="min-w-0 flex-1 truncate">{d.title}</span>
                      <Badge tone={d.stage === 'won' ? 'positive' : d.stage === 'lost' ? 'negative' : 'neutral'}>{STAGE_LABEL[d.stage]}</Badge>
                      <span className="w-24 text-right tabular-nums text-fg-muted">{formatBRL(d.value_cents)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Histórico de compras" description={`Total ${formatBRL(totalBought)}`} />
            {purchases === null ? (
              won.length === 0 ? <p className="px-6 pb-5 text-[13px] text-fg-subtle">Nenhuma compra registrada.</p> : (
                <ul className="divide-y divide-line px-6 pb-3">
                  {won.map((d) => <li key={d.id} className="flex justify-between py-2.5 text-[13px]"><span>{d.title} · {formatDate(d.closed_at)}</span><span className="tabular-nums">{formatBRL(d.value_cents)}</span></li>)}
                </ul>)
            ) : purchases.length === 0 ? <p className="px-6 pb-5 text-[13px] text-fg-subtle">Nenhuma receita vinculada a este cliente.</p> : (
              <ul className="divide-y divide-line px-6 pb-3">
                {purchases.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                    <span className="min-w-0 truncate">{p.description} <span className="text-fg-subtle">· {formatDate(p.due_date)}</span></span>
                    <span className={cn('tabular-nums', p.status === 'paid' ? 'text-positive' : 'text-fg-muted')}>{formatBRL(p.amount_cents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Interações" description="Ligações, mensagens, reuniões e anotações." />
          {can('crm.view') && (
            <form onSubmit={addInteraction} className="space-y-2 px-6 pb-4 pt-2">
              <div className="flex flex-wrap gap-1">
                {KINDS.map((k) => (
                  <button key={k} type="button" onClick={() => setKind(k)}
                    className={cn('rounded-full px-3 py-1 text-[12px] transition-colors', kind === k ? 'bg-white/[0.08] text-fg' : 'text-fg-muted hover:text-fg')}>
                    {INTERACTION_LABEL[k]}
                  </button>
                ))}
              </div>
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} maxLength={5000} aria-label="Nova interação"
                placeholder="O que aconteceu?" className={cn(controlClass, 'resize-none py-2.5')} />
              <div className="flex justify-end"><Button size="sm" type="submit" loading={busy} disabled={!body.trim()}>Registrar</Button></div>
            </form>
          )}
          {interactions.length === 0 ? <p className="px-6 pb-6 text-[13px] text-fg-subtle">Nada registrado ainda.</p> : (
            <ol className="relative space-y-5 px-6 pb-6 before:absolute before:bottom-6 before:left-[39px] before:top-1 before:w-px before:bg-line">
              {interactions.map((i) => (
                <li key={i.id} className="group relative flex gap-3">
                  <Avatar name={personName(people, i.created_by) || '?'} path={people.find((p) => p.user_id === i.created_by)?.avatar_path} className="size-7 text-[10px]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] text-fg-subtle">
                      <span className="text-fg-muted">{INTERACTION_LABEL[i.kind]}</span> · {personName(people, i.created_by) || 'Sistema'} · {formatDateTime(i.created_at)}
                    </p>
                    <p className={cn('mt-1 whitespace-pre-wrap text-[13px]', i.kind === 'stage' ? 'text-fg-muted' : 'text-fg')}>{i.body}</p>
                  </div>
                  {i.kind !== 'stage' && (i.created_by === user?.id || canManage) && (
                    <button type="button" onClick={() => void removeInteraction(i)} aria-label="Apagar interação"
                      className="self-start text-fg-subtle opacity-0 transition-opacity hover:text-negative group-hover:opacity-100"><Trash2 className="size-3.5" /></button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      {editing && <ContactDialog initial={contact} people={people} onClose={() => setEditing(false)} onSaved={(c) => { setEditing(false); setContact(c) }} />}
      {dealDialog && (
        <DealDialog initial={dealDialog === 'new' ? null : dealDialog} defaultStage={dealDialog === 'new' ? 'new' : dealDialog.stage}
          contacts={[{ id: contact.id, name: contact.name }]} people={people} fixedContactId={contact.id}
          onClose={() => setDealDialog(null)} onSaved={() => { setDealDialog(null); void load() }} />
      )}
    </div>
  )
}
