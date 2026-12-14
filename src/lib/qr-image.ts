import QRCode from 'qrcode'

/**
 * Returns a QR image the browser can show without any third-party service.
 * PayMongo usually sends a ready `data:image/png` QR; when it only sends the
 * raw QR Ph string (or we fell back to a checkout link) we draw it ourselves.
 */
export async function ensureQrImage(
  qrImageUrl: string | undefined | null,
  qrString: string | undefined | null,
): Promise<string | undefined> {
  if (qrImageUrl) return qrImageUrl
  if (!qrString) return undefined
  try {
    return await QRCode.toDataURL(qrString, { errorCorrectionLevel: 'M', margin: 2, width: 512 })
  } catch (err) {
    console.error('[qr-image] could not render QR:', err)
    return undefined
  }
}
