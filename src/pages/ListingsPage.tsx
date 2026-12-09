import { useState } from 'react'
import { ChevronDown, MapPin } from 'lucide-react'
import { listings } from '../data/marketplace'
import { ListingCard } from '../components/ListingCard'

export function ListingsPage() {
  const [area, setArea] = useState(new URLSearchParams(window.location.search).get('area') ?? '')
  const [rent, setRent] = useState('')
  const filtered = listings.filter((listing) =>
    (!area || listing.area.toLowerCase().includes(area.toLowerCase()) || listing.title.toLowerCase().includes(area.toLowerCase())) &&
    (!rent || listing.rent <= Number(rent)),
  )
  return (
    <main className="mx-auto min-h-[70vh] max-w-7xl px-5 py-10 lg:px-8">
      <div className="mb-8"><p className="text-sm font-bold text-[#008f83]">VACANT HOMES</p><h1 className="mt-2 text-4xl font-black tracking-tight text-[#007f79]">Explore available units</h1></div>
      <div className="mb-8 grid gap-3 rounded-2xl border border-[#cce5e3] bg-white p-3 md:grid-cols-[1fr_180px_180px_auto]">
        <label className="flex items-center gap-2 px-3"><MapPin size={18} className="text-[#008f83]"/><input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area or landmark" className="w-full py-3 outline-none"/></label>
        <select value={rent} onChange={(e) => setRent(e.target.value)} className="rounded-xl border border-[#cce5e3] px-3 py-3"><option value="">Max rent</option><option value="50000">KES 50K</option><option value="80000">KES 80K</option><option value="100000">KES 100K</option></select>
        <select className="rounded-xl border border-[#cce5e3] px-3 py-3"><option>All unit types</option><option>Studio</option><option>1 Bedroom</option><option>2 Bedroom</option></select>
        <button className="rounded-xl bg-[#007f79] px-5 py-3 font-bold text-white">Search</button>
      </div>
      <div className="mb-5 flex items-center justify-between"><p className="text-sm text-[#748076]">{filtered.length} verified homes</p><button className="flex items-center gap-1 text-sm font-bold">Recommended <ChevronDown size={15}/></button></div>
      <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((listing) => <ListingCard key={listing.id} listing={listing}/>)}</div>
    </main>
  )
}
