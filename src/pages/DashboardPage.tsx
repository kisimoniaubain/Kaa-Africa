import { Link, Navigate } from 'react-router-dom'
import { currentUser } from '../lib/session'
import { dashboardPathForRole } from '../lib/dashboardRoutes'

export function DashboardPage() {
  const user = currentUser()
  if (user) return <Navigate to={dashboardPathForRole(user.role)} replace />

  return (
    <main className="mx-auto max-w-xl px-5 py-20 text-center">
      <h1 className="text-3xl font-normal">Sign in to your dashboard</h1>
      <p className="mt-3 text-[#64748B]">Your Kaa Africa account opens the dashboard for your account type.</p>
      <Link to="/login" className="mt-6 inline-block rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">Log in</Link>
    </main>
  )
}
