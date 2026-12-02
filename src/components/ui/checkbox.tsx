'use client'

import * as React from 'react'
import { Check } from 'lucide-react'

export interface CheckboxProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
}

export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ className = '', checked, defaultChecked = false, onCheckedChange, disabled, ...props }, ref) => {
    const [internalChecked, setInternalChecked] = React.useState(defaultChecked)
    const isControlled = checked !== undefined
    const isChecked = isControlled ? checked : internalChecked

    const toggle = () => {
      if (disabled) return
      const next = !isChecked
      if (!isControlled) setInternalChecked(next)
      onCheckedChange?.(next)
    }

    return (
      <button
        ref={ref}
        type="button"
        role="checkbox"
        aria-checked={isChecked}
        disabled={disabled}
        onClick={toggle}
        className={[
          'peer inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--surface)]',
          'disabled:cursor-not-allowed disabled:opacity-50',
          isChecked
            ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
            : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--primary)]/60',
          className,
        ].join(' ')}
        {...props}
      >
        {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
      </button>
    )
  }
)
Checkbox.displayName = 'Checkbox'