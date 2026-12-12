import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { appAuth, getRoleHomePath } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import type { Media, Notification, User } from '@/payload-types'

export type PortalUserSummary = {
  id: string
  fullName: string
  firstName: string
  middleInitial: string
  lastName: string
  email: string
  phone: string
  phoneVerified: boolean
  bio: string
  role: User['role']
  portalMode: 'buyer' | 'seller'
  accountStatus: User['accountStatus'] | 'action_required'
  moaSignedAt: string | null
  moaSignatureName: string
  moaSignaturePng: string | null
  ewalletProvider: string
  ewalletNumber: string
  ewalletName: string
  bankName: string
  bankAccountNumber: string
  bankAccountName: string
  /** Null until the first-time guide is finished or skipped. */
  onboardingCompletedAt: string | null
  /** Uploaded profile photo, else the Google picture, else '' (initials are shown). */
  avatarUrl: string
  createdAt: string
  themePreference: 'system' | 'light' | 'dark'
  sidebarOpen: boolean
}

export type PortalNotificationItem = {
  id: string
  title: string
  body: string
  type: 'listing' | 'message' | 'payment' | 'system'
  link: string
  unread: boolean
  createdAt: string
}

export async function requirePortalUser(allowedRoles?: Array<User['role']>) {
  const user = await appAuth.getCurrentUser()
  // Not signed in: go and sign in. Signed in with the wrong role: go to your own portal.
  if (!user) redirect('/auth/signin')
  // Sellers can also browse/buy in Buyer Mode without losing their Seller role or listings.
  const effectiveAllowed =
    allowedRoles && allowedRoles.includes('buyer') && !allowedRoles.includes('seller')
      ? [...allowedRoles, 'seller' as const]
      : allowedRoles
  if (effectiveAllowed && !effectiveAllowed.includes(user.role)) redirect(getRoleHomePath(user.role))

  const cookieStore = await cookies().catch(() => null)
  const modeCookie = cookieStore?.get('kf-portal-mode')?.value
  const portalMode: 'buyer' | 'seller' =
    user.role === 'seller' && modeCookie === 'buyer'
      ? 'buyer'
      : user.role === 'seller'
        ? 'seller'
        : 'buyer'

  // Ensure collection property is present for Payload access checks
  if (!('collection' in user) || !(user as unknown as { collection?: string }).collection) {
    ;(user as unknown as { collection: string }).collection = 'users'
  }

  // 3. Resiliently fetch notifications and message counts
  let notifications: PortalNotificationItem[] = []
  let unreadMessageCount = 0

  try {
    const payload = await getPayloadClient()
    const [notifsRes, unreadMsgsRes] = await Promise.all([
      payload
        .find({
          collection: 'notifications',
          user,
          overrideAccess: false,
          where: { recipient: { equals: user.id } },
          limit: 50,
          sort: '-createdAt',
        })
        .catch(() => ({ docs: [] })),
      payload
        .find({
          collection: 'messages',
          user,
          overrideAccess: false,
          limit: 300,
          where: {
            and: [{ recipient: { equals: user.id } }, { read: { equals: false } }],
          },
        })
        .catch(() => ({ docs: [] })),
    ])

    notifications = (notifsRes.docs as Notification[]).map((n: Notification) => ({
      id: String(n.id),
      title: n.title,
      body: n.body,
      type: n.type,
      link: n.link || '',
      unread: Boolean(n.unread),
      createdAt: n.createdAt,
    }))
    // Badges are merged across both portal sides (buyer + seller activity on
    // this one account); only the Messenger thread lists are split by side.
    unreadMessageCount = unreadMsgsRes.docs.length
  } catch (dataErr) {
    console.warn('[Kasafide Portal Guard] Notifications query fallback:', dataErr)
  }

  const summary: PortalUserSummary = {
    id: String(user.id),
    fullName: user.fullName || `${user.firstName} ${user.lastName}`.trim(),
    firstName: user.firstName,
    middleInitial: user.middleInitial || '',
    lastName: user.lastName,
    email: user.email,
    phone: user.phone || '',
    phoneVerified: Boolean((user as unknown as { phoneVerified?: boolean }).phoneVerified),
    bio: user.bio || '',
    role: user.role,
    portalMode,
    accountStatus: user.accountStatus,
    moaSignedAt: user.moaSignedAt || null,
    moaSignatureName: user.moaSignatureName || '',
    moaSignaturePng: (user as unknown as { moaSignaturePng?: string | null }).moaSignaturePng || null,
    ewalletProvider: user.ewalletProvider || '',
    ewalletNumber: user.ewalletNumber || '',
    ewalletName: user.ewalletName || '',
    bankName: user.bankName || '',
    bankAccountNumber: user.bankAccountNumber || '',
    bankAccountName: user.bankAccountName || '',
    onboardingCompletedAt: user.onboardingCompletedAt || null,
    avatarUrl:
      user.avatarUrl ||
      (user.avatar && typeof user.avatar === 'object' ? (user.avatar as Media).url || '' : ''),
    createdAt: user.createdAt,
    themePreference:
      user.themePreference === 'light' || user.themePreference === 'dark' ? user.themePreference : 'system',
    sidebarOpen: user.sidebarOpen !== false,
  }

  return {
    rawUser: user,
    user: summary,
    notifications,
    unreadMessageCount,
  }
}

