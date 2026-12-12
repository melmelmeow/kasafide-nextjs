import { requirePortalUser } from '@/lib/portal-guard'
import { PortalShell } from '@/components/kasafide/PortalShell'
import { ProfileCard } from '@/components/kasafide/ProfileCard'
import {
  AccountSettingsForm,
  ChangePasswordForm,
} from '@/components/kasafide/ProfileSettingsForms'
import { ThemeSetting } from '@/components/kasafide/ThemeSetting'

export default async function AdminSettingsPage() {
  const { user, notifications, unreadMessageCount } = await requirePortalUser([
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
      <h1 className="text-2xl sm:text-3xl font-black mb-5">Profile &amp; Settings</h1>
      <div className="space-y-6">
        <ProfileCard user={user} />
        <AccountSettingsForm user={user} />
        <ThemeSetting initial={user.themePreference} />
        <ChangePasswordForm />
      </div>
    </PortalShell>
  )
}
