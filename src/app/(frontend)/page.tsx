import { getCachedPublicMarketplace } from '@/lib/kasafide-data'
import { PublicNavbar } from '@/components/kasafide/PublicNavbar'
import { LandingSections } from '@/components/kasafide/landing/LandingSections'
import { redactListings } from '@/components/kasafide/listingPrivacy'

export const revalidate = 60

export default async function HomePage() {
  const { listings, barangays, stats } = await getCachedPublicMarketplace()

  return (
    <div className="min-h-screen flex flex-col">
      <PublicNavbar activePage="home" />
      <main className="flex-1">
        <LandingSections listings={redactListings(listings)} barangays={barangays} stats={stats} />
      </main>
    </div>
  )
}
