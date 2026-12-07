import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; type?: string; [key: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const category = params.category || params.type
  if (category) {
    redirect(`/browse?type=${encodeURIComponent(String(category))}`)
  }
  redirect('/browse')
}
