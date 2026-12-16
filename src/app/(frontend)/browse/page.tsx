import type { Metadata } from 'next'
import { Suspense } from 'react'
import Link from 'next/link'
import { getCachedPublicMarketplace } from '@/lib/kasafide-data'
import { PublicNavbar } from '@/components/kasafide/PublicNavbar'
import { BrowseCatalogClient } from '@/components/kasafide/BrowseCatalogClient'
import { PublicFooter } from '@/components/kasafide/PublicFooter'
import { GlassButton } from '@/components/kasafide/GlassButton'
import { redactListings } from '@/components/kasafide/listingPrivacy'

export const revalidate = 60

export const metadata: Metadata = {
  title: 'Browse Verified Properties – Kasafide',
  description: 'Explore ID-verified houses, apartments, condos, commercial spaces, and titled lots in Sta. Maria, Bulacan.',
}

export default async function BrowsePage() {
  const { listings, barangays } = await getCachedPublicMarketplace()

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar activePage="browse" />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-24 pb-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-widest text-[var(--primary)]">
              Sta. Maria, Bulacan
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--text)] mt-1">
              Browse Properties
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Every property below has been reviewed by a Kasafide administrator and linked to an ID-verified seller.
            </p>
          </div>
          <Link href="/module/seller/post">
            <GlassButton variant="primary" className="px-4 py-2.5 rounded-xl text-xs font-extrabold dark:!bg-[#2B2145] dark:hover:!bg-[#4E3188] dark:!text-white dark:!border dark:!border-[#8B6AD1]/40 dark:!shadow-[0_8px_24px_rgba(74,44,107,0.45)]">
              + List Your Property
            </GlassButton>
          </Link>
        </div>
        <Suspense fallback={<div className="min-h-[400px] animate-pulse rounded-2xl bg-[var(--surface)]" />}>
          <BrowseCatalogClient listings={redactListings(listings)} barangays={barangays} locationLocked />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  )
}
