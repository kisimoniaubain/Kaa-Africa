import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BadgeCheck, MapPin, Search, SlidersHorizontal } from 'lucide-react'
import { listings as sampleListings, type Listing } from '../data/marketplace'
import { ListingCard } from '../components/ListingCard'

type ApiUnit = {
  id: string
  unit_code: string
  unit_type: string
  monthly_rent: number | string
  deposit_amount: number | string
  name: string
  area: string
  address: string
  image_url: string | null
  last_verified_at: string | null
}

export function ListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [area, setArea] = useState(searchParams.get('area') ?? '')
  const [rent, setRent] = useState(searchParams.get('rent') ?? '')
  const [type, setType] = useState(searchParams.get('type') ?? '')
  const [availableUnits, setAvailableUnits] = useState<Listing[] | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let active = true
    void fetch('/api/units')
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Could not load available homes')
        const units = (data as ApiUnit[]).map((unit, index) => ({
          id: unit.id,
          title: `${unit.name} · Unit ${unit.unit_code}`,
          area: unit.area || unit.address,
          rent: Number(unit.monthly_rent),
          deposit: Number(unit.deposit_amount),
          type: unit.unit_type,
          image: unit.image_url || sampleListings[index % sampleListings.length].image,
          verified: unit.last_verified_at ? 'Availability recently checked' : 'Available now',
        }))
        if (active) setAvailableUnits(units)
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError instanceof Error ? requestError.message : 'Could not load available homes')
      })
    return () => { active = false }
  }, [])

  const listings = availableUnits?.length ? availableUnits : sampleListings
  const filtered = useMemo(() => listings.filter((listing) =>
    (!area || listing.area.toLowerCase().includes(area.toLowerCase()) || listing.title.toLowerCase().includes(area.toLowerCase())) &&
    (!rent || listing.rent <= Number(rent)) &&
    (!type || listing.type === type),
  ), [area, listings, rent, type])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const params = new URLSearchParams()
    if (area.trim()) params.set('area', area.trim())
    if (rent) params.set('rent', rent)
    if (type) params.set('type', type)
    setSearchParams(params)
  }

  function clearFilters() {
    setArea('')
    setRent('')
    setType('')
    setSearchParams({})
  }

  return (
    <main className="min-h-[70vh] bg-[#f7faf9]">
      <section className="border-b border-[#e4ecea] bg-white">
        <div className="mx-auto max-w-7xl px-5 py-9 lg:px-8">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#008f83]">Homelo homes</p>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-[#183638] sm:text-4xl">Find a home to rent</h1>
              <p className="mt-2 text-sm text-[#71807e]">Browse verified rental listings and find the right fit.</p>
            </div>
            <div className="hidden items-center gap-2 rounded-full bg-[#e8f5f3] px-4 py-2 text-xs font-bold text-[#007f79] sm:flex"><BadgeCheck size={15} /> Availability checked</div>
          </div>
          <form onSubmit={applyFilters} className="grid gap-2 rounded-2xl border border-[#e1eae8] bg-white p-3 shadow-[0_8px_24px_rgba(24,54,56,.05)] md:grid-cols-[1.4fr_1fr_1fr_auto]">
            <label className="flex items-center gap-3 rounded-xl px-3 focus-within:bg-[#f4f8f7]">
              <MapPin size={18} className="shrink-0 text-[#008f83]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-[#71807e]">Location</span>
                <input value={area} onChange={(event) => setArea(event.target.value)} placeholder="Area, landmark or property" className="w-full bg-transparent py-1 text-sm outline-none placeholder:text-[#94a09f]" />
              </span>
            </label>
            <label className="rounded-xl border-l border-[#e5eceb] px-4 py-2 focus-within:bg-[#f4f8f7]">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-[#71807e]">Bedrooms</span>
              <select value={type} onChange={(event) => setType(event.target.value)} className="w-full bg-transparent py-1 text-sm outline-none">
                <option value="">Any bedrooms</option>
                <option value="Studio">Studio</option>
                <option value="1 Bedroom">1 bedroom</option>
                <option value="2 Bedroom">2 bedrooms</option>
                <option value="3 Bedroom">3 bedrooms</option>
              </select>
            </label>
            <label className="rounded-xl border-l border-[#e5eceb] px-4 py-2 focus-within:bg-[#f4f8f7]">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-[#71807e]">Maximum rent</span>
              <select value={rent} onChange={(event) => setRent(event.target.value)} className="w-full bg-transparent py-1 text-sm outline-none">
                <option value="">Any price</option>
                <option value="50000">KES 50,000</option>
                <option value="80000">KES 80,000</option>
                <option value="100000">KES 100,000</option>
                <option value="150000">KES 150,000</option>
              </select>
            </label>
            <button className="flex items-center justify-center gap-2 rounded-xl bg-[#007f79] px-6 py-3 font-bold text-white transition hover:bg-[#006c67]"><Search size={17} /> Search</button>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#183638]">{filtered.length} {filtered.length === 1 ? 'home' : 'homes'} found</p>
            <p className="mt-1 text-xs text-[#71807e]">Explore homes with clear pricing and recent availability updates.</p>
          </div>
          {loadError && <p role="status" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{loadError} Showing featured sample homes for now.</p>}
          {availableUnits?.length === 0 && !loadError && <p className="mb-5 rounded-xl border border-[#cce5e3] bg-white p-4 text-sm text-[#526b69]">No live rental units are available yet. Showing sample homes while landlords add inventory.</p>}
          <div className="flex items-center gap-3">
            {(area || rent || type) && <button onClick={clearFilters} className="text-sm font-semibold text-[#007f79] hover:underline">Clear filters</button>}
            <span className="flex items-center gap-2 rounded-lg border border-[#dce7e5] bg-white px-3 py-2 text-xs font-semibold text-[#536665]"><SlidersHorizontal size={15} /> Recommended</span>
          </div>
        </div>
        {filtered.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#cbdedb] bg-white px-6 py-16 text-center">
            <h2 className="text-lg font-bold text-[#183638]">No homes match these filters</h2>
            <p className="mt-2 text-sm text-[#71807e]">Try a nearby area or adjust the maximum rent and bedroom filters.</p>
            <button onClick={clearFilters} className="mt-5 rounded-lg bg-[#007f79] px-5 py-3 text-sm font-bold text-white hover:bg-[#006c67]">Clear filters</button>
          </div>
        )}
      </section>
    </main>
  )
}
