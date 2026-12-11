/**
 * The 24 official barangays of Sta. Maria, Bulacan (same list as the landing-page map).
 *
 * The Barangays collection in the database currently holds extra/incorrect records
 * (e.g. Loke, Lawa, Linya, Simbol, Santo Cristo, Santo Niño, Tungkong Mangga, "Magaslaw").
 * Until that data is cleaned up, frontend views use this list as the source of truth.
 */
export const STA_MARIA_BARANGAYS = [
  'Bagbaguin',
  'Balasing',
  'Buenavista',
  'Bulac',
  'Camangyanan',
  'Catmon',
  'Caypombo',
  'Caysio',
  'Guyong',
  'Lalakhan',
  'Mag-asawang Sapa',
  'Mahabang Parang',
  'Manggahan',
  'Parada',
  'Poblacion',
  'Pulong Buhangin',
  'San Gabriel',
  'San Jose Patag',
  'San Vicente',
  'Santa Clara',
  'Santa Cruz',
  'Silangan',
  'Tabing Bakod',
  'Tumana',
] as const

/** Sitios stored as their own record but belonging to an official barangay. */
const PART_OF: Record<string, string> = {
  pulongyantok: 'Pulong Buhangin',
}

function normalize(name: string) {
  return name.toLowerCase().replace(/[^a-z]/g, '')
}

const BY_KEY = new Map<string, string>(STA_MARIA_BARANGAYS.map((n) => [normalize(n), n]))

/**
 * Maps a stored barangay name to its official Sta. Maria name, or null if it is not
 * one of the 24 (e.g. "Cay Pombo" → "Caypombo", "Pulong Yantok" → "Pulong Buhangin").
 */
export function toOfficialBarangay(name: string | null | undefined): string | null {
  if (!name) return null
  const key = normalize(name)
  return BY_KEY.get(key) ?? PART_OF[key] ?? null
}
