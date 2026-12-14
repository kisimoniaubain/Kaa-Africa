import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { authHeaders, currentUser } from '../lib/session'
import { apiFetch as fetch } from '../lib/api'

type Booking = {
  id: string
  unit_id: string
  tier: string
  status: string
  amount_due: string
  currency: string
  hold_expires_at: string | null
  created_at: string
  unit_code: string
  unit_type: string
  monthly_rent: string
  property_id: string
  name: string
  area: string
  address: string
}

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void fetch('/api/my/bookings', { headers: authHeaders() })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Could not load your bookings')
        if (active) setBookings(data)
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load your bookings')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  if (!currentUser()) {
    return (
      <main className="mx-auto max-w-xl px-5 py-20 text-center">
        <h1 className="text-3xl font-normal text-[#12243F]">Sign in to view your bookings</h1>
        <p className="mt-3 text-[#64748B]">Your reservations and payment status are private to your Kaa Africa account.</p>
        <Link to="/login" className="mt-6 inline-flex rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">Sign in</Link>
      </main>
    )
  }

  return (
    <main className="mx-auto min-h-[70vh] max-w-6xl px-5 py-10 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-normal text-[#0B3E8C]">PROPERTY SEEKER</p>
          <h1 className="mt-2 text-3xl font-normal text-[#B71C1C] sm:text-4xl">My bookings</h1>
          <p className="mt-2 text-sm text-[#64748B]">Review your unit holds, reservation status and next steps.</p>
        </div>
        <Link to="/seeker/dashboard" className="text-sm font-normal text-[#B71C1C] hover:underline">Back to dashboard</Link>
      </div>

      {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p className="mt-8 text-sm text-[#64748B]">Loading bookings...</p> : bookings.length ? (
        <div className="mt-8 space-y-4">
          {bookings.map((booking) => (
            <article key={booking.id} className="rounded-2xl border border-[#D6DEEA] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="rounded-full bg-[#EAF0F8] px-3 py-1 text-xs font-normal text-[#971919]">{booking.status.replace('_', ' ')}</span>
                  <h2 className="mt-3 text-xl font-normal text-[#12243F]">{booking.name} · Unit {booking.unit_code}</h2>
                  <p className="mt-1 text-sm text-[#64748B]">{booking.area}, {booking.address} · {booking.unit_type}</p>
                  <p className="mt-2 text-xs text-[#475569]">{booking.tier.replace('_', ' ')} · Created {new Date(booking.created_at).toLocaleString()}</p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs text-[#64748B]">Amount due</p>
                  <p className="mt-1 text-xl font-normal text-[#12243F]">{booking.currency} {Number(booking.amount_due).toLocaleString()}</p>
                  {booking.hold_expires_at && <p className="mt-1 text-xs text-[#64748B]">Hold expires {new Date(booking.hold_expires_at).toLocaleString()}</p>}
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-3 border-t border-[#D6DEEA] pt-4">
                <Link to={`/units/${booking.unit_id}`} className="rounded-lg border border-[#D6DEEA] px-4 py-2.5 text-sm font-normal text-[#12243F] hover:bg-[#F1F5F9]">View property</Link>
                {booking.status === 'AWAITING_PAYMENT' && <Link to={`/bookings/${booking.id}/checkout`} className="rounded-lg bg-[#B71C1C] px-4 py-2.5 text-sm font-normal text-white hover:bg-[#971919]">Continue checkout</Link>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="mt-8 rounded-2xl border border-dashed border-[#D6DEEA] bg-white px-6 py-16 text-center">
          <h2 className="text-lg font-normal text-[#12243F]">No bookings yet</h2>
          <p className="mt-2 text-sm text-[#64748B]">When you place a viewing hold or deposit booking, its live status will appear here.</p>
          <Link to="/listings" className="mt-5 inline-flex rounded-lg bg-[#B71C1C] px-5 py-3 text-sm font-normal text-white">Browse homes</Link>
        </section>
      )}
    </main>
  )
}
