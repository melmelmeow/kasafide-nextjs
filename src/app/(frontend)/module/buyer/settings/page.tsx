import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { ProfileCard } from '@/components/kasafide/ProfileCard'
import { UpgradeToSellerCard } from '@/components/kasafide/UpgradeToSellerCard'
import {
  AccountSettingsForm,
  ChangePasswordForm,
  TwoFactorSetting,
} from '@/components/kasafide/ProfileSettingsForms'
import { ThemeSetting } from '@/components/kasafide/ThemeSetting'

export default async function BuyerSettingsPage() {
  const { user, notifications, unreadMessageCount } = await requirePortalUser()
  return (
    <PortalShell
      user={user}
      activePage="settings"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Profile &amp; Settings</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          View your profile and update your personal details, appearance, and account security.
        </p>
      </div>
      <div className="space-y-6">
        <ProfileCard user={user} />
        {user.role === 'buyer' && <UpgradeToSellerCard />}
        <AccountSettingsForm user={user} />
        <ThemeSetting initial={user.themePreference} />
        <ChangePasswordForm />
        <TwoFactorSetting />
      </div>
    </PortalShell>
  )
}
