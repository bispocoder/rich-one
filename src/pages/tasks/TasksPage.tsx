import { CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Plus, Settings2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { cn } from '@/components/ui/cn'
import { EmptyState } from '@/components/ui/EmptyState'
import { controlClass } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useCompany } from '@/contexts/CompanyContext'
import { personName, usePeople } from '@/hooks/usePeople'
import { currentMonth, formatShortDate, monthLong, shiftMonth, toISODate, todayISO } from '@/lib/format'
import { errorMessage, supabase } from '@/lib/supabase'
import { PRIORITY_LABEL, TASK_STATUSES, type Department, type Task, type TaskPriority, type TaskStatus } from '@/types/business'
import { DepartmentsDialog } from './DepartmentsDialog'
import { TaskDialog } from './TaskDialog'

type View = 'kanban' | 'lista' | 'calendario'
const PRIORITY_TONE: Record<TaskPriority, 'neutral' | 'warning' | 'negative'> = { low: 'neutral', medium: 'neutral', high: 'warning', urgent: 'negative' }
const PRIORITY_ORDER: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 }

export function TasksPage() {
  const { user } = useAuth()
  const { current, can } = useCompany()
  const canManage = can('tasks.manage')
  const people = usePeople()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<View>(() => (localStorage.getItem('tasks.view') as View) || 'kanban')
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [departments, setDepartments] = useState<Department[]>([])
  const [error, setError] = useState<string | null>(null)
  const [assignee, setAssignee] = useState(canManage ? '' : 'me')
  const [department, setDepartment] = useState('')
  const [showDone, setShowDone] = useState(true)
  const [editing, setEditing] = useState<Task | { status: TaskStatus; due_date?: string } | null>(null)
  const [deptOpen, setDeptOpen] = useState(false)
  const [calMonth, setCalMonth] = useState(currentMonth())
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<TaskStatus | null>(null)

  useEffect(() => { localStorage.setItem('tasks.view', view) }, [view])

  const load = useCallback(async () => {
    if (!current) return
    const [t, d] = await Promise.all([
      supabase.from('tasks').select('*').eq('company_id', current.id).order('position'),
      supabase.from('departments').select('*').eq('company_id', current.id).order('name'),
    ])
    const err = t.error ?? d.error
    setError(err ? errorMessage(err) : null)
    setTasks((t.data ?? []) as Task[])
    setDepartments((d.data ?? []) as Department[])
  }, [current])
  useEffect(() => { void load() }, [load])

  // Abrir tarefa pelo link da notificação (?t=<id>)
  const linked = params.get('t')
  useEffect(() => {
    if (!linked || !tasks) return
    const t = tasks.find((x) => x.id === linked)
    if (t) setEditing(t)
    setParams({}, { replace: true })
  }, [linked, tasks, setParams])

  const today = todayISO()
  const filtered = useMemo(() => (tasks ?? []).filter((t) =>
    (!assignee || (assignee === 'me' ? t.assignee_id === user?.id : assignee === 'none' ? !t.assignee_id : t.assignee_id === assignee)) &&
    (!department || t.department_id === department) &&
    (showDone || t.status !== 'done')), [tasks, assignee, department, showDone, user])

  async function move(id: string, status: TaskStatus) {
    const t = tasks?.find((x) => x.id === id)
    if (!t || t.status === status) return
    if (!canManage && t.assignee_id !== user?.id) return setError('Você só pode mover as tarefas atribuídas a você.')
    const position = Date.now() / 1000
    setTasks((prev) => prev?.map((x) => (x.id === id ? { ...x, status, position } : x)) ?? null)
    const { error } = await supabase.from('tasks').update({ status, position }).eq('id', id)
    if (error) { setError(errorMessage(error)); void load() }
  }

  function onDrop(e: DragEvent, status: TaskStatus) {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain') || dragId
    setOver(null); setDragId(null)
    if (id) void move(id, status)
  }

  const productivity = useMemo(() => {
    if (!tasks) return []
    const m0 = `${currentMonth()}-01`
    const map = new Map<string, { open: number; overdue: number; done: number }>()
    for (const t of tasks) {
      const k = t.assignee_id ?? 'none'
      const r = map.get(k) ?? { open: 0, overdue: 0, done: 0 }
      if (t.status === 'done') { if (t.completed_at && t.completed_at.slice(0, 10) >= m0) r.done++ }
      else { r.open++; if (t.due_date && t.due_date < today) r.overdue++ }
      map.set(k, r)
    }
    return [...map.entries()].filter(([, r]) => r.open + r.done > 0)
      .map(([id, r]) => ({ id, name: id === 'none' ? 'Sem responsável' : personName(people, id), ...r }))
      .sort((a, b) => b.done - a.done || b.open - a.open)
  }, [tasks, people, today])

  if (!current) return null
  const deptName = (id: string | null) => departments.find((d) => d.id === id)?.name

  function TaskCard({ t }: { t: Task }) {
    const overdue = t.status !== 'done' && t.due_date && t.due_date < today
    const name = personName(people, t.assignee_id)
    const movable = canManage || t.assignee_id === user?.id
    return (
      <article draggable={movable}
        onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.id); setDragId(t.id) }}
        onDragEnd={() => { setDragId(null); setOver(null) }}
        onClick={() => setEditing(t)}
        className={cn('cursor-pointer rounded-xl border border-line bg-surface-2 p-3 transition-[border-color,opacity] duration-200 hover:border-line-strong',
          dragId === t.id && 'opacity-40')}>
        <p className={cn('text-[13px] leading-snug', t.status === 'done' && 'text-fg-muted line-through decoration-fg-subtle')}>{t.title}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {(t.priority === 'high' || t.priority === 'urgent') && <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>}
          {t.due_date && <span className={cn('text-[11px] tabular-nums', overdue ? 'text-negative' : 'text-fg-subtle')}>{formatShortDate(t.due_date)}</span>}
          {deptName(t.department_id) && <span className="text-[11px] text-fg-subtle">· {deptName(t.department_id)}</span>}
          {name && <Avatar name={name} path={people.find((p) => p.user_id === t.assignee_id)?.avatar_path} className="ml-auto size-5 text-[9px]" />}
        </div>
      </article>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Tarefas" description="Organize o trabalho da equipe por responsável, prazo e prioridade."
        action={canManage && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setDeptOpen(true)}><Settings2 className="size-4" />Departamentos</Button>
            <Button onClick={() => setEditing({ status: 'todo' })}><Plus className="size-4" />Nova tarefa</Button>
          </div>
        )} />

      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={view} onChange={setView} items={[
          { value: 'kanban', label: 'Quadro' }, { value: 'lista', label: 'Lista' }, { value: 'calendario', label: 'Calendário' },
        ]} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select aria-label="Responsável" value={assignee} onChange={(e) => setAssignee(e.target.value)} className={cn(controlClass, 'h-9 w-auto! [&>option]:bg-surface-2')}>
            <option value="">Todos</option>
            <option value="me">Minhas tarefas</option>
            <option value="none">Sem responsável</option>
            {people.filter((p) => p.user_id !== user?.id).map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name || 'Membro'}</option>)}
          </select>
          {departments.length > 0 && (
            <select aria-label="Departamento" value={department} onChange={(e) => setDepartment(e.target.value)} className={cn(controlClass, 'h-9 w-auto! [&>option]:bg-surface-2')}>
              <option value="">Todos os departamentos</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          )}
          <label className="flex items-center gap-2 px-2 text-[13px] text-fg-muted">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} className="accent-brand-500" />Concluídas
          </label>
        </div>
      </div>

      {tasks === null ? <p className="py-10 text-center text-[13px] text-fg-subtle">Carregando…</p> : (
        <>
          {view === 'kanban' && (
            <div key="k" className="grid gap-3 animate-page-in sm:grid-cols-2 xl:grid-cols-4">
              {TASK_STATUSES.filter((s) => showDone || s.id !== 'done').map((s) => {
                const items = filtered.filter((t) => t.status === s.id)
                return (
                  <section key={s.id} aria-label={s.label}
                    onDragOver={(e) => { e.preventDefault(); setOver(s.id) }}
                    onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
                    onDrop={(e) => onDrop(e, s.id)}
                    className={cn('flex flex-col rounded-card border border-line bg-white/[0.015] transition-colors', over === s.id && 'border-brand-400/50 bg-brand-500/[0.04]')}>
                    <h3 className="px-4 pb-2 pt-3.5 text-[13px]">{s.label} <span className="ml-1 tabular-nums text-fg-subtle">{items.length}</span></h3>
                    <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">
                      {items.map((t) => <TaskCard key={t.id} t={t} />)}
                      {canManage && s.id !== 'done' && (
                        <button type="button" onClick={() => setEditing({ status: s.id })}
                          className="rounded-xl py-2 text-[12px] text-fg-subtle transition-colors hover:bg-white/[0.03] hover:text-fg">+ adicionar</button>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          )}

          {view === 'lista' && (
            <Card key="l" className="animate-page-in">
              {filtered.length === 0 ? (
                <EmptyState icon={CheckSquare} title="Nenhuma tarefa">{canManage && 'Crie a primeira tarefa da equipe.'}</EmptyState>
              ) : (
                <ul className="divide-y divide-line">
                  {[...filtered].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done')
                    || (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]).map((t) => {
                    const overdue = t.status !== 'done' && t.due_date && t.due_date < today
                    const done = t.status === 'done'
                    const canToggle = canManage || t.assignee_id === user?.id
                    return (
                      <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                        <button type="button" disabled={!canToggle} aria-label={done ? 'Reabrir' : 'Concluir'}
                          onClick={() => void move(t.id, done ? 'todo' : 'done')}
                          className={cn('grid size-4.5 shrink-0 place-items-center rounded-full border transition-colors',
                            done ? 'border-transparent bg-positive/20 text-positive' : 'border-line-strong hover:border-positive')}>
                          {done && <span className="size-1.5 rounded-full bg-positive" />}
                        </button>
                        <button type="button" onClick={() => setEditing(t)} className="min-w-0 flex-1 text-left">
                          <p className={cn('truncate text-[14px]', done && 'text-fg-muted line-through decoration-fg-subtle')}>{t.title}</p>
                          <p className="truncate text-[12px] text-fg-subtle">
                            {[TASK_STATUSES.find((s) => s.id === t.status)?.label, deptName(t.department_id), personName(people, t.assignee_id)].filter(Boolean).join(' · ')}
                          </p>
                        </button>
                        {(t.priority === 'high' || t.priority === 'urgent') && <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>}
                        <span className={cn('w-16 text-right text-[12px] tabular-nums', overdue ? 'text-negative' : 'text-fg-subtle')}>{formatShortDate(t.due_date)}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          )}

          {view === 'calendario' && (
            <Calendar key="c" month={calMonth} onMonth={setCalMonth} tasks={filtered} today={today}
              onOpen={setEditing} onNew={canManage ? (d) => setEditing({ status: 'todo', due_date: d }) : undefined} />
          )}
        </>
      )}

      {canManage && productivity.length > 0 && (
        <Card>
          <CardHeader title="Produtividade" description="Tarefas concluídas neste mês e pendências por pessoa." />
          <div className="overflow-x-auto px-2 pb-3">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[12px] text-fg-subtle">
                <th className="px-4 py-2 font-normal">Pessoa</th><th className="px-4 py-2 text-right font-normal">Concluídas no mês</th>
                <th className="px-4 py-2 text-right font-normal">Em aberto</th><th className="px-4 py-2 text-right font-normal">Atrasadas</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {productivity.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5">{p.name}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{p.done}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-fg-muted">{p.open}</td>
                    <td className={cn('px-4 py-2.5 text-right tabular-nums', p.overdue ? 'text-negative' : 'text-fg-subtle')}>{p.overdue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editing && (
        <TaskDialog initial={'id' in editing ? editing : null} defaults={'id' in editing ? undefined : editing}
          people={people} departments={departments}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load() }} />
      )}
      {deptOpen && <DepartmentsDialog departments={departments} onClose={() => setDeptOpen(false)} onChanged={load} />}
    </div>
  )
}

function Calendar({ month, onMonth, tasks, today, onOpen, onNew }: {
  month: string; onMonth: (m: string) => void; tasks: Task[]; today: string
  onOpen: (t: Task) => void; onNew?: (date: string) => void
}) {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const start = new Date(y, m - 1, 1 - first.getDay())
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  const byDate = new Map<string, Task[]>()
  for (const t of tasks) if (t.due_date) byDate.set(t.due_date, [...(byDate.get(t.due_date) ?? []), t])
  const noDate = tasks.filter((t) => !t.due_date && t.status !== 'done').length

  return (
    <Card className="animate-page-in p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-2">
        <CalendarDays className="size-4 text-fg-subtle" />
        <p className="min-w-40 text-[15px]">{monthLong(month)}</p>
        <Button variant="ghost" size="sm" aria-label="Mês anterior" onClick={() => onMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></Button>
        <Button variant="ghost" size="sm" aria-label="Próximo mês" onClick={() => onMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></Button>
        {noDate > 0 && <span className="ml-auto text-[12px] text-fg-subtle">{noDate} sem prazo</span>}
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line text-[12px]">
        {['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((d) => <div key={d} className="bg-surface px-2 py-1.5 text-fg-subtle">{d}</div>)}
        {days.map((d) => {
          const iso = toISODate(d)
          const inMonth = d.getMonth() === m - 1
          const items = byDate.get(iso) ?? []
          return (
            <div key={iso} onDoubleClick={() => onNew?.(iso)}
              className={cn('min-h-24 bg-surface p-1.5', !inMonth && 'bg-base/60')}>
              <p className={cn('mb-1 grid size-6 place-items-center rounded-full tabular-nums',
                iso === today ? 'bg-brand-500 text-white' : inMonth ? 'text-fg-muted' : 'text-fg-subtle/50')}>{d.getDate()}</p>
              <div className="space-y-1">
                {items.slice(0, 3).map((t) => (
                  <button key={t.id} type="button" onClick={() => onOpen(t)}
                    className={cn('block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] transition-colors',
                      t.status === 'done' ? 'bg-white/[0.03] text-fg-subtle line-through' : t.due_date! < today ? 'bg-negative/10 text-negative' : 'bg-white/[0.06] text-fg hover:bg-white/[0.1]')}>
                    {t.title}
                  </button>
                ))}
                {items.length > 3 && <p className="px-1.5 text-[11px] text-fg-subtle">+{items.length - 3}</p>}
              </div>
            </div>
          )
        })}
      </div>
      {onNew && <p className="mt-3 text-[12px] text-fg-subtle">Clique duas vezes num dia para criar uma tarefa com esse prazo.</p>}
    </Card>
  )
}
