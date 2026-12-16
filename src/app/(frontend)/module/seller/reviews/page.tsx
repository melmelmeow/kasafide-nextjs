import { redirect } from 'next/navigation'

// Reviews were removed from Kasafide (owner and reviewer privacy). This route stays only so old
// links and bookmarks land on the dashboard instead of a 404.
export default function SellerReviewsRemovedPage() {
  redirect('/module/seller')
}
