import { permanentRedirect } from 'next/navigation'

export default function AdminProfilePage() {
  permanentRedirect('/module/admin/settings')
}
