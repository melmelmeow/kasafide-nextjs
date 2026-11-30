import { DesktopOnlyGate } from '@/components/kasafide/DesktopOnlyGate'

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return <DesktopOnlyGate portalLabel="Super Admin Console">{children}</DesktopOnlyGate>
}
