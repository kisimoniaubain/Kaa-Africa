import { useEffect, useState } from 'react'
import { Bell, Home, LayoutDashboard, UserRound } from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Header } from './components/Header'
import { Footer } from './components/Footer'
import { HomePage } from './pages/HomePage'
import { ListingsPage } from './pages/ListingsPage'
import { UnitPage } from './pages/UnitPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { AuthPage } from './pages/AuthPage'
import { MyBookingsPage } from './pages/MyBookingsPage'
import { DashboardPage } from './pages/DashboardPage'
import { LandSellerDashboard } from './pages/LandSellerDashboard'
import { NotFound } from './pages/NotFound'
import { Preloader } from './components/Preloader'
import { authHeaders, currentUser, notifyAuthChange } from './lib/session'
import { dashboardPathForRole } from './lib/dashboardRoutes'
import { PropertySeekerDashboard } from './pages/PropertySeekerDashboard'
import { PropertyOwnerDashboard } from './pages/PropertyOwnerDashboard'
import { PropertySellerDashboard } from './pages/PropertySellerDashboard'
import { RealEstateAgentDashboard } from './pages/RealEstateAgentDashboard'
import { RealEstateAgencyDashboard } from './pages/RealEstateAgencyDashboard'
import { AdministratorDashboard } from './pages/AdministratorDashboard'
import { RoleGuard } from './components/RoleGuard'
import { NotificationsPage } from './pages/NotificationsPage'
import { ProfilePage } from './pages/ProfilePage'
import { apiFetch as fetch } from './lib/api'

export default function App() {
  const { pathname } = useLocation()
  const isSeekerDashboard = pathname.replace(/\/$/, '') === '/seeker/dashboard'
  const [, setAuthVersion] = useState(0)
  const [welcomeNotice, setWelcomeNotice] = useState('')

  useEffect(() => {
    const notice = sessionStorage.getItem('homelo.welcome-notice')
    if (!notice) return
    sessionStorage.removeItem('homelo.welcome-notice')
    setWelcomeNotice(notice)
    const timeout = window.setTimeout(() => setWelcomeNotice(''), 9000)
    return () => window.clearTimeout(timeout)
  }, [])

  useEffect(() => {
    const refresh = () => setAuthVersion((version) => version + 1)
    window.addEventListener('homelo-auth-change', refresh)
    return () => window.removeEventListener('homelo-auth-change', refresh)
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('homelo.token')
    if (!token) return

    void fetch('/api/auth/me', { headers: authHeaders() })
      .then(async (response) => {
        if (response.status === 401) {
          localStorage.removeItem('homelo.token')
          localStorage.removeItem('homelo.user')
          notifyAuthChange()
          return
        }
        if (!response.ok) return
        const data = await response.json()
        localStorage.setItem('homelo.user', JSON.stringify(data.user))
        notifyAuthChange()
      })
      .catch(() => {
        // Keep the local session while the API is temporarily unavailable.
      })
  }, [])

  return (
    <div className="min-h-screen pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <Preloader />
      {welcomeNotice && (
        <div role="status" className="fixed right-4 top-24 z-[90] max-w-sm rounded-2xl border border-[#D6DEEA] bg-white p-4 text-sm font-normal text-[#B71C1C] shadow-xl">
          {welcomeNotice}
        </div>
      )}
      {!isSeekerDashboard && <Header />}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/listings" element={<ListingsPage />} />
        <Route path="/units/:unitId" element={<UnitPage />} />
        <Route path="/properties/:propertyId" element={<UnitPage />} />
        <Route path="/bookings/:bookingId/checkout" element={<CheckoutPage />} />
        <Route path="/my-bookings" element={<MyBookingsPage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/seeker/dashboard" element={<RoleGuard role="TENANT"><PropertySeekerDashboard /></RoleGuard>} />
        <Route path="/owner/dashboard" element={<RoleGuard role="LANDLORD"><PropertyOwnerDashboard /></RoleGuard>} />
        <Route path="/seller/dashboard" element={<RoleGuard role="PROPERTY_SELLER"><PropertySellerDashboard /></RoleGuard>} />
        <Route path="/agent/dashboard" element={<RoleGuard role="REAL_ESTATE_AGENT"><RealEstateAgentDashboard /></RoleGuard>} />
        <Route path="/agency/dashboard" element={<RoleGuard role="REAL_ESTATE_AGENCY"><RealEstateAgencyDashboard /></RoleGuard>} />
        <Route path="/admin/dashboard" element={<RoleGuard role="ADMIN"><AdministratorDashboard /></RoleGuard>} />
        <Route path="/seller-dashboard" element={<RoleGuard role="LAND_SELLER"><LandSellerDashboard /></RoleGuard>} />
        <Route path="/owner" element={<Navigate to="/owner/dashboard" replace />} />
        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {!isSeekerDashboard && <Footer />}
      <MobileBottomNav />
    </div>
  )
}

function MobileBottomNav() {
  const { pathname } = useLocation()
  const user = currentUser()
  const dashboardPath = user ? dashboardPathForRole(user.role) : '/dashboard'
  const activeClass = 'text-[#B71C1C]'
  const inactiveClass = 'text-[#64748B]'
  const itemClass = 'flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-[10px] font-normal'

  return (
    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-[80] grid grid-cols-4 border-t border-[#D6DEEA] bg-white px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.08)] md:hidden">
      <Link to="/" aria-current={pathname === '/' ? 'page' : undefined} className={`${itemClass} ${pathname === '/' ? activeClass : inactiveClass}`}>
        <Home size={20} />
        <span>Home</span>
      </Link>
      <Link to={dashboardPath} aria-current={pathname === dashboardPath ? 'page' : undefined} className={`${itemClass} ${pathname === dashboardPath ? activeClass : inactiveClass}`}>
        <LayoutDashboard size={20} />
        <span>Dashboard</span>
      </Link>
      <Link to="/notifications" aria-current={pathname === '/notifications' ? 'page' : undefined} className={`${itemClass} ${pathname === '/notifications' ? activeClass : inactiveClass}`}>
        <Bell size={20} />
        <span>Notifications</span>
      </Link>
      <Link to="/profile" aria-current={pathname === '/profile' ? 'page' : undefined} className={`${itemClass} ${pathname === '/profile' ? activeClass : inactiveClass}`}>
        <UserRound size={20} />
        <span>Profile</span>
      </Link>
    </nav>
  )
}
