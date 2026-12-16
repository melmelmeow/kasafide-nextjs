import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCachedListingDetail, getCachedPublicMarketplace } from '@/lib/kasafide-data'
import { PublicNavbar } from '@/components/kasafide/PublicNavbar'
import { ListingDetailClient } from '@/components/kasafide/ListingDetailClient'
import { PublicFooter } from '@/components/kasafide/PublicFooter'
import { redactListing, viewerCanSeeOwnerDetails } from '@/components/kasafide/listingPrivacy'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  let data = await getCachedListingDetail(slug)
  if (!data && /^[0-9a-f-]{36}$/i.test(slug)) {
    const { getPayloadClient } = await import('@/lib/payload')
    const payload = await getPayloadClient()
    const doc = await payload.findByID({ collection: 'listings', id: slug, depth: 2 }).catch(() => null)
    if (doc && doc.slug) {
      data = await getCachedListingDetail(doc.slug)
    }
  }
  if (!data) return { title: 'Property Not Found – Kasafide' }
  return {
    title: `${data.listing.title} – Kasafide`,
    description: `${data.listing.priceFormatted}${data.listing.periodLabel} in Brgy. ${data.listing.barangayName}, Sta. Maria, Bulacan.`,
  }
}

export default async function PublicListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  let data = await getCachedListingDetail(slug)
  if (!data && /^[0-9a-f-]{36}$/i.test(slug)) {
    const { getPayloadClient } = await import('@/lib/payload')
    const payload = await getPayloadClient()
    const doc = await payload.findByID({ collection: 'listings', id: slug, depth: 2 }).catch(() => null)
    if (doc && doc.slug) {
      data = await getCachedListingDetail(doc.slug)
    }
  }
  if (!data) notFound()

  // Owner privacy: visitors and members who are not yet verified get a redacted copy, so the
  // owner's name, street address and exact location never reach their browser.
  const showOwnerDetails = await viewerCanSeeOwnerDetails()
  const listing = showOwnerDetails ? data.listing : redactListing(data.listing)

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar activePage="browse" />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-24 pb-12">
        <div className="mb-5">
          <Link
            href="/browse"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--primary)]"
          >
            &larr; Back to Browse Properties
          </Link>
        </div>
        <ListingDetailClient listing={listing} ownerDetailsHidden={!showOwnerDetails} />
      </main>
      <PublicFooter />
    </div>
  )
}
