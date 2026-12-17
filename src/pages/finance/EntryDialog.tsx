import { FileText, Trash2, Upload, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { cn } from '@/components/ui/cn'
import { Input, MoneyInput, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { useCompany } from '@/contexts/CompanyContext'
import { centsToInput, parseMoney, todayISO } from '@/lib/format'
import { errorMessage, supabase } from '@/lib/supabase'
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS,
  type Contact, type CostType, type EntryKind, type EntryStatus, type FinanceAccount, type FinanceEntry,
} from '@/types/business'

const MAX_FILE = 5 * 1024 * 1024
const ALLOWED = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp']

export function EntryDialog({ initial, kind: initialKind, accounts, contacts, onClose, onSaved }: {
  initial: FinanceEntry | null
  kind: EntryKind
  accounts: FinanceAccount[]
  contacts: Pick<Contact, 'id' | 'name'>[]
  onClose: () => void
  onSaved: () => void
}) {
  const { current } = useCompany()
  const [kind, setKind] = useState<EntryKind>(initial?.kind ?? initialKind)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [amount, setAmount] = useState(centsToInput(initial?.amount_cents))
  const [dueDate, setDueDate] = useState(initial?.due_date ?? todayISO())
  const [status, setStatus] = useState<EntryStatus>(initial?.status ?? 'pending')
  const [paidDate, setPaidDate] = useState(initial?.paid_date ?? todayISO())
  const [category, setCategory] = useState(initial?.category ?? '')
  const [costType, setCostType] = useState<CostType>(initial?.cost_type ?? 'variable')
  const [payment, setPayment] = useState(initial?.payment_method ?? '')
  const [contactId, setContactId] = useState(initial?.contact_id ?? '')
  const [supplier, setSupplier] = useState(initial?.supplier ?? '')
  const [accountId, setAccountId] = useState(initial?.account_id ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [attachment, setAttachment] = useState<string | null>(initial?.attachment_path ?? null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const isIncome = kind === 'income'
  const suggestions = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES

  function pickFile(f: File | undefined) {
    if (!f) return
    if (!ALLOWED.includes(f.type)) return setError('Envie PDF, PNG, JPG ou WEBP.')
    if (f.size > MAX_FILE) return setError('O arquivo pode ter no máximo 5 MB.')
    setError(null)
    setFile(f)
  }

  async function openAttachment() {
    if (!attachment) return
    const { data, error } = await supabase.storage.from('finance-files').createSignedUrl(attachment, 60)
    if (error || !data) return setError(errorMessage(error))
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!current) return
    const cents = parseMoney(amount)
    if (!description.trim()) return setError('Informe a descrição.')
    if (!cents || cents <= 0) return setError('Informe um valor maior que zero.')
    setBusy(true)
    setError(null)

    let path = attachment
    if (file) {
      const safe = file.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-60)
      path = `${current.id}/${crypto.randomUUID()}-${safe}`
      const up = await supabase.storage.from('finance-files').upload(path, file, { contentType: file.type })
      if (up.error) { setBusy(false); return setError(errorMessage(up.error)) }
      if (initial?.attachment_path) await supabase.storage.from('finance-files').remove([initial.attachment_path])
    } else if (initial?.attachment_path && !attachment) {
      await supabase.storage.from('finance-files').remove([initial.attachment_path])
    }

    const row = {
      company_id: current.id,
      kind,
      description: description.trim(),
      amount_cents: cents,
      due_date: dueDate,
      status,
      paid_date: status === 'paid' ? paidDate : null,
      category: category.trim() || null,
      cost_type: isIncome ? 'variable' : costType,
      payment_method: payment || null,
      contact_id: isIncome ? contactId || null : null,
      supplier: isIncome ? null : supplier.trim() || null,
      account_id: accountId || null,
      notes: notes.trim() || null,
      attachment_path: path,
    }
    const { error } = initial
      ? await supabase.from('finance_entries').update(row).eq('id', initial.id)
      : await supabase.from('finance_entries').insert(row)
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onSaved()
  }

  async function remove() {
    if (!initial) return
    setBusy(true)
    const { error } = await supabase.from('finance_entries').delete().eq('id', initial.id)
    if (!error && initial.attachment_path) await supabase.storage.from('finance-files').remove([initial.attachment_path])
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onSaved()
  }

  return (
    <Modal wide onClose={onClose}
      title={initial ? 'Editar lançamento' : isIncome ? 'Nova receita' : 'Nova despesa'}
      description={initial?.recurring_id ? 'Gerado por um custo fixo. Alterar aqui muda só este mês.' : initial?.deal_id ? 'Gerado por uma venda concluída no CRM.' : undefined}
      footer={
        <>
          {initial && (confirmDelete
            ? <Button variant="danger" loading={busy} onClick={() => void remove()} className="mr-auto">Confirmar exclusão</Button>
            : <Button variant="ghost" onClick={() => setConfirmDelete(true)} className="mr-auto"><Trash2 className="size-4" />Excluir</Button>)}
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="entry-form" loading={busy}>Salvar</Button>
        </>
      }>
      <form id="entry-form" onSubmit={submit} className="space-y-5">
        {error && <Alert tone="error">{error}</Alert>}
        {!initial && (
          <Tabs value={kind} onChange={setKind} items={[{ value: 'income', label: 'Receita' }, { value: 'expense', label: 'Despesa' }]} />
        )}
        <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
          <Input label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={160} required autoFocus
            placeholder={isIncome ? 'Ex.: Venda para cliente' : 'Ex.: Conta de energia'} />
          <MoneyInput label="Valor" value={amount} onChange={setAmount} required />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label={isIncome ? 'Data de recebimento' : 'Vencimento'} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as EntryStatus)}>
            <option value="pending">Pendente</option>
            <option value="paid">{isIncome ? 'Recebido' : 'Pago'}</option>
            <option value="canceled">Cancelado</option>
          </Select>
          {status === 'paid'
            ? <Input label={isIncome ? 'Recebido em' : 'Pago em'} type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} required />
            : <Select label="Forma de pagamento" value={payment} onChange={(e) => setPayment(e.target.value)}>
                <option value="">Não informada</option>
                {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
              </Select>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Input label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} list="cat-suggestions" maxLength={60} placeholder="Escolha ou digite" />
            <datalist id="cat-suggestions">{suggestions.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          {isIncome ? (
            <Select label="Cliente" value={contactId} onChange={(e) => setContactId(e.target.value)}>
              <option value="">Sem cliente vinculado</option>
              {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          ) : (
            <Input label="Fornecedor" value={supplier} onChange={(e) => setSupplier(e.target.value)} maxLength={160} />
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {!isIncome && (
            <Select label="Tipo de custo" value={costType} onChange={(e) => setCostType(e.target.value as CostType)}>
              <option value="variable">Variável</option>
              <option value="fixed">Fixo</option>
            </Select>
          )}
          {status === 'paid' && (
            <Select label="Forma de pagamento" value={payment} onChange={(e) => setPayment(e.target.value)}>
              <option value="">Não informada</option>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </Select>
          )}
          <Select label="Conta" value={accountId} onChange={(e) => setAccountId(e.target.value)}
            hint={accounts.length ? undefined : 'Cadastre contas em "Contas e saldo".'}>
            <option value="">Sem conta</option>
            {accounts.filter((a) => !a.archived || a.id === accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <Textarea label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} />

        <div className="space-y-2">
          <p className="text-[13px] text-fg-muted">Comprovante ou anexo</p>
          <input ref={fileRef} type="file" accept=".pdf,image/png,image/jpeg,image/webp" className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0])} />
          {file || attachment ? (
            <div className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-[13px]">
              <FileText className="size-4 text-fg-subtle" />
              <button type="button" className={cn('min-w-0 flex-1 truncate text-left', !file && 'hover:text-brand-300')}
                onClick={() => !file && void openAttachment()} disabled={Boolean(file)}>
                {file ? file.name : attachment?.split('/').pop()?.replace(/^[0-9a-f-]{36}-/, '')}
              </button>
              <button type="button" aria-label="Remover anexo" className="text-fg-subtle hover:text-fg"
                onClick={() => { setFile(null); setAttachment(null) }}><X className="size-4" /></button>
            </div>
          ) : (
            <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" />Anexar arquivo
            </Button>
          )}
          <p className="text-[11px] text-fg-subtle">PDF ou imagem, até 5 MB. Fica privado para quem acessa o financeiro.</p>
        </div>
      </form>
    </Modal>
  )
}
