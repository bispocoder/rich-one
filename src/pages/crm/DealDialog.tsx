import { ArrowUpRight, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, MoneyInput, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import type { Person } from '@/hooks/usePeople'
import { centsToInput, parseMoney, todayISO } from '@/lib/format'
import { errorMessage, supabase } from '@/lib/supabase'
import { STAGES, type Contact, type Deal, type DealStage } from '@/types/business'

export function DealDialog({ initial, defaultStage, contacts, people, fixedContactId, onContactCreated, onClose, onSaved }: {
  initial: Deal | null
  defaultStage: DealStage
  contacts: Pick<Contact, 'id' | 'name'>[]
  people: Person[]
  fixedContactId?: string
  onContactCreated?: (c: Contact) => void
  onClose: () => void
  onSaved: () => void
}) {
  const { user } = useAuth()
  const { current, can } = useCompany()
  const canManage = can('crm.manage')
  const canFinance = can('finance.manage')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [contactId, setContactId] = useState(initial?.contact_id ?? fixedContactId ?? '')
  const [newContactName, setNewContactName] = useState('')
  const [value, setValue] = useState(centsToInput(initial?.value_cents ?? null))
  const [stage, setStage] = useState<DealStage>(defaultStage)
  const [ownerId, setOwnerId] = useState(initial?.owner_id ?? user?.id ?? '')
  const [expected, setExpected] = useState(initial?.expected_close ?? '')
  const [lostReason, setLostReason] = useState(initial?.lost_reason ?? '')
  const [registerIncome, setRegisterIncome] = useState(true)
  const [incomeDate, setIncomeDate] = useState(todayISO())
  const [incomePaid, setIncomePaid] = useState(false)
  const [existingIncome, setExistingIncome] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    if (!initial || !can('finance.view')) { setExistingIncome(false); return }
    supabase.from('finance_entries').select('id').eq('deal_id', initial.id).maybeSingle()
      .then(({ data }) => setExistingIncome(Boolean(data)))
  }, [initial, can])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!current) return
    const cents = value ? parseMoney(value) : 0
    if (cents == null || cents < 0) return setError('Valor inválido.')
    if (!contactId && !newContactName.trim()) return setError('Escolha um cliente ou digite o nome de um novo.')
    if (stage === 'won' && registerIncome && canFinance && !existingIncome && !cents) return setError('Informe o valor da venda para lançar a receita.')
    setBusy(true)
    setError(null)

    let cid = contactId
    if (!cid) {
      const { data, error } = await supabase.from('contacts')
        .insert({ company_id: current.id, name: newContactName.trim(), owner_id: ownerId || null }).select().single()
      if (error || !data) { setBusy(false); return setError(errorMessage(error)) }
      cid = data.id
      onContactCreated?.(data as Contact)
    }

    const row = {
      company_id: current.id, contact_id: cid, title: title.trim(), value_cents: cents ?? 0, stage,
      owner_id: ownerId || null, expected_close: expected || null, lost_reason: stage === 'lost' ? lostReason.trim() || null : null,
      ...(initial && initial.stage !== stage ? { position: Date.now() / 1000 } : {}),
    }
    const res = initial
      ? await supabase.from('deals').update(row).eq('id', initial.id).select('id').single()
      : await supabase.from('deals').insert(row).select('id').single()
    if (res.error || !res.data) { setBusy(false); return setError(errorMessage(res.error)) }

    // Venda concluída → receita no financeiro (o banco impede duplicidade)
    if (stage === 'won' && registerIncome && canFinance && !existingIncome) {
      const { error } = await supabase.rpc('deal_register_income', {
        p_deal_id: res.data.id, p_due_date: incomeDate, p_paid: incomePaid,
      })
      if (error) { setBusy(false); return setError(`Oportunidade salva, mas a receita não foi lançada: ${errorMessage(error)}`) }
    }
    setBusy(false)
    onSaved()
  }

  async function remove() {
    if (!initial) return
    setBusy(true)
    const { error } = await supabase.from('deals').delete().eq('id', initial.id)
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onSaved()
  }

  const readOnly = !canManage

  return (
    <Modal onClose={onClose} title={initial ? initial.title : 'Nova oportunidade'}
      description={initial && <Link to={`/clientes/${initial.contact_id}`} className="inline-flex items-center gap-1 hover:text-brand-300">
        {contacts.find((c) => c.id === initial.contact_id)?.name ?? 'Ver cliente'}<ArrowUpRight className="size-3" /></Link>}
      footer={readOnly ? <Button variant="ghost" onClick={onClose}>Fechar</Button> : <>
        {initial && (confirm
          ? <Button variant="danger" className="mr-auto" loading={busy} onClick={() => void remove()}>Confirmar exclusão</Button>
          : <Button variant="ghost" className="mr-auto" onClick={() => setConfirm(true)}><Trash2 className="size-4" />Excluir</Button>)}
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="deal-form" loading={busy}>Salvar</Button>
      </>}>
      <form id="deal-form" onSubmit={submit} className="space-y-4">
        <fieldset disabled={readOnly} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} autoFocus={!initial}
            placeholder="Ex.: Orçamento de site" />
          {!fixedContactId && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Cliente" value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">+ Novo cliente</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              {!contactId && <Input label="Nome do novo cliente" value={newContactName} onChange={(e) => setNewContactName(e.target.value)} maxLength={160} />}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyInput label="Valor estimado" value={value} onChange={setValue} />
            <Select label="Etapa" value={stage} onChange={(e) => setStage(e.target.value as DealStage)}>
              {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Responsável" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">Sem responsável</option>
              {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name || 'Membro'}</option>)}
            </Select>
            <Input label="Previsão de fechamento" type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
          </div>
          {stage === 'lost' && (
            <Input label="Motivo da perda" value={lostReason} onChange={(e) => setLostReason(e.target.value)} maxLength={300}
              placeholder="Ex.: preço, prazo, escolheu concorrente" list="lost-reasons" />
          )}
          <datalist id="lost-reasons">{['Preço', 'Prazo', 'Escolheu concorrente', 'Sem resposta', 'Desistiu'].map((r) => <option key={r} value={r} />)}</datalist>
          {stage === 'won' && canFinance && existingIncome === false && (
            <div className="space-y-3 rounded-xl border border-line p-4 animate-fade">
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={registerIncome} onChange={(e) => setRegisterIncome(e.target.checked)} className="accent-brand-500" />
                Lançar esta venda como receita no Financeiro
              </label>
              {registerIncome && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Data do recebimento" type="date" value={incomeDate} onChange={(e) => setIncomeDate(e.target.value)} />
                  <label className="flex items-end gap-2 pb-3 text-[13px] text-fg-muted">
                    <input type="checkbox" checked={incomePaid} onChange={(e) => setIncomePaid(e.target.checked)} className="accent-brand-500" />
                    Já recebido
                  </label>
                </div>
              )}
            </div>
          )}
          {stage === 'won' && existingIncome && <p className="text-[12px] text-positive">A receita desta venda já está no Financeiro.</p>}
        </fieldset>
      </form>
    </Modal>
  )
}
