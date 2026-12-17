import type { ButtonHTMLAttributes } from 'react'
import { Spinner } from './Spinner'
import { cn } from './cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

const variants: Record<Variant, string> = {
  primary: 'bg-brand-500 text-white hover:bg-brand-400',
  secondary: 'bg-transparent text-fg border border-line-strong hover:bg-white/[0.04]',
  ghost: 'text-fg-muted hover:text-fg hover:bg-white/[0.04]',
  danger: 'text-negative border border-negative/25 hover:bg-negative/10',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3.5 text-[13px] gap-1.5',
  md: 'h-10 px-5 text-sm gap-2',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export function Button({ variant = 'primary', size = 'md', loading, disabled, className, children, ...rest }: Props) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center rounded-full font-medium',
        'transition-[background-color,color,transform,opacity] duration-200 active:scale-[0.97]',
        'disabled:pointer-events-none disabled:opacity-40',
        variants[variant], sizes[size], className,
      )}
    >
      {loading && <Spinner className="size-3.5" />}
      {children}
    </button>
  )
}
