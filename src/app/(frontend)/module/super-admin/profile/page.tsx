import { permanentRedirect } from 'next/navigation'

export default function SuperAdminProfilePage() {
  permanentRedirect('/module/super-admin/settings')
}
