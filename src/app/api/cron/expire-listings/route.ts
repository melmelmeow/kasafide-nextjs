import { appAuth } from '@/lib/app-auth'
import { expireStaleListings } from '@/lib/listing-expiry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function isAuthorized(request: Request): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization') || ''
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true
  }
  const user = await appAuth.getCurrentUser()
  return Boolean(user && ['superadmin', 'super_duper_admin'].includes(user.role))
}

async function handle(request: Request) {
  if (!(await isAuthorized(request))) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  const result = await expireStaleListings()
  return Response.json({ ok: true, ...result })
}

export async function GET(request: Request) {
  return handle(request)
}

export async function POST(request: Request) {
  return handle(request)
}
