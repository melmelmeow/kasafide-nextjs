import * as React from 'react'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = '', type, ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={[
          'flex h-11 sm:h-10 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-base sm:text-sm text-[var(--text)]',
          'placeholder:text-[var(--text-muted)] shadow-2xs transition-[color,border-color,box-shadow] duration-150 outline-none',
          'hover:border-[var(--primary)]/50',
          'focus-visible:border-[var(--primary)] focus-visible:ring-[3px] focus-visible:ring-[var(--primary)]/25 focus-visible:shadow-[0_0_16px_-2px_color-mix(in_srgb,var(--primary)_32%,transparent)]',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        ].join(' ')}
        {...props}
      />
    )
  }
)
Input.displayName = 'Input'

export { Input }