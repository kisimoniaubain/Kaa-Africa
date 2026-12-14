import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { authHeaders } from '../lib/session'

type Listing = {
  id: string
  title: string
  listing_type: 'RENT' | 'SALE'
  property_type: string
  location: string
  price: string
  currency: string
  bedrooms: number
  bathrooms: number
  status: string
  enquiry_count: number
}

type Enquiry = {
  id: string
  listing_id: string
  listing_title: string
  message: string
  seeker_name: string
  seeker_email: string
  status: 'NEW' | 'RESPONDED' | 'CLOSED'
}

export function MarketplaceListingDashboard({
  heading,
  description,
  agencyId,
}: {
  heading: string
  description: string
  agencyId?: string
}) {
  const [listings, setListings] = useState<Listing[]>([])
  const [enquiries, setEnquiries] = useState<Enquiry[]>([])
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [propertyType, setPropertyType] = useState('Apartment')
  const [listingType, setListingType] = useState<'RENT' | 'SALE'>('RENT')
  const [price, setPrice] = useState('')
  const [bedrooms, setBedrooms] = useState('1')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [listingResponse, enquiryResponse] = await Promise.all([
      fetch('/api/my/property-listings', { headers: authHeaders() }),
      fetch('/api/my/property-enquiries', { headers: authHeaders() }),
    ])
    const listingData = await listingResponse.json()
    const enquiryData = await enquiryResponse.json()
    if (!listingResponse.ok) throw new Error(listingData.error ?? 'Could not load property listings')
    if (!enquiryResponse.ok) throw new Error(enquiryData.error ?? 'Could not load enquiries')
    setListings(listingData)
    setEnquiries(enquiryData)
  }, [])

  useEffect(() => {
    void load()
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Could not load dashboard'))
      .finally(() => setLoading(false))
  }, [load])

  async function createListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/property-listings', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          title,
          listingType,
          propertyType,
          location,
          price: Number(price),
          currency: 'KES',
          bedrooms: Number(bedrooms),
          ...(agencyId ? { agencyId } : {}),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not create listing')
      setTitle('')
      setLocation('')
      setPrice('')
      setNotice('Listing submitted for administrator review.')
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not create listing')
    }
  }

  async function updateEnquiry(id: string, status: 'RESPONDED' | 'CLOSED') {
    setError('')
    try {
      const response = await fetch(`/api/my/property-enquiries/${id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not update enquiry')
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update enquiry')
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
      <p className="text-sm font-normal text-[#0B3E8C]">HOMelo MARKETPLACE</p>
      <h1 className="mt-2 text-4xl font-normal text-[#B71C1C]">{heading}</h1>
      <p className="mt-2 text-[#64748B]">{description}</p>
      {notice && <p role="status" className="mt-5 rounded-xl bg-[#EAF0F8] p-4 text-sm font-normal text-[#971919]">{notice}</p>}
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[['Total listings', listings.length], ['Published', listings.filter((listing) => listing.status === 'APPROVED').length], ['New enquiries', enquiries.filter((enquiry) => enquiry.status === 'NEW').length]].map(([label, count]) => (
          <div key={label} className="rounded-2xl border border-[#D6DEEA] bg-white p-5">
            <p className="text-sm text-[#64748B]">{label}</p>
            <b className="mt-2 block text-3xl">{count}</b>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[360px_1fr]">
        <form onSubmit={createListing} className="h-fit rounded-3xl border border-[#D6DEEA] bg-white p-6">
          <h2 className="mb-5 text-xl font-normal">Add property listing</h2>
          <label className="mb-4 block text-sm font-normal">Title<input required minLength={3} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal" /></label>
          <label className="mb-4 block text-sm font-normal">Location<input required value={location} onChange={(event) => setLocation(event.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-normal">Listing type<select value={listingType} onChange={(event) => setListingType(event.target.value as 'RENT' | 'SALE')} className="mt-2 w-full rounded-xl border p-3 font-normal"><option value="RENT">For rent</option><option value="SALE">For sale</option></select></label>
            <label className="text-sm font-normal">Property type<select value={propertyType} onChange={(event) => setPropertyType(event.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"><option>Apartment</option><option>House</option><option>Condo</option><option>Land</option><option>Commercial</option></select></label>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="text-sm font-normal">Price (KES)<input required type="number" min="1" value={price} onChange={(event) => setPrice(event.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal" /></label>
            <label className="text-sm font-normal">Bedrooms<input type="number" min="0" max="30" value={bedrooms} onChange={(event) => setBedrooms(event.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal" /></label>
          </div>
          <button className="mt-5 rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">Submit listing</button>
        </form>

        <div className="space-y-6">
          <section className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
            <h2 className="text-xl font-normal">My property listings</h2>
            {loading ? <p className="mt-4 text-sm text-[#64748B]">Loading listings...</p> : listings.length ? listings.map((listing) => (
              <article key={listing.id} className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div><h3 className="font-normal">{listing.title}</h3><p className="text-sm text-[#64748B]">{listing.location} · {listing.bedrooms} bedrooms · {listing.listing_type}</p></div>
                <div className="text-right"><b>{listing.currency} {Number(listing.price).toLocaleString()}</b><p className="text-xs text-[#64748B]">{listing.status.replace('_', ' ')} · {listing.enquiry_count} enquiries</p></div>
              </article>
            )) : <p className="mt-4 text-sm text-[#64748B]">No listings yet. Add your first property above.</p>}
          </section>

          <section className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
            <h2 className="text-xl font-normal">Customer enquiries</h2>
            {enquiries.length ? enquiries.map((enquiry) => (
              <article key={enquiry.id} className="mt-4 border-t pt-4">
                <div className="flex flex-wrap justify-between gap-2"><b>{enquiry.listing_title}</b><span className="text-xs font-normal text-[#B71C1C]">{enquiry.status}</span></div>
                <p className="mt-2 text-sm">{enquiry.message}</p>
                <p className="mt-1 text-xs text-[#64748B]">{enquiry.seeker_name} · {enquiry.seeker_email}</p>
                {enquiry.status !== 'CLOSED' && <div className="mt-3 flex gap-2">
                  {enquiry.status === 'NEW' && <button onClick={() => void updateEnquiry(enquiry.id, 'RESPONDED')} className="rounded-lg bg-[#EAF0F8] px-3 py-2 text-xs font-normal text-[#971919]">Mark responded</button>}
                  <button onClick={() => void updateEnquiry(enquiry.id, 'CLOSED')} className="rounded-lg border px-3 py-2 text-xs font-normal">Close enquiry</button>
                </div>}
              </article>
            )) : <p className="mt-4 text-sm text-[#64748B]">Enquiries will appear here when customers contact you.</p>}
          </section>
        </div>
      </div>
    </main>
  )
}
