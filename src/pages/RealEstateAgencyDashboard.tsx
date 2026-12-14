import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { authHeaders } from '../lib/session'
import { MarketplaceListingDashboard } from '../components/MarketplaceListingDashboard'
import { apiFetch as fetch } from '../lib/api'

type Member = { id: string; full_name: string; email: string; member_role: string }

export function RealEstateAgencyDashboard() {
  const [members, setMembers] = useState<Member[]>([])
  const [email, setEmail] = useState('')
  const [agencyName, setAgencyName] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const loadMembers = useCallback(async () => {
    const [membersResponse, agencyResponse] = await Promise.all([
      fetch('/api/my/agency/members', { headers: authHeaders() }),
      fetch('/api/my/agency', { headers: authHeaders() }),
    ])
    const membersData = await membersResponse.json()
    const agencyData = await agencyResponse.json()
    if (!membersResponse.ok) throw new Error(membersData.error ?? 'Could not load agency members')
    if (!agencyResponse.ok) throw new Error(agencyData.error ?? 'Could not load agency profile')
    setMembers(membersData)
    setAgencyName(agencyData.agency?.name ?? 'Your agency')
  }, [])

  useEffect(() => {
    void loadMembers()
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Could not load agency dashboard'))
      .finally(() => setLoading(false))
  }, [loadMembers])

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/my/agency/members', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ email }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not add agent')
      setEmail('')
      setNotice('Agent added to your agency.')
      await loadMembers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not add agent')
    }
  }

  async function removeMember(id: string) {
    setError('')
    try {
      const response = await fetch(`/api/my/agency/members/${id}`, { method: 'DELETE', headers: authHeaders() })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error ?? 'Could not remove agent')
      }
      await loadMembers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not remove agent')
    }
  }

  return (
    <>
      <section className="mx-auto mt-8 max-w-7xl px-5 lg:px-8">
        <div className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
          <p className="text-sm font-normal text-[#0B3E8C]">REAL ESTATE AGENCY</p>
          <h1 className="mt-2 text-3xl font-normal text-[#B71C1C]">{agencyName}</h1>
          {notice && <p role="status" className="mt-4 rounded-xl bg-[#EAF0F8] p-3 text-sm text-[#971919]">{notice}</p>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <form onSubmit={addMember} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Agent account email" className="min-w-0 flex-1 rounded-xl border p-3" />
            <button className="rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">Add agent</button>
          </form>
          <div className="mt-5 divide-y">
            {loading ? <p className="py-4 text-sm text-[#64748B]">Loading team...</p> : members.map((member) => (
              <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div><b>{member.full_name}</b><p className="text-sm text-[#64748B]">{member.email} · {member.member_role}</p></div>
                {member.member_role === 'AGENT' && <button onClick={() => void removeMember(member.id)} className="rounded-lg border px-3 py-2 text-sm font-normal">Remove</button>}
              </div>
            ))}
          </div>
        </div>
      </section>
      <MarketplaceListingDashboard
        heading="Agency listings and enquiries"
        description="Manage properties on behalf of your agency and follow up on customer enquiries."
      />
    </>
  )
}
