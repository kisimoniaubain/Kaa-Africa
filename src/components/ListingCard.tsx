import { Link } from 'react-router-dom'
import { BadgeCheck, Heart } from 'lucide-react'
import { money, type Listing } from '../data/marketplace'

export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <Link to={`/units/${listing.id}`} className="group">
      <div className="relative overflow-hidden rounded-2xl bg-[#e5f6f5]">
        <img src={listing.image} alt={listing.title} className="h-56 w-full object-cover transition duration-500 group-hover:scale-[1.03]"/>
        <button aria-label="Save listing" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/95"><Heart size={17}/></button>
        <span className="absolute bottom-3 left-3 rounded-full bg-white px-3 py-1.5 text-xs font-bold shadow-sm">{listing.type}</span>
      </div>
      <div className="pt-4"><div className="mb-1 flex items-center gap-1 text-xs font-bold text-[#008f83]"><BadgeCheck size={14}/>{listing.verified}</div><h3 className="text-lg font-bold">{listing.title}</h3><p className="mt-1 text-sm text-[#748076]">{listing.area}</p><p className="mt-3 font-black">{money(listing.rent)} <span className="text-xs font-normal text-[#748076]">/ month</span></p></div>
    </Link>
  )
}
