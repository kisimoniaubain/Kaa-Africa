import { Link } from 'react-router-dom'
import { currentUser } from '../lib/session'
import { LandlordDashboard } from './LandlordDashboard'
import { LandSellerDashboard } from './LandSellerDashboard'
import { OwnerDashboard } from './OwnerDashboard'

export function DashboardPage() {
  const user=currentUser()
  if(!user) return <main className="mx-auto max-w-xl px-5 py-20 text-center"><h1 className="text-3xl font-black">Sign in to your dashboard</h1><p className="mt-3 text-[#748076]">Your Homelo account opens the dashboard for your account type.</p><Link to="/login" className="mt-6 inline-block rounded-xl bg-[#007f79] px-5 py-3 font-bold text-white">Log in</Link></main>
  if(user.role==='LAND_SELLER') return <LandSellerDashboard/>
  if(user.role==='ADMIN') return <OwnerDashboard/>
  if(user.role==='TENANT') return <main className="mx-auto max-w-3xl px-5 py-16"><h1 className="text-3xl font-black">Hello, {user.fullName}</h1><p className="mt-3 text-[#748076]">Your tenant account is ready. Browse verified homes or check on your bookings.</p><div className="mt-6 flex gap-3"><Link to="/listings" className="rounded-xl bg-[#007f79] px-5 py-3 font-bold text-white">Browse homes</Link><Link to="/my-bookings" className="rounded-xl border px-5 py-3 font-bold">My bookings</Link></div></main>
  return <LandlordDashboard user={user}/>
}
