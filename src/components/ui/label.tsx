'use client'

import * as React from 'react'

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {}

const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className = '', ...props }, ref) => {
    return (
      <label
        ref={ref}
        className={[
          'text-xs font-bold leading-none text-[var(--text)] select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
          className,
        ].join(' ')}
        {...props}
      />
    )
  }
)
Label.displayName = 'Label'

export { Label }