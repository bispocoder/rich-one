import { Landmark, Plus } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input, MoneyInput } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useCompany } from '@/contexts/CompanyContext'
import { centsToInput, parseMoney } from '@/lib/format'
import { formatBRL } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import type { FinanceAccount } from '@/types/business'

export function AccountsTab({ accounts, canManage, onChanged }: { accounts: FinanceAccount[]; canManage: boolean; onChanged: () => void }) {
  const { current } = useCompany()
  const [moves, setMoves] = useState<Record<string, number>>({})
  const [editing, setEditing] = useState<FinanceAccount | 'new' | null>(null)

  const load = useCallback(async () => {
    if (!current) return
    const { data } = await supabase.from('finance_entries').select('account_id, kind, amount_cents')
      .eq('company_id', current.id).eq('status', 'paid')
    const m: Record<string, number> = {}
    for (const r of (data ?? []) as { account_id: string | null; kind: string; amount_cents: number }[]) {
      const k = r.account_id ?? 'none'
      m[k] = (m[k] ?? 0) + (r.kind === 'income' ? r.amount_cents : -r.amount_cents)
    }
    setMoves(m)
  }, [current])
  useEffect(() => { void load() }, [load, accounts])

  const total = accounts.reduce((a, acc) => a + acc.opening_balance_cents + (moves[acc.id] ?? 0), 0) + (moves.none ?? 0)

  return (
    <div key="c" className="space-y-4 animate-page-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-fg-muted">Saldo calculado total</p>
          <p className="mt-1 text-[28px] font-light tabular-nums tracking-[-0.02em]">{formatBRL(total)}</p>
        </div>
        {canManage && <Button onClick={() => setEditing('new')}><Plus className="size-4" />Nova conta</Button>}
      </div>
      <Card>
        {accounts.length === 0 && !moves.none ? (
          <EmptyState icon={Landmark} title="Nenhuma conta cadastrada">
            Cadastre suas contas bancárias e o caixa com o saldo de hoje. O sistema soma o que for recebido e pago.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {accounts.map((a) => (
              <li key={a.id} className="flex items-center gap-4 px-5 py-4">
                <button type="button" disabled={!canManage} onClick={() => setEditing(a)} className="min-w-0 flex-1 text-left">
                  <p className="text-[14px] hover:text-brand-300">{a.name}</p>
                  <p className="text-[12px] text-fg-subtle">saldo inicial {formatBRL(a.opening_balance_cents)} · movimentado {formatBRL(moves[a.id] ?? 0)}</p>
                </button>
                <p className="text-[16px] tabular-nums">{formatBRL(a.opening_balance_cents + (moves[a.id] ?? 0))}</p>
              </li>
            ))}
            {moves.none != null && (
              <li className="flex items-center gap-4 px-5 py-4">
                <div className="flex-1"><p className="text-[14px] text-fg-muted">Lançamentos sem conta</p></div>
                <p className="text-[16px] tabular-nums text-fg-muted">{formatBRL(moves.none)}</p>
              </li>
            )}
          </ul>
        )}
      </Card>
      <p className="text-[12px] text-fg-subtle">
        Este saldo vem dos lançamentos marcados como pagos ou recebidos. Ele não é ligado ao banco: confira com o extrato.
      </p>
      {editing && <AccountDialog initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); onChanged() }} />}
    </div>
  )
}

function AccountDialog({ initial, onClose, onSaved }: { initial: FinanceAccount | null; onClose: () => void; onSaved: () => void }) {
  const { current } = useCompany()
  const [name, setName] = useState(initial?.name ?? '')
  const [opening, setOpening] = useState(centsToInput(initial?.opening_balance_cents ?? 0))
  const [negative, setNegative] = useState((initial?.opening_balance_cents ?? 0) < 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!current) return
    const cents = Math.abs(parseMoney(opening.replace('-', '')) ?? 0) * (negative ? -1 : 1)
    setBusy(true)
    const row = { company_id: current.id, name: name.trim(), opening_balance_cents: cents }
    const { error } = initial
      ? await supabase.from('finance_accounts').update(row).eq('id', initial.id)
      : await supabase.from('finance_accounts').insert(row)
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onSaved()
  }

  return (
    <Modal onClose={onClose} title={initial ? 'Editar conta' : 'Nova conta'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" form="acc-form" loading={busy}>Salvar</Button></>}>
      <form id="acc-form" onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoFocus placeholder="Ex.: Banco, Caixa da loja" />
        <MoneyInput label="Saldo inicial" value={opening} onChange={setOpening} hint="O saldo da conta no dia em que você começou a usar o RICH ONE." />
        <label className="flex items-center gap-2 text-[13px] text-fg-muted">
          <input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} className="accent-brand-500" />
          Saldo inicial negativo
        </label>
      </form>
    </Modal>
  )
}
