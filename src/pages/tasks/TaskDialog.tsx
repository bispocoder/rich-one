import { Send, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { cn } from '@/components/ui/cn'
import { controlClass, Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import { personName, type Person } from '@/hooks/usePeople'
import { formatDateTime } from '@/lib/labels'
import { errorMessage, supabase } from '@/lib/supabase'
import {
  PRIORITY_LABEL, TASK_STATUSES, type Department, type Task, type TaskComment, type TaskPriority, type TaskStatus,
} from '@/types/business'

export function TaskDialog({ initial, defaults, people, departments, onClose, onSaved }: {
  initial: Task | null
  defaults?: { status: TaskStatus; due_date?: string }
  people: Person[]
  departments: Department[]
  onClose: () => void
  onSaved: () => void
}) {
  const { user } = useAuth()
  const { current, can } = useCompany()
  const canManage = can('tasks.manage')
  const isMine = initial?.assignee_id === user?.id
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? defaults?.status ?? 'todo')
  const [priority, setPriority] = useState<TaskPriority>(initial?.priority ?? 'medium')
  const [dueDate, setDueDate] = useState(initial?.due_date ?? defaults?.due_date ?? '')
  const [assigneeId, setAssigneeId] = useState(initial?.assignee_id ?? '')
  const [departmentId, setDepartmentId] = useState(initial?.department_id ?? '')
  const [comments, setComments] = useState<TaskComment[]>([])
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)

  const loadComments = useCallback(async () => {
    if (!initial) return
    const { data } = await supabase.from('task_comments').select('*').eq('task_id', initial.id).order('created_at')
    setComments((data ?? []) as TaskComment[])
  }, [initial])
  useEffect(() => { void loadComments() }, [loadComments])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!current) return
    setBusy(true)
    setError(null)
    let res
    if (canManage) {
      const row = {
        company_id: current.id, title: title.trim(), description: description.trim() || null, status, priority,
        due_date: dueDate || null, assignee_id: assigneeId || null, department_id: departmentId || null,
      }
      res = initial ? await supabase.from('tasks').update(row).eq('id', initial.id) : await supabase.from('tasks').insert(row)
    } else if (initial) {
      res = await supabase.from('tasks').update({ status }).eq('id', initial.id)
    }
    setBusy(false)
    if (res?.error) return setError(errorMessage(res.error))
    onSaved()
  }

  async function sendComment(e: FormEvent) {
    e.preventDefault()
    if (!current || !initial || !comment.trim()) return
    const { error } = await supabase.from('task_comments').insert({ company_id: current.id, task_id: initial.id, body: comment.trim(), author_id: user?.id })
    if (error) return setError(errorMessage(error))
    setComment('')
    void loadComments()
  }

  async function removeComment(c: TaskComment) {
    const { error } = await supabase.from('task_comments').delete().eq('id', c.id)
    if (error) return setError(errorMessage(error))
    setComments((prev) => prev.filter((x) => x.id !== c.id))
  }

  async function remove() {
    if (!initial) return
    setBusy(true)
    const { error } = await supabase.from('tasks').delete().eq('id', initial.id)
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onSaved()
  }

  const readOnly = !canManage
  const canSave = canManage || isMine

  return (
    <Modal wide onClose={onClose} title={initial ? (readOnly ? initial.title : 'Editar tarefa') : 'Nova tarefa'}
      description={initial?.created_by && `Criada por ${personName(people, initial.created_by)} em ${formatDateTime(initial.created_at)}`}
      footer={<>
        {initial && canManage && (confirm
          ? <Button variant="danger" className="mr-auto" loading={busy} onClick={() => void remove()}>Confirmar exclusão</Button>
          : <Button variant="ghost" className="mr-auto" onClick={() => setConfirm(true)}><Trash2 className="size-4" />Excluir</Button>)}
        <Button variant="ghost" onClick={onClose}>{canSave ? 'Cancelar' : 'Fechar'}</Button>
        {canSave && <Button type="submit" form="task-form" loading={busy}>Salvar</Button>}
      </>}>
      <form id="task-form" onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        {readOnly ? (
          initial?.description && <p className="whitespace-pre-wrap text-[14px] text-fg-muted">{initial.description}</p>
        ) : (
          <>
            <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus={!initial} />
            <Textarea label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} rows={3} />
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} disabled={!canSave}>
            {TASK_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
          <Select label="Prioridade" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} disabled={readOnly}>
            {(Object.keys(PRIORITY_LABEL) as TaskPriority[]).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </Select>
          <Input label="Prazo" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} disabled={readOnly} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Responsável" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} disabled={readOnly}
            hint={!readOnly && assigneeId && assigneeId !== user?.id ? 'A pessoa recebe uma notificação.' : undefined}>
            <option value="">Sem responsável</option>
            {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name || 'Membro'}</option>)}
          </Select>
          <Select label="Departamento" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} disabled={readOnly}>
            <option value="">Nenhum</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </div>
      </form>

      {initial && (
        <div className="mt-6 border-t border-line pt-5">
          <p className="mb-3 text-[13px] text-fg-muted">Comentários</p>
          {comments.length === 0 && <p className="mb-3 text-[13px] text-fg-subtle">Nenhum comentário.</p>}
          <ul className="mb-3 space-y-3">
            {comments.map((c) => (
              <li key={c.id} className="group flex gap-2.5">
                <Avatar name={personName(people, c.author_id)} path={people.find((p) => p.user_id === c.author_id)?.avatar_path} className="size-6 text-[9px]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] text-fg-subtle"><span className="text-fg-muted">{personName(people, c.author_id) || 'Ex-membro'}</span> · {formatDateTime(c.created_at)}</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[13px]">{c.body}</p>
                </div>
                {(c.author_id === user?.id || canManage) && (
                  <button type="button" onClick={() => void removeComment(c)} aria-label="Apagar comentário"
                    className="self-start text-fg-subtle opacity-0 transition-opacity hover:text-negative group-hover:opacity-100"><Trash2 className="size-3.5" /></button>
                )}
              </li>
            ))}
          </ul>
          <form onSubmit={sendComment} className="flex gap-2">
            <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={3000} placeholder="Escreva um comentário"
              aria-label="Novo comentário" className={cn(controlClass, 'h-10 flex-1')} />
            <Button type="submit" variant="secondary" aria-label="Enviar comentário" disabled={!comment.trim()}><Send className="size-4" /></Button>
          </form>
        </div>
      )}
    </Modal>
  )
}
