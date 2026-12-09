import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BadgeCheck, MapPin, Search, ShieldCheck } from 'lucide-react'
import { listings } from '../data/marketplace'
import { ListingCard } from '../components/ListingCard'

export function HomePage() {
  const navigate = useNavigate()
  const [location, setLocation] = useState('')
  return (
    <>
      <main>
        <section className="relative overflow-hidden bg-[#e2f8f8]">
          <div className="mx-auto grid min-h-[610px] max-w-7xl items-center gap-10 px-5 py-14 lg:grid-cols-[1.05fr_.95fr] lg:px-8">
            <div className="relative z-10">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#006b63] shadow-sm">
                <BadgeCheck size={16}/> Verified homes, protected deposits
              </div>
              <h1 className="max-w-[650px] text-5xl font-black leading-[1.02] tracking-[-0.05em] text-[#007f79] sm:text-6xl lg:text-7xl">
                Find a place.<br/>Lock it. Move in.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-[#536056]">Discover vacant homes, place a secure hold, and confirm your move-in when the keys are in your hand.</p>
              <form onSubmit={(event) => { event.preventDefault(); navigate(`/listings${location ? `?area=${encodeURIComponent(location)}` : ''}`) }} className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-[0_18px_50px_rgba(35,74,51,.12)] sm:flex-row">
                <label className="flex flex-1 items-center gap-3 px-3">
                  <MapPin size={20} className="text-[#008f83]"/>
                  <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Area, landmark or city" className="w-full py-3 outline-none"/>
                </label>
                <button className="flex items-center justify-center gap-2 rounded-xl bg-[#00a89d] px-6 py-4 font-bold text-white"><Search size={18}/> Search</button>
              </form>
            </div>
            <div className="relative hidden h-[500px] lg:block">
              <div className="absolute right-0 top-0 h-[440px] w-[84%] overflow-hidden rounded-[42%_42%_24px_24px]">
                <img src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=90" alt="Modern apartment interior" className="h-full w-full object-cover"/>
              </div>
              <div className="absolute bottom-2 left-0 rounded-2xl bg-white p-4 shadow-xl">
                <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#00c0d2]"><ShieldCheck/></span><div><div className="text-xs text-[#738079]">Deposit protection</div><div className="font-bold">Held until handover</div></div></div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
          <div className="mb-8 flex items-end justify-between"><div><p className="mb-2 text-sm font-bold text-[#008f83]">NEW & AVAILABLE</p><h2 className="text-3xl font-black tracking-tight text-[#007f79]">Homes waiting for you</h2></div><Link to="/listings" className="hidden items-center gap-2 text-sm font-bold sm:flex">View all <ArrowRight size={17}/></Link></div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{listings.map((listing) => <ListingCard key={listing.id} listing={listing}/>)}</div>
        </section>

        <section className="bg-[#007f79] px-5 py-20 text-white lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="mx-auto mb-12 max-w-2xl text-center"><p className="mb-3 text-sm font-bold text-[#00b8cf]">A SAFER WAY TO RENT</p><h2 className="text-4xl font-black">Simple, secure, transparent</h2></div>
            <div className="grid gap-5 md:grid-cols-3">
              {[['01','Search & verify','Review real availability, total costs and verified property updates.'],['02','Lock & pay','Hold a viewing or place a deposit in protected escrow.'],['03','Meet & move in','Confirm the 4-digit handover code after receiving the keys.']].map(([n,title,text]) => (
                <div key={n} className="rounded-3xl border border-white/10 bg-white/[0.06] p-7"><div className="mb-14 text-5xl font-black text-[#00b8cf]/40">{n}</div><h3 className="mb-3 text-xl font-bold">{title}</h3><p className="text-sm leading-7 text-white/65">{text}</p></div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </>
  )
}
