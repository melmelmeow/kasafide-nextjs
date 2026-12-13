export function DesktopOnlyGate({
  children,
  portalLabel = 'Super Admin Console',
}: {
  children: React.ReactNode
  portalLabel?: string
}) {
  // Mobile admin enabled: render workspace at all widths (previously blocked <1024px).
  void portalLabel
  return <>{children}</>
}
