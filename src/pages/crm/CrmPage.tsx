import { Clock, Download, Plus, Search, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { EmptyState } from '@/components/ui/EmptyState'
import { controlClass } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { useCompany } from '@/contexts/CompanyContext'
import { personName, usePeople } from '@/hooks/usePeople'
import { downloadCSV, formatDate } from '@/lib/format'
import { formatBRL, formatDocument } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import { STAGES, type Contact, type Deal, type DealStage } from '@/types/business'
import { ContactDialog } from './ContactDialog'
import { DealDialog } from './DealDialog'

type Tab = 'funil' | 'clientes'
const STALE_MS = 7 * 86_400_000

export function CrmPage() {
  const { current, can } = useCompany()
  const canManage = can('crm.manage')
  const people = usePeople()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('crm.tab') as Tab) || 'funil')
  const [deals, setDeals] = useState<Deal[] | null>(null)
  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [owner, setOwner] = useState('')
  const [editingDeal, setEditingDeal] = useState<Deal | { stage: DealStage } | null>(null)
  const [newContact, setNewContact] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overStage, setOverStage] = useState<DealStage | null>(null)

  useEffect(() => { sessionStorage.setItem('crm.tab', tab) }, [tab])

  const load = useCallback(async () => {
    if (!current) return
    const [d, c] = await Promise.all([
      supabase.from('deals').select('*, contacts(name, phone)').eq('company_id', current.id).order('position'),
      supabase.from('contacts').select('*').eq('company_id', current.id).order('created_at', { ascending: false }).limit(2000),
    ])
    const err = d.error ?? c.error
    setError(err ? errorMessage(err) : null)
    setDeals((d.data ?? []) as Deal[])
    setContacts((c.data ?? []) as Contact[])
  }, [current])
  useEffect(() => { void load() }, [load])

  const q = query.trim().toLowerCase()
  const filteredDeals = useMemo(() => (deals ?? []).filter((d) =>
    (!owner || d.owner_id === owner) &&
    (!q || [d.title, d.contacts?.name].some((v) => v?.toLowerCase().includes(q)))), [deals, owner, q])

  const allTags = useMemo(() => [...new Set((contacts ?? []).flatMap((c) => c.tags))].sort(), [contacts])
  const filteredContacts = useMemo(() => (contacts ?? []).filter((c) =>
    (!tag || c.tags.includes(tag)) && (!owner || c.owner_id === owner) &&
    (!q || [c.name, c.email, c.phone, c.company_name, c.document].some((v) => v?.toLowerCase().includes(q)))), [contacts, tag, owner, q])

  async function moveDeal(id: string, stage: DealStage) {
    const deal = deals?.find((d) => d.id === id)
    if (!deal || deal.stage === stage) return
    if (stage === 'won' || stage === 'lost') {
      // Concluir/perder pede confirmação no diálogo (motivo da perda, receita no financeiro)
      setEditingDeal({ ...deal, stage })
      return
    }
    setDeals((prev) => prev?.map((d) => (d.id === id ? { ...d, stage, position: Date.now() / 1000 } : d)) ?? null)
    const { error } = await supabase.from('deals').update({ stage, position: Date.now() / 1000 }).eq('id', id)
    if (error) { setError(errorMessage(error)); void load() }
  }

  function onDrop(e: DragEvent, stage: DealStage) {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain') || dragId
    setOverStage(null)
    setDragId(null)
    if (id) void moveDeal(id, stage)
  }

  function exportContacts() {
    downloadCSV('clientes.csv', ['Nome', 'Telefone', 'E-mail', 'Empresa', 'CPF/CNPJ', 'Endereço', 'Origem', 'Etiquetas', 'Responsável', 'Cadastro'],
      filteredContacts.map((c) => [c.name, c.phone, c.email, c.company_name, formatDocument(c.document), c.address, c.source,
        c.tags.join(', '), personName(people, c.owner_id), formatDate(c.created_at)]))
  }

  if (!current) return null
  const now = Date.now()

  return (
    <div className="space-y-6">
      <PageHeader title="Clientes" description="Cadastro de clientes e funil de vendas."
        action={canManage && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setNewContact(true)}><Plus className="size-4" />Cliente</Button>
            <Button onClick={() => setEditingDeal({ stage: 'new' })} disabled={!contacts}><Plus className="size-4" />Oportunidade</Button>
          </div>
        )} />

      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={tab} onChange={setTab} items={[
          { value: 'funil', label: 'Funil de vendas', count: deals?.filter((d) => d.stage !== 'won' && d.stage !== 'lost').length },
          { value: 'clientes', label: 'Clientes', count: contacts?.length },
        ]} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select aria-label="Responsável" value={owner} onChange={(e) => setOwner(e.target.value)} className={cn(controlClass, 'h-9 w-auto! [&>option]:bg-surface-2')}>
            <option value="">Todos os responsáveis</option>
            {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name || 'Membro'}</option>)}
          </select>
          {tab === 'clientes' && allTags.length > 0 && (
            <select aria-label="Etiqueta" value={tag} onChange={(e) => setTag(e.target.value)} className={cn(controlClass, 'h-9 w-auto! [&>option]:bg-surface-2')}>
              <option value="">Todas as etiquetas</option>
              {allTags.map((t) => <option key={t}>{t}</option>)}
            </select>
          )}
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" aria-label="Buscar" className={cn(controlClass, 'h-9 pl-9')} />
          </div>
        </div>
      </div>

      {tab === 'funil' && (
        <div key="funil" className="animate-page-in">
          {deals === null ? <p className="py-10 text-center text-[13px] text-fg-subtle">Carregando…</p> : (
            <div className="scrollbar-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
              {STAGES.map((stage) => {
                const items = filteredDeals.filter((d) => d.stage === stage.id)
                const total = items.reduce((a, d) => a + d.value_cents, 0)
                return (
                  <section key={stage.id} aria-label={stage.label}
                    onDragOver={(e) => { if (canManage) { e.preventDefault(); setOverStage(stage.id) } }}
                    onDragLeave={() => setOverStage((s) => (s === stage.id ? null : s))}
                    onDrop={(e) => onDrop(e, stage.id)}
                    className={cn('flex w-64 shrink-0 flex-col rounded-card border border-line bg-white/[0.015] transition-colors duration-200',
                      overStage === stage.id && 'border-brand-400/50 bg-brand-500/[0.04]')}>
                    <header className="flex items-baseline justify-between gap-2 px-4 pb-2 pt-3.5">
                      <h3 className="text-[13px]">
                        {stage.label} <span className="ml-1 tabular-nums text-fg-subtle">{items.length}</span>
                      </h3>
                      {total > 0 && <span className="text-[11px] tabular-nums text-fg-subtle">{formatBRL(total)}</span>}
                    </header>
                    <div className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2">
                      {items.map((d) => {
                        const stale = d.stage !== 'won' && d.stage !== 'lost' && now - new Date(d.last_activity_at).getTime() > STALE_MS
                        const ownerName = personName(people, d.owner_id)
                        return (
                          <article key={d.id} draggable={canManage}
                            onDragStart={(e) => { e.dataTransfer.setData('text/plain', d.id); e.dataTransfer.effectAllowed = 'move'; setDragId(d.id) }}
                            onDragEnd={() => { setDragId(null); setOverStage(null) }}
                            onClick={() => setEditingDeal(d)}
                            className={cn('cursor-pointer rounded-xl border border-line bg-surface-2 p-3 transition-[transform,border-color,opacity] duration-200 hover:border-line-strong',
                              canManage && 'active:cursor-grabbing', dragId === d.id && 'opacity-40')}>
                            <p className="text-[13px] leading-snug text-fg">{d.title}</p>
                            <p className="mt-0.5 truncate text-[12px] text-fg-subtle">{d.contacts?.name}</p>
                            <div className="mt-2.5 flex items-center gap-2">
                              {d.value_cents > 0 && <span className="text-[12px] tabular-nums text-fg-muted">{formatBRL(d.value_cents)}</span>}
                              {stale && <span title="Sem atividade há mais de 7 dias" className="inline-flex items-center gap-1 text-[11px] text-warning"><Clock className="size-3" />parado</span>}
                              {ownerName && <Avatar name={ownerName} path={people.find((p) => p.user_id === d.owner_id)?.avatar_path} className="ml-auto size-5 text-[9px]" />}
                            </div>
                          </article>
                        )
                      })}
                      {canManage && stage.id !== 'won' && stage.id !== 'lost' && (
                        <button type="button" onClick={() => setEditingDeal({ stage: stage.id })}
                          className="rounded-xl py-2 text-[12px] text-fg-subtle transition-colors hover:bg-white/[0.03] hover:text-fg">
                          + adicionar
                        </button>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          )}
          {canManage && <p className="text-[12px] text-fg-subtle">Arraste os cartões entre as etapas, ou abra um cartão para mudar a etapa.</p>}
        </div>
      )}

      {tab === 'clientes' && (
        <Card key="clientes" className="animate-page-in">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <p className="text-[13px] text-fg-muted">{filteredContacts.length} {filteredContacts.length === 1 ? 'cliente' : 'clientes'}</p>
            <Button variant="ghost" size="sm" onClick={exportContacts} disabled={!filteredContacts.length}><Download className="size-4" />CSV</Button>
          </div>
          {contacts === null ? <p className="px-6 py-10 text-center text-[13px] text-fg-subtle">Carregando…</p>
            : filteredContacts.length === 0 ? (
              <EmptyState icon={Users} title={contacts.length ? 'Nenhum cliente com esses filtros' : 'Nenhum cliente cadastrado'}>
                {canManage && !contacts.length && 'Cadastre seu primeiro cliente para começar o funil.'}
              </EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="text-left text-[12px] text-fg-subtle">
                      <th className="px-5 py-2.5 font-normal">Nome</th>
                      <th className="px-3 py-2.5 font-normal">Contato</th>
                      <th className="px-3 py-2.5 font-normal">Origem</th>
                      <th className="px-3 py-2.5 font-normal">Etiquetas</th>
                      <th className="px-5 py-2.5 text-right font-normal">Cadastro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredContacts.map((c) => (
                      <tr key={c.id} onClick={() => navigate(`/clientes/${c.id}`)} className="cursor-pointer transition-colors hover:bg-white/[0.02]">
                        <td className="px-5 py-3">
                          <Link to={`/clientes/${c.id}`} onClick={(e) => e.stopPropagation()} className="text-fg hover:text-brand-300">{c.name}</Link>
                          {c.company_name && <p className="text-[12px] text-fg-subtle">{c.company_name}</p>}
                        </td>
                        <td className="px-3 py-3 text-fg-muted">{c.phone}{c.phone && c.email && <br />}{c.email}</td>
                        <td className="px-3 py-3 text-fg-muted">{c.source}</td>
                        <td className="px-3 py-3"><div className="flex flex-wrap gap-1">{c.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div></td>
                        <td className="px-5 py-3 text-right tabular-nums text-fg-subtle">{formatDate(c.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </Card>
      )}

      {editingDeal && (
        <DealDialog initial={'id' in editingDeal ? editingDeal : null} defaultStage={editingDeal.stage}
          contacts={contacts ?? []} people={people}
          onContactCreated={(c) => setContacts((prev) => [c, ...(prev ?? [])])}
          onClose={() => setEditingDeal(null)} onSaved={() => { setEditingDeal(null); void load() }} />
      )}
      {newContact && <ContactDialog initial={null} people={people} onClose={() => setNewContact(false)}
        onSaved={(c) => { setNewContact(false); navigate(`/clientes/${c.id}`) }} />}
    </div>
  )
}
