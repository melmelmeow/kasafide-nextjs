'use client'

import { useState, type ButtonHTMLAttributes, type PointerEvent } from 'react'

export interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary'
}

export function GlassButton({
  variant = 'primary',
  className = '',
  children,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  ...props
}: GlassButtonProps) {
  const [hover, setHover] = useState(false)
  const [pressed, setPressed] = useState(false)

  const variantClasses =
    variant === 'primary'
      ? [
          'bg-[var(--primary)] text-white dark:text-[#1E1230] font-semibold',
          'border border-white/25 dark:border-white/30',
          'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.45),0_8px_22px_-6px_rgb(var(--primary-rgb)/0.55)]',
          'hover:-translate-y-px hover:brightness-105 hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.55),0_12px_26px_-6px_rgb(var(--primary-rgb)/0.68)]',
          'data-[hover=true]:-translate-y-px data-[hover=true]:brightness-105',
        ].join(' ')
      : [
          'bg-white/55 dark:bg-white/[0.07] backdrop-blur-xl backdrop-saturate-150 text-[var(--text)] font-medium',
          'border border-[var(--k-plum)]/20 dark:border-white/15',
          'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.5),0_4px_16px_-4px_rgb(var(--primary-rgb)/0.16)]',
          'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14),0_8px_24px_-8px_rgba(0,0,0,0.45)]',
          'hover:-translate-y-px hover:bg-[rgb(var(--primary-rgb)/0.18)] hover:border-[rgb(var(--primary-rgb)/0.38)]',
          'data-[hover=true]:-translate-y-px data-[hover=true]:bg-[rgb(var(--primary-rgb)/0.18)]',
        ].join(' ')

  return (
    <button
      data-hover={hover}
      data-press={pressed}
      onPointerEnter={(e: PointerEvent<HTMLButtonElement>) => {
        setHover(true)
        onPointerEnter?.(e)
      }}
      onPointerLeave={(e: PointerEvent<HTMLButtonElement>) => {
        setHover(false)
        setPressed(false)
        onPointerLeave?.(e)
      }}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        setPressed(true)
        onPointerDown?.(e)
      }}
      onPointerUp={(e: PointerEvent<HTMLButtonElement>) => {
        setPressed(false)
        onPointerUp?.(e)
      }}
      onPointerCancel={(e: PointerEvent<HTMLButtonElement>) => {
        setPressed(false)
        onPointerCancel?.(e)
      }}
      className={[
        'ns-bg-btn group relative inline-flex items-center justify-center overflow-hidden rounded-xl px-5 py-2.5 text-sm',
        variantClasses,
        'active:translate-y-0 active:scale-[0.96]',
        'data-[press=true]:translate-y-0 data-[press=true]:scale-[0.96]',
        'disabled:opacity-60 disabled:pointer-events-none',
        'transition-[transform,background-color,border-color,box-shadow,filter] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]',
        'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        className,
      ].join(' ')}
      {...props}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 rotate-12 bg-white/25 blur-sm transition-transform duration-700 ease-out group-hover:translate-x-[500%] group-data-[hover=true]:translate-x-[500%] motion-reduce:hidden"
      />
      <span className="relative inline-flex items-center justify-center gap-2.5">{children}</span>
    </button>
  )
}