import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { currentUser, notifyAuthChange } from '../lib/session'
import logo from '../assets/logo.png'

export function Header() {
  const [open, setOpen] = useState(false)
  const user = currentUser()
  const dashboardPath = user?.role === 'ADMIN' ? '/owner' : user?.role === 'LAND_SELLER' ? '/seller-dashboard' : user?.role === 'LANDLORD' ? '/dashboard' : '/my-bookings'
  const dashboardLabel = user?.role === 'ADMIN' ? 'Owner dashboard' : user?.role === 'LAND_SELLER' ? 'Sell land' : user?.role === 'LANDLORD' ? 'Landlord dashboard' : 'Tenant bookings'
  function signOut() {
    localStorage.removeItem('homelo.token')
    localStorage.removeItem('homelo.user')
    notifyAuthChange()
    window.location.assign('/')
  }
  return (
    <header className="sticky top-0 z-50 border-b border-[#c8e5e3] bg-[#f7fcfc]/95 backdrop-blur">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 lg:px-8">
        <Link to="/" aria-label="Homelo home" className="flex items-center">
          <img src={logo} alt="Homelo rental map" className="h-14 w-auto object-contain"/>
        </Link>
        <nav className="hidden items-center gap-8 text-sm font-semibold text-[#435048] md:flex">
          <Link to="/listings">Browse homes</Link>
          <Link to={dashboardPath}>{user ? dashboardLabel : 'List your property'}</Link>
          <Link to="/listings">How it works</Link>
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          {user ? <><Link to={dashboardPath} className="px-3 py-2 text-sm font-bold">{user.fullName}</Link><button onClick={signOut} className="rounded-full bg-[#008f83] px-5 py-3 text-sm font-bold text-white">Sign out</button></> :
            <><Link to="/login" className="px-3 py-2 text-sm font-bold">Log in</Link><Link to="/register" className="rounded-full bg-[#008f83] px-5 py-3 text-sm font-bold text-white">Sign up</Link></>}
        </div>
        <button aria-label="Menu" onClick={() => setOpen(!open)} className="md:hidden">
          {open ? <X/> : <Menu/>}
        </button>
      </div>
      {open && (
        <nav className="grid gap-3 border-t px-5 py-5 text-sm font-bold md:hidden">
          <Link to="/listings" onClick={() => setOpen(false)}>Browse homes</Link>
          <Link to={dashboardPath} onClick={() => setOpen(false)}>{user ? dashboardLabel : 'List your property'}</Link>
          {user ? <button onClick={signOut} className="text-left">Sign out</button> : <><Link to="/login" onClick={() => setOpen(false)}>Log in</Link><Link to="/register" onClick={() => setOpen(false)}>Sign up</Link></>}
        </nav>
      )}
    </header>
  )
}
