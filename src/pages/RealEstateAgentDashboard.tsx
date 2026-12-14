import { useEffect, useState } from 'react'
import { MarketplaceListingDashboard } from '../components/MarketplaceListingDashboard'
import { authHeaders } from '../lib/session'
import { apiFetch as fetch } from '../lib/api'

type Agency = { id: string; name: string; member_role: string } | null

export function RealEstateAgentDashboard() {
  const [agency, setAgency] = useState<Agency>(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    void fetch('/api/my/agency', { headers: authHeaders() })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Could not load agency profile')
        setAgency(data.agency)
      })
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Could not load agency profile'))
      .finally(() => setLoaded(true))
  }, [])

  if (!loaded) return <main className="mx-auto max-w-7xl px-5 py-16 text-[#64748B]">Loading agent dashboard...</main>
  return (
    <>
      {error && <p role="alert" className="mx-auto mt-5 max-w-7xl rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {agency && <div className="mx-auto mt-6 max-w-7xl rounded-xl border border-[#D6DEEA] bg-white p-4 text-sm"><b>{agency.name}</b> · {agency.member_role === 'OWNER' ? 'Agency owner' : 'Agency member'}</div>}
      <MarketplaceListingDashboard
        heading="Real estate agent dashboard"
        description="Manage your property portfolio and enquiries. Agency-owned accounts can share listings with their team."
        agencyId={agency?.id}
      />
    </>
  )
}
