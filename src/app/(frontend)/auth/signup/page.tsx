import type { Metadata } from 'next'
import { Suspense } from 'react'
import { SignUpClient } from '@/components/kasafide/SignUpClient'

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>
}): Promise<Metadata> {
  const { role } = await searchParams
  if (role === 'seller') {
    return {
      title: 'Become a Verified Seller – Kasafide',
      description: 'Create a seller account on Kasafide to list ID-verified properties in Sta. Maria, Bulacan.',
    }
  }
  if (role === 'buyer') {
    return {
      title: 'Create a Buyer Account – Kasafide',
      description: 'Sign up as a buyer or renter to browse ID-verified homes and properties in Sta. Maria, Bulacan.',
    }
  }
  return {
    title: 'Kasafide – Create an Account',
    description: 'Register as a Buyer/Renter or Verified Seller on Kasafide Sta. Maria, Bulacan.',
  }
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <SignUpClient />
    </Suspense>
  )
}
