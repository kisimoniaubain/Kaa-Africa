import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BadgeCheck, Check, MapPin, ShieldCheck } from 'lucide-react'
import { listings, money } from '../data/marketplace'
import { authHeaders, currentUser } from '../lib/session'
import { apiFetch as fetch } from '../lib/api'

type UnitDetails = {
  id: string
  unit_code: string
  unit_type: string
  monthly_rent: string
  deposit_amount: string
  service_fee: string
  status: string
  name: string
  property_description: string | null
  address: string
  area: string | null
  landmarks: string[] | null
  property_type: string
  water_schedule: string | null
  electricity_billing_type: string | null
  garbage_fee: string
  security_fee: string
  wifi_ready: boolean
  parking_available: boolean
  property_status: string
  last_verified_at: string | null
  media_urls: string[]
}

const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)

export function UnitPage() {
  const { unitId, propertyId } = useParams()
  const id = unitId ?? propertyId ?? ''
  const navigate = useNavigate()
  const sampleListing = listings.find((item) => item.id === id) ?? listings[0]
  const [unit, setUnit] = useState<UnitDetails | null>(null)
  const [loading, setLoading] = useState(isUuid(id))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [viewingAt, setViewingAt] = useState('')
  const [viewingMessage, setViewingMessage] = useState('')
  const [enquiryMessage, setEnquiryMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!isUuid(id)) {
      setLoading(false)
      setUnit(null)
      return
    }
    let active = true
    void fetch(`/api/units/${id}`)
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'This rental unit could not be found')
        if (active) setUnit(data)
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load rental unit')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [id])

  async function scheduleViewing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentUser()) {
      navigate('/login')
      return
    }
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const response = await fetch(`/api/units/${id}/viewings`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          requestedAt: new Date(viewingAt).toISOString(),
          message: viewingMessage || undefined,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not request viewing')
      setViewingAt('')
      setViewingMessage('')
      setNotice('Viewing request sent. The property owner will confirm the appointment.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not request viewing')
    } finally {
      setBusy(false)
    }
  }

  async function sendEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentUser()) {
      navigate('/login')
      return
    }
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const response = await fetch(`/api/units/${id}/enquiries`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ message: enquiryMessage }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not send enquiry')
      setEnquiryMessage('')
      setNotice('Your message was sent to the property owner.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send enquiry')
    } finally {
      setBusy(false)
    }
  }

  async function createBooking(tier: 'VIEWING_HOLD' | 'FULL_DEPOSIT') {
    if (!currentUser()) {
      navigate('/login')
      return
    }
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ unitId: id, tier }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not reserve this unit')
      navigate(`/bookings/${data.id}/checkout`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not reserve this unit')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <main className="mx-auto max-w-7xl px-5 py-20 text-[#64748B]">Loading rental details...</main>
  if (error && !unit && isUuid(id)) {
    return <main className="mx-auto max-w-xl px-5 py-20 text-center"><h1 className="text-2xl font-normal text-[#12243F]">Home unavailable</h1><p role="alert" className="mt-3 text-sm text-red-700">{error}</p><Link to="/listings" className="mt-5 inline-flex rounded-lg bg-[#B71C1C] px-4 py-2.5 font-normal text-white">Back to homes</Link></main>
  }

  const title = unit ? `${unit.name} · Unit ${unit.unit_code}` : sampleListing.title
  const area = unit?.area ?? sampleListing.area
  const image = unit?.media_urls?.[0] ?? sampleListing.image
  const rent = unit ? Number(unit.monthly_rent) : sampleListing.rent
  const deposit = unit ? Number(unit.deposit_amount) : sampleListing.deposit
  const availableForActions = Boolean(unit && unit.status === 'VACANT' && unit.property_status !== 'SUSPENDED')

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
      <Link to="/listings" className="mb-5 inline-flex text-sm font-normal text-[#64748B]">Back to listings</Link>
      {(error || notice) && <p role={error ? 'alert' : 'status'} className={`mb-5 rounded-xl p-4 text-sm ${error ? 'bg-red-50 text-red-700' : 'bg-[#EAF0F8] text-[#971919]'}`}>{error || notice}</p>}
      <div className="grid gap-3 overflow-hidden rounded-3xl md:grid-cols-[2fr_1fr]">
        <img src={image} alt={title} className="h-[280px] w-full object-cover md:h-[520px]" />
        <div className="hidden grid-cols-1 gap-3 md:grid">
          {(unit?.media_urls?.slice(1, 3) ?? []).length ? unit!.media_urls.slice(1, 3).map((src) => <img key={src} src={src} alt={title} className="h-[254px] w-full object-cover" />) : <>
            <img src={sampleListing.image} alt="" className="h-[254px] w-full object-cover" />
            <img src={sampleListing.image} alt="" className="h-[254px] w-full object-cover" />
          </>}
        </div>
      </div>
      <div className="grid gap-10 py-9 lg:grid-cols-[1fr_390px]">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-normal text-[#0B3E8C]"><BadgeCheck size={16} />{unit?.last_verified_at ? 'Availability recently checked' : unit ? 'Available now' : 'Featured sample home'}</div>
          <h1 className="text-4xl font-normal tracking-tight text-[#B71C1C]">{title}</h1>
          <p className="mt-2 flex items-center gap-2 text-[#64748B]"><MapPin size={17} />{area}{unit?.address ? ` · ${unit.address}` : ''}</p>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Unit',unit?.unit_type ?? sampleListing.type],['Bath',unit ? `${unit.unit_type}` : 'Details on request'],['Utilities',unit?.wifi_ready ? 'Wi-Fi ready' : 'Ask owner'],['Parking',unit?.parking_available ? 'Available' : 'Confirm']].map(([label,value]) => <div key={label} className="rounded-2xl border border-[#D6DEEA] p-4"><div className="text-xs text-[#64748B]">{label}</div><div className="mt-1 font-normal">{value}</div></div>)}
          </div>
          <section className="mt-10"><h2 className="mb-4 text-xl font-normal">About this home</h2><p className="max-w-2xl leading-7 text-[#64748B]">{unit?.property_description ?? 'A bright, well-maintained residence close to transport, shopping and essential services.'}</p></section>
          <section className="mt-8"><h2 className="mb-4 text-xl font-normal">Utilities &amp; recurring costs</h2><div className="grid gap-3 sm:grid-cols-2">{[
            `Water: ${unit?.water_schedule ?? 'confirm with property owner'}`,
            `Electricity: ${unit?.electricity_billing_type ?? 'confirm with property owner'}`,
            `Garbage: ${unit ? money(Number(unit.garbage_fee)) : 'confirm with property owner'}`,
            `Security: ${unit ? money(Number(unit.security_fee)) : 'confirm with property owner'}`,
            `Wi-Fi: ${unit?.wifi_ready ? 'ready' : 'not confirmed'}`,
            `Parking: ${unit?.parking_available ? 'available' : 'not confirmed'}`,
          ].map((item) => <div key={item} className="flex items-center gap-3 rounded-xl bg-[#EAF0F8] p-4 text-sm"><Check size={16} className="text-[#0B3E8C]" />{item}</div>)}</div></section>

          {unit && availableForActions && (
            <section className="mt-10 grid gap-5 md:grid-cols-2">
              <form onSubmit={scheduleViewing} className="rounded-2xl border border-[#D6DEEA] bg-white p-5">
                <h2 className="text-lg font-normal">Request a viewing</h2>
                <p className="mt-1 text-xs text-[#64748B]">Choose a time at least 30 minutes from now. The owner will confirm.</p>
                <input required type="datetime-local" value={viewingAt} onChange={(event) => setViewingAt(event.target.value)} className="mt-4 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-sm" />
                <textarea value={viewingMessage} onChange={(event) => setViewingMessage(event.target.value)} maxLength={500} placeholder="Optional note for the owner" className="mt-3 min-h-20 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-sm" />
                <button disabled={busy} className="mt-3 w-full rounded-lg bg-[#B71C1C] px-4 py-3 text-sm font-normal text-white disabled:opacity-60">{busy ? 'Sending...' : 'Request viewing'}</button>
              </form>
              <form onSubmit={sendEnquiry} className="rounded-2xl border border-[#D6DEEA] bg-white p-5">
                <h2 className="text-lg font-normal">Ask the property owner</h2>
                <p className="mt-1 text-xs text-[#64748B]">Ask about availability, utilities, costs, or anything else before booking.</p>
                <textarea required minLength={5} maxLength={2000} value={enquiryMessage} onChange={(event) => setEnquiryMessage(event.target.value)} placeholder="Write your message..." className="mt-4 min-h-32 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-sm" />
                <button disabled={busy} className="mt-3 w-full rounded-lg border border-[#B71C1C] px-4 py-3 text-sm font-normal text-[#B71C1C] disabled:opacity-60">{busy ? 'Sending...' : 'Send enquiry'}</button>
              </form>
            </section>
          )}
        </div>

        <aside className="h-fit rounded-3xl border border-[#D6DEEA] bg-white p-6 shadow-[0_16px_40px_rgba(40,70,52,.08)] lg:sticky lg:top-28">
          <p className="text-sm text-[#64748B]">Monthly rent</p><p className="mt-1 text-3xl font-normal">{money(rent)}</p>
          <div className="my-5 border-t border-[#D6DEEA]" />
          <div className="grid gap-3 text-sm"><div className="flex justify-between"><span>Security deposit</span><b>{money(deposit)}</b></div><div className="flex justify-between"><span>Service fee</span><b>{money(unit ? Number(unit.service_fee) : 3500)}</b></div></div>
          {unit && availableForActions ? <>
            <button disabled={busy} onClick={() => void createBooking('VIEWING_HOLD')} className="mt-6 w-full rounded-xl bg-[#0B3E8C] py-4 font-normal text-white disabled:opacity-60">Place temporary hold</button>
            <button disabled={busy} onClick={() => void createBooking('FULL_DEPOSIT')} className="mt-3 w-full rounded-xl border border-[#B71C1C] py-4 font-normal text-[#B71C1C] disabled:opacity-60">Continue with deposit</button>
          </> : <p className="mt-6 rounded-lg bg-[#F8FAFC] p-3 text-sm text-[#475569]">This sample property is for browsing. Live booking and viewing requests are available on landlord-listed units.</p>}
          <p className="mt-4 flex items-center gap-2 text-xs leading-5 text-[#64748B]"><ShieldCheck size={15} />Funds remain protected while a booking is active.</p>
        </aside>
      </div>
    </main>
  )
}
