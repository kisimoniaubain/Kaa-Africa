import { Link } from 'react-router-dom'
import logo from '../assets/logo.png'

const currentYear = new Date().getFullYear()

export function Footer() {
  return (
    <footer className="border-t border-[#D6DEEA] bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <Link to="/" aria-label="Kaa Africa home"><img src={logo} alt="Kaa Africa" className="mb-4 h-12 w-auto object-contain" /></Link>
          <p className="max-w-xs text-sm leading-6 text-[#64748B]">Find a home, understand the costs, and move in with confidence.</p>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-normal text-[#12243F]">Explore</h2>
          <div className="grid gap-3 text-sm text-[#475569]">
            <Link to="/listings" className="hover:text-[#B71C1C]">Homes for rent</Link>
            <Link to="/#how-it-works" className="hover:text-[#B71C1C]">How Kaa Africa works</Link>
          </div>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-normal text-[#12243F]">Property owners</h2>
          <div className="grid gap-3 text-sm text-[#475569]">
            <Link to="/dashboard" className="hover:text-[#B71C1C]">List a property</Link>
            <Link to="/dashboard" className="hover:text-[#B71C1C]">Landlord dashboard</Link>
          </div>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-normal text-[#12243F]">Your Kaa Africa</h2>
          <div className="grid gap-3 text-sm text-[#475569]">
            <Link to="/login" className="hover:text-[#B71C1C]">Log in</Link>
            <Link to="/register" className="hover:text-[#B71C1C]">Create account</Link>
            <Link to="/my-bookings" className="hover:text-[#B71C1C]">My bookings</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-[#D6DEEA]">
        <div className="mx-auto max-w-7xl px-5 py-4 text-xs text-[#64748B] lg:px-8">© {currentYear} Kaa Africa. Find your place, your way.</div>
      </div>
    </footer>
  )
}
