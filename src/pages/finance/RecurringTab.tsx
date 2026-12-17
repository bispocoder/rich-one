import { Plus, Repeat, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input, MoneyInput, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useCompany } from '@/contexts/CompanyContext'
import { centsToInput, currentMonth, parseMoney } from '@/lib/format'
import { formatBRL } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type FinanceAccount, type FinanceRecurring } from '@/types/business'

export function RecurringTab({ accounts, canManage, onChanged }: { accounts: FinanceAccount[]; canManage: boolean; onChanged: () => void }) {
  const { current } = useCompany()
  const [items, setItems] = useState<FinanceRecurring[] | null>(null)
  const [editing, setEditing] = useState<FinanceRecurring | 'new' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!current) return
    const { data, error } = await supabase.from('finance_recurring').select('*').eq('company_id', current.id).order('day_of_month')
    if (error) setError(errorMessage(error))
    setItems((data ?? []) as FinanceRecurring[])
  }, [current])
  useEffect(() => { void load() }, [load])

  async function toggle(r: FinanceRecurring) {
    const { error } = await supabase.from('finance_recurring').update({ active: !r.active }).eq('id', r.id)
    if (error) return setError(errorMessage(error))
    void load()
    onChanged()
  }

  const monthlyTotal = (items ?? []).filter((r) => r.active && r.kind === 'expense').reduce((a, r) => a + r.amount_cents, 0)

  return (
    <div key="f" className="space-y-4 animate-page-in">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-fg-muted">Custos fixos ativos por mês</p>
          <p className="mt-1 text-[28px] font-light tabular-nums tracking-[-0.02em]">{formatBRL(monthlyTotal)}</p>
        </div>
        {canManage && <Button onClick={() => setEditing('new')}><Plus className="size-4" />Novo custo fixo</Button>}
      </div>
      <Card>
        {items === null ? <p className="px-6 py-10 text-center text-[13px] text-fg-subtle">Carregando…</p>
          : items.length === 0 ? (
            <EmptyState icon={Repeat} title="Nenhum custo fixo">
              Cadastre aluguel, internet, salários e outras contas mensais. O sistema cria o lançamento de cada mês sozinho.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((r) => (
                <li key={r.id} className={cn('flex items-center gap-4 px-5 py-3.5', !r.active && 'opacity-50')}>
                  <div className="w-14 shrink-0 text-[12px] text-fg-subtle">dia {r.day_of_month}</div>
                  <button type="button" disabled={!canManage} onClick={() => setEditing(r)} className="min-w-0 flex-1 text-left">
                    <p className="truncate text-[14px] hover:text-brand-300">{r.description}</p>
                    <p className="truncate text-[12px] text-fg-subtle">{[r.category, r.supplier, r.kind === 'income' ? 'Receita recorrente' : null].filter(Boolean).join(' · ')}</p>
                  </button>
                  {!r.active && <Badge>Pausado</Badge>}
                  <p className="w-28 text-right text-[14px] tabular-nums">{formatBRL(r.amount_cents)}</p>
                  {canManage && <Button size="sm" variant="ghost" onClick={() => void toggle(r)}>{r.active ? 'Pausar' : 'Retomar'}</Button>}
                </li>
              ))}
            </ul>
          )}
      </Card>
      <p className="text-[12px] text-fg-subtle">Os lançamentos são criados até o mês seguinte. Mudar o valor aqui vale para os próximos meses ainda não gerados.</p>
      {editing && <RecurringDialog initial={editing === 'new' ? null : editing} accounts={accounts}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); onChanged() }} />}
    </div>
  )
}

function RecurringDialog({ initial, accounts, onClose, onSaved }: {
  initial: FinanceRecurring | null; accounts: FinanceAccount[]; onClose: () => void; onSaved: () => void
}) {
  const { current } = useCompany()
  const [description, setDescription] = useState(initial?.description ?? '')
  const [amount, setAmount] = useState(centsToInput(initial?.amount_cents))
  const [day, setDay] = useState(String(initial?.day_of_month ?? 10))
  const [category, setCategory] = useState(initial?.category ?? '')
  const [supplier, setSupplier] = useState(initial?.supplier ?? '')
  const [payment, setPayment] = useState(initial?.payment_method ?? '')
  const [accountId, setAccountId] = useState(initial?.account_id ?? '')
  const [start, setStart] = useState((initial?.start_month ?? currentMonth()).slice(0, 7))
  const [end, setEnd] = useState(initial?.end_month?.slice(0, 7) ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!current) return
    const cents = parseMoney(amount)
    if (!cents || cents <= 0) return setError('Informe um valor maior que zero.')
    setBusy(true)
    const row = {
      company_id: current.id, kind: 'expense' as const, description: description.trim(), amount_cents: cents,
      day_of_month: Number(day), category: category.trim() || null, supplier: supplier.trim() || null,
      payment_method: payment || null, account_id: accountId || null,
      start_month: `${start}-01`, end_month: end ? `${end}-01` : null,
    }
    const { error } = initial
      ? await supabase.from('finance_recurring').update(row).eq('id', initial.id)
      : await supabase.from('finance_recurring').insert(row)
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onSaved()
  }

  async function remove() {
    if (!initial) return
    setBusy(true)
    const { error } = await supabase.from('finance_recurring').delete().eq('id', initial.id)
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onSaved()
  }

  return (
    <Modal onClose={onClose} title={initial ? 'Editar custo fixo' : 'Novo custo fixo'}
      description="Lançamentos já criados continuam no financeiro."
      footer={<>
        {initial && (confirm
          ? <Button variant="danger" className="mr-auto" loading={busy} onClick={() => void remove()}>Confirmar exclusão</Button>
          : <Button variant="ghost" className="mr-auto" onClick={() => setConfirm(true)}><Trash2 className="size-4" />Excluir</Button>)}
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="rec-form" loading={busy}>Salvar</Button>
      </>}>
      <form id="rec-form" onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={160} autoFocus placeholder="Ex.: Aluguel" />
        <div className="grid grid-cols-2 gap-4">
          <MoneyInput label="Valor mensal" value={amount} onChange={setAmount} required />
          <Select label="Dia do vencimento" value={day} onChange={(e) => setDay(e.target.value)}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Input label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} list="rec-cats" maxLength={60} />
            <datalist id="rec-cats">{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <Input label="Fornecedor" value={supplier} onChange={(e) => setSupplier(e.target.value)} maxLength={160} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Select label="Forma de pagamento" value={payment} onChange={(e) => setPayment(e.target.value)}>
            <option value="">Não informada</option>
            {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
          </Select>
          <Select label="Conta" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Sem conta</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label="Começa em" type="month" value={start} onChange={(e) => setStart(e.target.value)} required />
          <Input label="Termina em (opcional)" type="month" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </form>
    </Modal>
  )
}
