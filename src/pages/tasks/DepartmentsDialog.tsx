import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { cn } from '@/components/ui/cn'
import { controlClass } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useCompany } from '@/contexts/CompanyContext'
import { errorMessage, supabase } from '@/lib/supabase'
import type { Department } from '@/types/business'

export function DepartmentsDialog({ departments, onClose, onChanged }: { departments: Department[]; onClose: () => void; onChanged: () => void }) {
  const { current } = useCompany()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!current || !name.trim()) return
    const { error } = await supabase.from('departments').insert({ company_id: current.id, name: name.trim() })
    if (error) return setError(error.code === '23505' ? 'Já existe um departamento com esse nome.' : errorMessage(error))
    setName('')
    setError(null)
    onChanged()
  }

  async function remove(d: Department) {
    const { error } = await supabase.from('departments').delete().eq('id', d.id)
    if (error) return setError(errorMessage(error))
    onChanged()
  }

  return (
    <Modal onClose={onClose} title="Departamentos" description="Agrupe as tarefas por área. Apagar um departamento não apaga as tarefas.">
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      <form onSubmit={add} className="mb-4 flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: Comercial, Operação"
          aria-label="Nome do departamento" className={cn(controlClass, 'h-10 flex-1')} autoFocus />
        <Button type="submit" disabled={!name.trim()}>Adicionar</Button>
      </form>
      {departments.length === 0 ? <p className="text-[13px] text-fg-subtle">Nenhum departamento ainda.</p> : (
        <ul className="divide-y divide-line">
          {departments.map((d) => (
            <li key={d.id} className="flex items-center justify-between py-2.5 text-[14px]">
              {d.name}
              <button type="button" onClick={() => void remove(d)} aria-label={`Apagar ${d.name}`} className="text-fg-subtle hover:text-negative">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
