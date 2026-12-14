import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Heart, MapPin } from 'lucide-react'
import { money, type Listing } from '../data/marketplace'
import { currentUser } from '../lib/session'
import { getSavedPropertyKeys, updateSavedProperty } from '../lib/savedProperties'

export function ListingCard({ listing }: { listing: Listing }) {
  const [saved, setSaved] = useState(() => localStorage.getItem('homelo.favorites')?.split(',').includes(listing.id) ?? false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (currentUser()?.role !== 'TENANT') return
    let active = true
    void getSavedPropertyKeys()
      .then((savedKeys) => {
        if (active) setSaved(savedKeys.has(listing.id))
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load saved homes')
      })
    return () => { active = false }
  }, [listing.id])

  async function toggleSaved() {
    if (saving) return
    setError('')
    setSaving(true)
    const favorites = new Set(localStorage.getItem('homelo.favorites')?.split(',').filter(Boolean) ?? [])
    const shouldSave = !saved
    try {
      if (currentUser()?.role === 'TENANT') {
        await updateSavedProperty(listing.id, shouldSave)
      }
      if (shouldSave) favorites.add(listing.id)
      else favorites.delete(listing.id)
      localStorage.setItem('homelo.favorites', Array.from(favorites).join(','))
      setSaved(shouldSave)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update saved homes')
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className="group overflow-hidden rounded-2xl border border-[#e4ecea] bg-white transition duration-200 hover:-translate-y-1 hover:shadow-[0_14px_36px_rgba(24,54,56,.12)]">
      <div className="relative overflow-hidden bg-[#e5f6f5]">
        <Link to={`/units/${listing.id}`} aria-label={`View ${listing.title}`}>
          <img src={listing.image} alt={listing.title} className="h-56 w-full object-cover transition duration-500 group-hover:scale-[1.035]" />
        </Link>
        <span className="absolute bottom-3 left-3 rounded-md bg-white px-3 py-1.5 text-xs font-bold text-[#183638] shadow-sm">{listing.type}</span>
        <button
          type="button"
          aria-label={saved ? `Remove ${listing.title} from saved homes` : `Save ${listing.title}`}
          aria-pressed={saved}
          disabled={saving}
          onClick={() => void toggleSaved()}
          className={`absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full shadow-sm transition disabled:opacity-60 ${saved ? 'bg-[#007f79] text-white' : 'bg-white/95 text-[#183638] hover:text-[#007f79]'}`}
        >
          <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="p-4">
        {error && <p role="alert" className="mb-2 text-xs text-red-700">{error}</p>}
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#008f83]"><BadgeCheck size={14} />{listing.verified}</div>
        <Link to={`/units/${listing.id}`} className="text-lg font-bold text-[#183638] hover:text-[#007f79]">{listing.title}</Link>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-[#71807e]"><MapPin size={14} />{listing.area}</p>
        <div className="mt-4 flex items-end justify-between border-t border-[#edf1f0] pt-3">
          <p className="font-black text-[#183638]">{money(listing.rent)}<span className="ml-1 text-xs font-normal text-[#71807e]">/ month</span></p>
          <Link to={`/units/${listing.id}`} className="text-xs font-bold text-[#007f79] hover:underline">View home</Link>
        </div>
      </div>
    </article>
  )
}
