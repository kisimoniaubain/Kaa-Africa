import { Link } from 'react-router-dom'
import logo from '../assets/logo.png'

const currentYear = new Date().getFullYear()

export function Footer() {
  return (
    <footer className="border-t border-[#e4ecea] bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <Link to="/" aria-label="Homelo home"><img src={logo} alt="Homelo" className="mb-4 h-12 w-auto object-contain" /></Link>
          <p className="max-w-xs text-sm leading-6 text-[#71807e]">Find a home, understand the costs, and move in with confidence.</p>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-bold text-[#183638]">Explore</h2>
          <div className="grid gap-3 text-sm text-[#627574]">
            <Link to="/listings" className="hover:text-[#007f79]">Homes for rent</Link>
            <Link to="/#how-it-works" className="hover:text-[#007f79]">How Homelo works</Link>
          </div>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-bold text-[#183638]">Property owners</h2>
          <div className="grid gap-3 text-sm text-[#627574]">
            <Link to="/dashboard" className="hover:text-[#007f79]">List a property</Link>
            <Link to="/dashboard" className="hover:text-[#007f79]">Landlord dashboard</Link>
          </div>
        </div>
        <div>
          <h2 className="mb-4 text-sm font-bold text-[#183638]">Your Homelo</h2>
          <div className="grid gap-3 text-sm text-[#627574]">
            <Link to="/login" className="hover:text-[#007f79]">Log in</Link>
            <Link to="/register" className="hover:text-[#007f79]">Create account</Link>
            <Link to="/my-bookings" className="hover:text-[#007f79]">My bookings</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-[#e4ecea]">
        <div className="mx-auto max-w-7xl px-5 py-4 text-xs text-[#71807e] lg:px-8">© {currentYear} Homelo. Find your place, your way.</div>
      </div>
    </footer>
  )
}
