import type { SyntheticEvent } from 'react'

/** Shown when a listing photo fails to load (e.g. the photo storage server is slow or down). */
export const FALLBACK_IMAGE = '/assets/img/house_image.jpg'

/** onError handler for plain <img> tags: swaps in the fallback photo once. */
export function handleImageError(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget
  if (img.dataset.fallback === '1') return // the fallback itself failed; stop here
  img.dataset.fallback = '1'
  img.src = FALLBACK_IMAGE
}
