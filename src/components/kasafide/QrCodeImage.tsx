'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

type Props = {
  /** Ready-made image (PayMongo's data:image QR or an image URL). Used as-is. */
  src?: string | null
  /** Raw QR Ph string or link — drawn locally when no `src` is given. */
  value?: string | null
  alt: string
  className?: string
  onError?: () => void
}

const isImage = (v: string) => v.startsWith('data:image/') || /^https?:\/\/.+\.(png|jpe?g|svg|webp)(\?|$)/i.test(v)

/** Shows a payment QR without relying on any third-party QR service. */
export function QrCodeImage({ src, value, alt, className, onError }: Props) {
  const direct = src || (value && isImage(value) ? value : '')
  const [drawn, setDrawn] = useState('')

  useEffect(() => {
    if (direct || !value) return
    let cancelled = false
    QRCode.toDataURL(value, { errorCorrectionLevel: 'M', margin: 2, width: 512 })
      .then((url) => {
        if (!cancelled) setDrawn(url)
      })
      .catch(() => {
        if (!cancelled) onError?.()
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direct, value])

  const finalSrc = direct || drawn
  if (!finalSrc) {
    return <div aria-label={alt} className={`${className ?? ''} animate-pulse bg-gray-100`} />
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={finalSrc} alt={alt} className={className} onError={onError} />
}

export default QrCodeImage
