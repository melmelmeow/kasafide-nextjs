import { ComplaintsPage } from '@/components/kasafide/ComplaintsPage'

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ with?: string }> }) {
  const { with: preselect } = await searchParams
  return <ComplaintsPage preselect={preselect} />
}
