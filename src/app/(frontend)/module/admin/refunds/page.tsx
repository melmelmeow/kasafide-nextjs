import { redirect } from 'next/navigation'

// Refund disputes now live in Payments as a tab.
export default function AdminRefundsPage() {
  redirect('/module/admin/payments?tab=refunds')
}
