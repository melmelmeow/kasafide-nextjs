import { Lock } from 'lucide-react'

/**
 * Stand-in for a listing's barangay for viewers who are not verified. The blurred text is a fixed
 * placeholder, never the real barangay, so it cannot be read from the page source either.
 */
export function LockedLocation({ city = 'Sta. Maria', className = '' }: { city?: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 ${className}`}
      title="Verify your account to see the barangay"
    >
      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span aria-hidden="true" className="select-none blur-[3.5px]">
        Brgy. Xxxxxxxx
      </span>
      <span>, {city}</span>
      <span className="sr-only">Barangay hidden. Verify your account to see it.</span>
    </span>
  )
}
