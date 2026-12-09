import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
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
import { OwnerDashboard } from './pages/OwnerDashboard'
import { NotFound } from './pages/NotFound'
import { Preloader } from './components/Preloader'
import { authHeaders, notifyAuthChange } from './lib/session'

export default function App() {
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
    <div className="min-h-screen">
      <Preloader />
      {welcomeNotice && (
        <div role="status" className="fixed right-4 top-24 z-[90] max-w-sm rounded-2xl border border-[#cce5e3] bg-white p-4 text-sm font-semibold text-[#007f79] shadow-xl">
          {welcomeNotice}
        </div>
      )}
      <Header />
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
        <Route path="/seller-dashboard" element={<LandSellerDashboard />} />
        <Route path="/owner" element={<OwnerDashboard />} />
        <Route path="/admin" element={<OwnerDashboard />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
    </div>
  )
}
