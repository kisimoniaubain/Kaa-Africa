import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, BadgeCheck, BedDouble, CheckCircle2, KeyRound, MapPin, Search, ShieldCheck } from 'lucide-react'
import { listings } from '../data/marketplace'
import { ListingCard } from '../components/ListingCard'

const neighborhoods = [
  {
    name: 'Kilimani',
    image: listings[1].image,
    description: 'Apartments and city living',
  },
  {
    name: 'Westlands',
    image: listings[0].image,
    description: 'Homes close to everything',
  },
  {
    name: 'Karen',
    image: listings[3].image,
    description: 'More room to feel at home',
  },
  {
    name: 'Nyali',
    image: listings[2].image,
    description: 'Coastal homes by the ocean',
  },
]

const trustFeatures = [
  { icon: ShieldCheck, title: 'Protected booking', detail: 'Deposits stay protected until handover.' },
  { icon: BadgeCheck, title: 'Availability checked', detail: 'See recent listing verification updates.' },
  { icon: CheckCircle2, title: 'Clear costs', detail: 'Know rent and recurring fees before you book.' },
]

const steps = [
  { icon: Search, title: 'Explore homes', detail: 'Search by area, monthly budget, and the space you need.' },
  { icon: BedDouble, title: 'Arrange a viewing', detail: 'Choose a viewing hold or continue with a deposit booking.' },
  { icon: KeyRound, title: 'Move in with confidence', detail: 'Confirm the physical handover when you receive the keys.' },
]

