import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { VerifyAccountBanner } from '@/components/kasafide/VerifyAccountBanner'
import { ManageAccountCard, ProfileCard } from '@/components/kasafide/ProfileCard'
import {
  AccountSettingsForm,
  ChangePasswordForm,
  TwoFactorSetting,
} from '@/components/kasafide/ProfileSettingsForms'
import { ThemeSetting } from '@/components/kasafide/ThemeSetting'
import { SettingsTabs } from '@/components/kasafide/SettingsTabs'
import { getPayloadClient } from '@/lib/payload'
import type { RenterPreferences as RenterPreferencesView } from '@/components/kasafide/RenterPreferenceSurvey'
import {
  ForYouPreferencesCard,
  PrivacyDataCard,
  ReplayTourCard,
  SellerSetupCard,
  SignInMethodCard,
  VerificationStatusCard,
} from '@/components/kasafide/SettingsExtras'

export default async function SellerSettingsPage() {
  const { rawUser, user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  const isMember = user.role === 'buyer' || user.role === 'seller'

  // Saved "For you" answers (same read as the buyer dashboard).
  const payload = await getPayloadClient()
  const prefDoc = (
    await payload
      .find({
        collection: 'renter-preferences',
        user: rawUser,
        overrideAccess: false,
        where: { user: { equals: rawUser.id } },
        limit: 1,
        depth: 0,
      })
      .catch(() => ({ docs: [] }))
  ).docs[0]
  const forYouPrefs: RenterPreferencesView | null = prefDoc
    ? {
        barangayNames: prefDoc.barangayNames ?? [],
        budget: prefDoc.budget ?? '',
        propertyTypes: (prefDoc.propertyTypes ?? []) as RenterPreferencesView['propertyTypes'],
        occupants: prefDoc.occupants ?? '',
        priorities: prefDoc.priorities ?? [],
        completedAt: prefDoc.completedAt ?? '',
      }
    : null
  return (
    <PortalShell
      user={user}
      activePage="settings"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Profile &amp; Settings</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            View your public profile and manage your details, payout summary, appearance, and account security.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-6 items-start">
          <aside className="lg:sticky lg:top-24">
            <ProfileCard
              user={user}
              showManage={false}
              stacked
              footer={<VerifyAccountBanner role={user.role} accountStatus={user.accountStatus} compact />}
              extra={[
                {
                  label: 'E-Wallet Payout',
                  value: user.ewalletNumber ? `${user.ewalletProvider} ${user.ewalletNumber}` : 'Not configured',
                },
                {
                  label: 'Bank Payout',
                  value: user.bankAccountNumber ? `${user.bankName} ${user.bankAccountNumber}` : 'Not configured',
                },
              ]}
            />
          </aside>
          <div className="min-w-0">
            <SettingsTabs
              profile={
                <>
                  <AccountSettingsForm user={user} />
                  {isMember && (
                    <VerificationStatusCard
                      accountStatus={user.accountStatus}
                      verifiedAt={rawUser.verifiedAt}
                      verificationExpiry={rawUser.verificationExpiry}
                      verifyHref="/module/seller/verification"
                    />
                  )}
                  {user.role === 'seller' && (
                    <SellerSetupCard
                      moaSignedAt={user.moaSignedAt}
                      moaSignatureName={user.moaSignatureName}
                      hasPayout={Boolean(user.ewalletNumber || user.bankAccountNumber)}
                    />
                  )}
                </>
              }
              security={
                <>
                  <SignInMethodCard authProvider={rawUser.authProvider} email={user.email} />
                  <ChangePasswordForm />
                  <TwoFactorSetting />
                  <ManageAccountCard />
                </>
              }
              preferences={
                <>
                  <ThemeSetting initial={user.themePreference} />
                  {isMember && <ForYouPreferencesCard userId={user.id} initialPreferences={forYouPrefs} />}
                  {isMember && <ReplayTourCard role={user.role} homeHref="/module/seller" />}
                </>
              }
              privacy={<PrivacyDataCard canRequest={isMember} />}
            />
          </div>
        </div>
      </div>
    </PortalShell>
  )
}
