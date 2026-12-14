import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { currentUser, notifyAuthChange } from '../lib/session'
import { dashboardLabelForRole, dashboardPathForRole } from '../lib/dashboardRoutes'
import logo from '../assets/logo.png'

export function Header() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const user = currentUser()
  const dashboardPath = user ? dashboardPathForRole(user.role) : '/register'
  const dashboardLabel = user ? dashboardLabelForRole(user.role) : 'For property owners'

  function signOut() {
    localStorage.removeItem('homelo.token')
    localStorage.removeItem('homelo.user')
    notifyAuthChange()
    setOpen(false)
    navigate('/')
  }

  function closeMenu() {
    setOpen(false)
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[#D6DEEA] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-5 px-5 lg:px-8">
        <div className="flex min-w-0 items-center gap-8">
          <Link to="/" aria-label="Kaa Africa home" className="flex shrink-0 items-center">
            <img src={logo} alt="Kaa Africa" className="h-12 w-auto object-contain" />
          </Link>
          <nav className="hidden items-center gap-8 text-sm font-normal text-[#475569] lg:flex">
            <Link to="/listings" className="border-b-2 border-[#B71C1C] py-1 text-[#B71C1C]">Rent</Link>
            <Link to="/#popular-areas" className="py-1 transition hover:text-[#B71C1C]">Neighborhoods</Link>
            <Link to="/#how-it-works" className="py-1 transition hover:text-[#B71C1C]">How it works</Link>
            <Link to={dashboardPath} className="py-1 transition hover:text-[#B71C1C]">{dashboardLabel}</Link>
          </nav>
        </div>
        <div className="hidden shrink-0 items-center gap-3 lg:flex">
          {user ? (
            <>
              <Link to={dashboardPath} className="max-w-40 truncate px-3 py-2 text-sm font-normal text-[#475569]">{user.fullName}</Link>
              <button onClick={signOut} className="rounded-lg border border-[#D6DEEA] px-4 py-2.5 text-sm font-normal text-[#12243F] transition hover:bg-[#F1F5F9]">Sign out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-lg border border-[#D6DEEA] px-4 py-2.5 text-sm font-normal text-[#12243F] transition hover:bg-[#F1F5F9]">Sign in</Link>
              <Link to="/register" className="rounded-lg bg-[#B71C1C] px-5 py-3 text-sm font-normal text-white transition hover:bg-[#971919]">List property</Link>
            </>
          )}
        </div>
        <button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[#D6DEEA] text-[#12243F] lg:hidden">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {open && (
        <nav className="grid gap-1 border-t border-[#D6DEEA] bg-white px-5 py-4 text-sm font-normal text-[#475569] lg:hidden">
          <Link to="/listings" onClick={closeMenu} className="rounded-lg px-3 py-3 hover:bg-[#F1F5F9]">Rent</Link>
          <Link to="/#popular-areas" onClick={closeMenu} className="rounded-lg px-3 py-3 hover:bg-[#F1F5F9]">Neighborhoods</Link>
          <Link to="/#how-it-works" onClick={closeMenu} className="rounded-lg px-3 py-3 hover:bg-[#F1F5F9]">How it works</Link>
          <Link to={dashboardPath} onClick={closeMenu} className="rounded-lg px-3 py-3 hover:bg-[#F1F5F9]">{dashboardLabel}</Link>
          {user ? (
            <button onClick={signOut} className="rounded-lg px-3 py-3 text-left hover:bg-[#F1F5F9]">Sign out</button>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link to="/login" onClick={closeMenu} className="rounded-lg border border-[#D6DEEA] px-3 py-3 text-center text-[#12243F]">Sign in</Link>
              <Link to="/register" onClick={closeMenu} className="rounded-lg bg-[#B71C1C] px-3 py-3 text-center text-white">List property</Link>
            </div>
          )}
        </nav>
      )}
    </header>
  )
}
