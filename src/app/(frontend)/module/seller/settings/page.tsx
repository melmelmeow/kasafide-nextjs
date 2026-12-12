import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { ProfileCard } from '@/components/kasafide/ProfileCard'
import {
  AccountSettingsForm,
  ChangePasswordForm,
  TwoFactorSetting,
} from '@/components/kasafide/ProfileSettingsForms'
import { ThemeSetting } from '@/components/kasafide/ThemeSetting'

export default async function SellerSettingsPage() {
  const { user, notifications, unreadMessageCount } = await requirePortalUser([
    'seller',
    'admin',
    'superadmin',
    'super_duper_admin',
  ])
  return (
    <PortalShell
      user={user}
      activePage="settings"
      notifications={notifications}
      unreadMessageCount={unreadMessageCount}
    >
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text)]">Profile &amp; Settings</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            View your public profile and manage your details, payout summary, appearance, and account security.
          </p>
        </div>
        <ProfileCard
          user={user}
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
        <AccountSettingsForm user={user} />
        <ThemeSetting initial={user.themePreference} />
        <ChangePasswordForm />
        <TwoFactorSetting />
      </div>
    </PortalShell>
  )
}
