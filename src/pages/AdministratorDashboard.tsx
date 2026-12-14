import { useEffect, useState } from 'react'
import { authHeaders } from '../lib/session'
import { OwnerDashboard } from './OwnerDashboard'
import { apiFetch as fetch } from '../lib/api'

type ReviewListing = { id: string; title: string; seller_name: string; location: string; price: string; currency: string; status: string }

export function AdministratorDashboard() {
  const [listings, setListings] = useState<ReviewListing[]>([])
  const [error, setError] = useState('')

  async function loadListings() {
    const response = await fetch('/api/admin/property-listings', { headers: authHeaders() })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error ?? 'Could not load listings for review')
    setListings(data)
  }

  useEffect(() => {
    void loadListings().catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Could not load listings for review'))
  }, [])

  async function review(id: string, status: 'APPROVED' | 'REJECTED') {
    setError('')
    try {
      const response = await fetch(`/api/admin/property-listings/${id}/review`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not review listing')
      await loadListings()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not review listing')
    }
  }

  return (
    <>
      <OwnerDashboard />
      <section className="mx-auto max-w-7xl px-5 pb-10 lg:px-8">
        <div className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
          <h2 className="text-2xl font-normal">Property listing approvals</h2>
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
          {listings.filter((listing) => listing.status === 'PENDING_REVIEW').length ? listings.filter((listing) => listing.status === 'PENDING_REVIEW').map((listing) => (
            <article key={listing.id} className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t pt-4">
              <div><b>{listing.title}</b><p className="text-sm text-[#64748B]">{listing.location} · {listing.seller_name} · {listing.currency} {Number(listing.price).toLocaleString()}</p></div>
              <div className="flex gap-2"><button onClick={() => void review(listing.id, 'APPROVED')} className="rounded-lg bg-[#B71C1C] px-4 py-2 text-sm font-normal text-white">Approve</button><button onClick={() => void review(listing.id, 'REJECTED')} className="rounded-lg border px-4 py-2 text-sm font-normal">Reject</button></div>
            </article>
          )) : <p className="mt-4 text-sm text-[#64748B]">No property listings are awaiting review.</p>}
        </div>
      </section>
    </>
  )
}