export function HomePage() {
  const navigate = useNavigate()
  const [location, setLocation] = useState('')
  const [maxRent, setMaxRent] = useState('')
  const [bedrooms, setBedrooms] = useState('')

  function searchHomes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const params = new URLSearchParams()
    if (location.trim()) params.set('area', location.trim())
    if (maxRent) params.set('rent', maxRent)
    if (bedrooms) params.set('type', bedrooms)
    navigate(`/listings${params.size ? `?${params.toString()}` : ''}`)
  }

  return (
    <main>
      <section className="relative isolate flex min-h-[600px] items-center justify-center overflow-hidden bg-[#12243F] text-white lg:min-h-[640px]">
        <img
          src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2200&q=90"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#12243F]/75 via-[#12243F]/65 to-[#12243F]/90" />
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center px-5 py-14 text-center lg:px-8">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-normal tracking-wide text-white backdrop-blur sm:text-sm">
            <BadgeCheck size={16} className="text-[#9CB2D4]" />
            A more confident way to rent
          </div>
          <h1 className="max-w-3xl text-4xl font-normal leading-tight tracking-[-0.025em] sm:text-5xl lg:text-6xl">
            Find your next home in Kenya
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/85 sm:text-base">
            Discover available homes, compare clear monthly costs, and book with confidence across Nairobi and beyond.
          </p>

          <div className="mt-9 w-full max-w-6xl rounded-2xl bg-white p-3 text-left shadow-[0_24px_70px_rgba(0,0,0,.3)] sm:p-4">
            <div className="flex items-center gap-2 border-b border-[#D6DEEA] px-1 pb-3">
              <span className="rounded-lg bg-[#B71C1C] px-5 py-2.5 text-sm font-normal text-white">Rent</span>
              <Link to="/dashboard" className="rounded-lg px-4 py-2.5 text-sm font-normal text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#B71C1C]">List a property</Link>
            </div>
            <form onSubmit={searchHomes} className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-[1.7fr_1fr_1fr_auto]">
              <label className="min-w-0 px-1">
                <span className="mb-1 block text-xs font-normal text-[#475569]">Location</span>
                <span className="flex h-12 items-center gap-2 rounded-lg border border-[#D6DEEA] px-3 focus-within:border-[#0B3E8C] focus-within:ring-2 focus-within:ring-[#0B3E8C]/15">
                  <MapPin size={18} className="shrink-0 text-[#0B3E8C]" />
                  <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Area, landmark or city" className="w-full min-w-0 bg-transparent text-sm text-[#12243F] outline-none placeholder:text-[#64748B]" />
                </span>
              </label>
              <label className="min-w-0 px-1">
                <span className="mb-1 block text-xs font-normal text-[#475569]">Bedrooms</span>
                <select value={bedrooms} onChange={(event) => setBedrooms(event.target.value)} className="h-12 w-full rounded-lg border border-[#D6DEEA] bg-white px-3 text-sm text-[#12243F] outline-none focus:border-[#0B3E8C] focus:ring-2 focus:ring-[#0B3E8C]/15">
                  <option value="">Any bedrooms</option>
                  <option value="Studio">Studio</option>
                  <option value="1 Bedroom">1 bedroom</option>
                  <option value="2 Bedroom">2 bedrooms</option>
                  <option value="3 Bedroom">3 bedrooms</option>
                </select>
              </label>
              <label className="min-w-0 px-1">
                <span className="mb-1 block text-xs font-normal text-[#475569]">Maximum monthly rent</span>
                <select value={maxRent} onChange={(event) => setMaxRent(event.target.value)} className="h-12 w-full rounded-lg border border-[#D6DEEA] bg-white px-3 text-sm text-[#12243F] outline-none focus:border-[#0B3E8C] focus:ring-2 focus:ring-[#0B3E8C]/15">
                  <option value="">Any price</option>
                  <option value="50000">Up to KES 50,000</option>
                  <option value="80000">Up to KES 80,000</option>
                  <option value="100000">Up to KES 100,000</option>
                  <option value="150000">Up to KES 150,000</option>
                </select>
              </label>
              <button className="mt-5 flex h-12 items-center justify-center gap-2 rounded-lg bg-[#B71C1C] px-7 text-sm font-normal text-white transition hover:bg-[#971919] sm:col-span-2 lg:col-span-1">
                <Search size={18} /> Search homes
              </button>
            </form>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-white/90 sm:text-sm">
            <span className="mr-1 font-normal">Popular areas:</span>
            {neighborhoods.map(({ name }) => (
              <button key={name} onClick={() => navigate(`/listings?area=${encodeURIComponent(name)}`)} className="rounded-full border border-white/35 px-3 py-1.5 transition hover:bg-white/15">
                {name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-[#D6DEEA] bg-white">
        <div className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:grid-cols-3 lg:px-8">
          {trustFeatures.map(({ icon: FeatureIcon, title, detail }) => (
            <div key={title} className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#EAF0F8] text-[#B71C1C]"><FeatureIcon size={20} /></span>
              <span>
                <span className="block text-sm font-normal text-[#12243F]">{title}</span>
                <span className="mt-0.5 block text-xs text-[#64748B]">{detail}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14 lg:px-8 lg:py-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-normal uppercase tracking-[.15em] text-[#0B3E8C]">Homes to explore</p>
            <h2 className="mt-1 text-2xl font-normal tracking-tight text-[#12243F] sm:text-3xl">Featured rentals</h2>
          </div>
          <Link to="/listings" className="inline-flex items-center gap-2 text-sm font-normal text-[#B71C1C] transition hover:text-[#7F1515]">
            Browse all homes <ArrowRight size={17} />
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.slice(0, 3).map((listing) => <ListingCard key={listing.id} listing={listing} />)}
        </div>
      </section>

      <section id="popular-areas" className="bg-[#F1F5F9] py-14 lg:py-16">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-normal uppercase tracking-[.15em] text-[#0B3E8C]">Explore by location</p>
              <h2 className="mt-1 text-2xl font-normal tracking-tight text-[#12243F] sm:text-3xl">Find a neighborhood that fits</h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-[#475569]">Browse available rentals in popular neighborhoods and coastal communities.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {neighborhoods.map(({ name, image, description }) => (
              <Link key={name} to={`/listings?area=${encodeURIComponent(name)}`} className="group relative isolate aspect-[4/3] overflow-hidden rounded-xl bg-[#12243F] shadow-sm">
                <img src={image} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[#12243F]/90 via-[#12243F]/20 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <span className="block text-lg font-normal">{name}</span>
                  <span className="mt-1 block text-xs text-white/80">{description}</span>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-normal text-[#9CB2D4]">Browse homes <ArrowRight size={14} /></span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-14 lg:px-8 lg:py-16">
        <div className="mx-auto mb-9 max-w-2xl text-center">
          <p className="text-xs font-normal uppercase tracking-[.15em] text-[#0B3E8C]">Simple and transparent</p>
          <h2 className="mt-1 text-2xl font-normal tracking-tight text-[#12243F] sm:text-3xl">A smoother move, step by step</h2>
          <p className="mt-3 text-sm leading-6 text-[#475569]">Search available homes, book securely, and confirm the handover when you are ready.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {steps.map(({ icon: StepIcon, title, detail }, index) => (
            <article key={title} className="rounded-xl border border-[#D6DEEA] bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-lg bg-[#EAF0F8] text-[#B71C1C]"><StepIcon size={21} /></span>
                <span className="text-3xl font-normal text-[#D6DEEA]">0{index + 1}</span>
              </div>
              <h3 className="text-lg font-normal text-[#12243F]">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-[#64748B]">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-[#EAF0F8]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 px-5 py-10 sm:flex-row sm:items-center lg:px-8">
          <div>
            <h2 className="text-xl font-normal text-[#12243F] sm:text-2xl">Have a home to rent?</h2>
            <p className="mt-1 text-sm text-[#475569]">Manage your rental property and units with Kaa Africa.</p>
          </div>
          <Link to="/dashboard" className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#B71C1C] px-5 py-3 text-sm font-normal text-white transition hover:bg-[#971919]">
            List your property <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  )
}
