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
          'bg-[var(--primary)] text-white dark:text-[#2B1B3D] font-semibold',
          'border border-white/25 dark:border-white/30',
          'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.45),0_8px_22px_-6px_rgb(var(--primary-rgb)/0.55)]',
          'hover:opacity-90',
        ].join(' ')
      : [
          'bg-white/55 dark:bg-white/[0.07] backdrop-blur-xl backdrop-saturate-150 text-[var(--text)] font-medium',
          'border border-[var(--k-plum)]/20 dark:border-white/15',
          'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.5),0_4px_16px_-4px_rgb(var(--primary-rgb)/0.16)]',
          'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14),0_8px_24px_-8px_rgba(0,0,0,0.45)]',
          'hover:bg-[rgb(var(--primary-rgb)/0.18)] hover:border-[rgb(var(--primary-rgb)/0.38)]',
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
        'active:translate-y-0',
        'disabled:opacity-60 disabled:pointer-events-none',
        'transition-[background-color,border-color,opacity] duration-150 ease-out',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]',
        'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        className,
      ].join(' ')}
      {...props}
    >
      <span className="relative inline-flex items-center justify-center gap-2.5">{children}</span>
    </button>
  )
}