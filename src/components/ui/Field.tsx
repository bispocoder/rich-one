import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cn } from './cn'

export const controlClass =
  'w-full rounded-xl border border-line bg-white/[0.02] px-3.5 text-sm text-fg placeholder:text-fg-subtle ' +
  'transition-[border-color,background-color] duration-200 hover:border-line-strong ' +
  'focus:border-brand-400/60 focus:bg-white/[0.03] focus:outline-none ' +
  'disabled:cursor-not-allowed disabled:opacity-50'

interface FieldProps {
  label: string
  hint?: ReactNode
  error?: string | null
}

function Help({ hint, error }: { hint?: ReactNode; error?: string | null }) {
  if (error) return <p className="text-xs text-negative animate-fade">{error}</p>
  if (hint) return <p className="text-xs text-fg-subtle">{hint}</p>
  return null
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldProps>(
  function Input({ label, hint, error, className, id, ...rest }, ref) {
    const auto = useId()
    const inputId = id ?? auto
    return (
      <div className="space-y-2">
        <label htmlFor={inputId} className="block text-[13px] text-fg-muted">{label}</label>
        <input ref={ref} id={inputId} aria-invalid={Boolean(error)}
          className={cn(controlClass, 'h-11', error && 'border-negative/50', className)} {...rest} />
        <Help hint={hint} error={error} />
      </div>
    )
  },
)

export function Select({ label, hint, error, className, id, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & FieldProps) {
  const auto = useId()
  const selectId = id ?? auto
  return (
    <div className="space-y-2">
      <label htmlFor={selectId} className="block text-[13px] text-fg-muted">{label}</label>
      <select id={selectId} className={cn(controlClass, 'h-11 [&>option]:bg-surface-2', className)} {...rest}>{children}</select>
      <Help hint={hint} error={error} />
    </div>
  )
}
