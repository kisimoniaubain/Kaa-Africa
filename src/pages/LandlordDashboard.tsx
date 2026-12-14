import { useEffect, useState, type FormEvent } from 'react'
import { authHeaders, currentUser, type HomeloUser } from '../lib/session'

type ViewingRequest = {
  id: string
  requested_at: string
  status: string
  message: string | null
  tenant_name: string
  tenant_email: string
  name: string
  area: string
  unit_code: string
}

type UnitEnquiry = {
  id: string
  unit_id: string
  message: string
  status: string
  tenant_name: string
  tenant_email: string
  property_name: string
  area: string
  unit_code: string
}

export function LandlordDashboard({user=currentUser()}: {user:HomeloUser|null}) {
  const [properties,setProperties]=useState<Array<{id:string,name:string,address:string,area:string,unit_count:number}>>([])
  const [propertyName,setPropertyName]=useState('')
  const [propertyAddress,setPropertyAddress]=useState('')
  const [area,setArea]=useState('')
  const [propertyType,setPropertyType]=useState('Apartment')
  const [selectedProperty,setSelectedProperty]=useState('')
  const [unitCode,setUnitCode]=useState('')
  const [unitType,setUnitType]=useState('1 Bedroom')
  const [rent,setRent]=useState('')
  const [deposit,setDeposit]=useState('')
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(true)
  const [viewingRequests,setViewingRequests]=useState<ViewingRequest[]>([])
  const [unitEnquiries,setUnitEnquiries]=useState<UnitEnquiry[]>([])
  const [replyDrafts,setReplyDrafts]=useState<Record<string,string>>({})
  async function loadProperties() {
    if(!localStorage.getItem('homelo.token')) return
    try {
      const response=await fetch('/api/my/properties',{headers:authHeaders()})
      const data=await response.json()
      if(!response.ok) throw new Error(data.error??'Could not load properties')
      setProperties(data)
    } catch(requestError) {
      setError(requestError instanceof Error?requestError.message:'Could not load properties')
    } finally {setLoading(false)}
  }
  useEffect(()=>{void loadProperties()},[])
  async function loadInbox() {
    const [viewingsResponse,enquiriesResponse]=await Promise.all([
      fetch('/api/my/viewing-requests',{headers:authHeaders()}),
      fetch('/api/my/unit-enquiries',{headers:authHeaders()}),
    ])
    const [viewingsData,enquiriesData]=await Promise.all([viewingsResponse.json(),enquiriesResponse.json()])
    if(!viewingsResponse.ok) throw new Error(viewingsData.error??'Could not load viewing requests')
    if(!enquiriesResponse.ok) throw new Error(enquiriesData.error??'Could not load tenant enquiries')
    setViewingRequests(viewingsData)
    setUnitEnquiries(enquiriesData)
  }
  useEffect(()=>{void loadInbox().catch(requestError=>setError(requestError instanceof Error?requestError.message:'Could not load tenant requests'))},[])
  async function updateViewing(id:string,status:'CONFIRMED'|'DECLINED') {
    setError('')
    try {
      const response=await fetch(`/api/my/viewing-requests/${id}`,{method:'PATCH',headers:authHeaders(),body:JSON.stringify({status})})
      const data=await response.json()
      if(!response.ok) throw new Error(data.error??'Could not update viewing request')
      setViewingRequests(current=>current.map(viewing=>viewing.id===id?{...viewing,status:data.status}:viewing))
    } catch(requestError) {setError(requestError instanceof Error?requestError.message:'Could not update viewing request')}
  }
  async function replyToEnquiry(event:FormEvent<HTMLFormElement>,id:string) {
    event.preventDefault();setError('');setNotice('')
    try {
      const response=await fetch(`/api/my/unit-enquiries/${id}`,{method:'PATCH',headers:authHeaders(),body:JSON.stringify({responseMessage:replyDrafts[id]})})
      const data=await response.json()
      if(!response.ok) throw new Error(data.error??'Could not reply to enquiry')
      setUnitEnquiries(current=>current.map(enquiry=>enquiry.id===id?{...enquiry,status:data.status,response_message:data.response_message}:enquiry))
      setReplyDrafts(current=>({...current,[id]:''}))
      setNotice('Your reply was sent to the renter.')
    } catch(requestError) {setError(requestError instanceof Error?requestError.message:'Could not reply to enquiry')}
  }
  async function createProperty(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setError('');setNotice('')
    try {
      const response=await fetch('/api/properties',{method:'POST',headers:authHeaders(),body:JSON.stringify({name:propertyName,address:propertyAddress,area,propertyType})})
      const data=await response.json()
      if(!response.ok) throw new Error(data.error??'Could not create property')
      setPropertyName('');setPropertyAddress('');setArea('')
      setNotice('Property created. Add your first unit below.')
      await loadProperties()
      setSelectedProperty(data.id)
    } catch(requestError) {setError(requestError instanceof Error?requestError.message:'Could not create property')}
  }
  async function createUnit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setError('');setNotice('')
    try {
      const response=await fetch(`/api/properties/${selectedProperty}/units`,{method:'POST',headers:authHeaders(),body:JSON.stringify({unitCode,unitType,monthlyRent:Number(rent),depositAmount:Number(deposit),serviceFee:0})})
      const data=await response.json()
      if(!response.ok) throw new Error(data.error??'Could not add unit')
      setUnitCode('');setNotice(`Unit ${data.unit_code} added.`);await loadProperties()
    } catch(requestError) {setError(requestError instanceof Error?requestError.message:'Could not add unit')}
  }
  return (
    <main className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
      <p className="text-sm font-normal text-[#0B3E8C]">LANDLORD DASHBOARD</p><h1 className="mt-2 text-4xl font-normal text-[#B71C1C]">Welcome, {user?.fullName??'Landlord'}</h1>
      <p className="mt-2 text-[#64748B]">Manage your rental properties and units from your landlord account.</p>
      {notice&&<p role="status" className="mt-5 rounded-xl bg-[#EAF0F8] p-4 text-sm font-normal text-[#971919]">{notice}</p>}
      {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <form onSubmit={createProperty} className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
          <h2 className="mb-5 text-xl font-normal">Register a rental property</h2>
          <label className="mb-4 block text-sm font-normal">Property name<input required value={propertyName} onChange={e=>setPropertyName(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label>
          <label className="mb-4 block text-sm font-normal">Street address<input required value={propertyAddress} onChange={e=>setPropertyAddress(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-normal">Area / city<input required value={area} onChange={e=>setArea(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label><label className="text-sm font-normal">Property type<select value={propertyType} onChange={e=>setPropertyType(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"><option>Apartment</option><option>House</option><option>Condo</option><option>Other</option></select></label></div>
          <button className="mt-5 rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">Register property</button>
        </form>
        <form onSubmit={createUnit} className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
          <h2 className="mb-5 text-xl font-normal">Add a rental unit</h2>
          <label className="mb-4 block text-sm font-normal">Property<select required value={selectedProperty} onChange={e=>setSelectedProperty(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"><option value="">Choose your property</option>{properties.map(property=><option key={property.id} value={property.id}>{property.name}  -  {property.area}</option>)}</select></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-normal">Unit code<input required value={unitCode} onChange={e=>setUnitCode(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label><label className="text-sm font-normal">Unit type<select value={unitType} onChange={e=>setUnitType(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"><option>Studio</option><option>1 Bedroom</option><option>2 Bedroom</option><option>3 Bedroom</option><option>Other</option></select></label></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-normal">Monthly rent (KES)<input required type="number" min="1" value={rent} onChange={e=>setRent(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label><label className="text-sm font-normal">Deposit (KES)<input required type="number" min="0" value={deposit} onChange={e=>setDeposit(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label></div>
          <button disabled={!properties.length} className="mt-5 rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white disabled:opacity-50">Add unit</button>
        </form>
      </div>
      <section className="mt-8 rounded-3xl border border-[#D6DEEA] bg-white p-6"><h2 className="text-xl font-normal">Your properties</h2>{loading?<p className="mt-4 text-sm text-[#64748B]">Loading properties...</p>:properties.length?properties.map(property=><div key={property.id} className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><div><b>{property.name}</b><p className="text-sm text-[#64748B]">{property.address}, {property.area}</p></div><span className="rounded-full bg-[#EAF0F8] px-3 py-2 text-sm font-normal">{property.unit_count} units</span></div>):<p className="mt-4 text-sm text-[#64748B]">No properties yet. Register your first rental property above.</p>}</section>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
          <h2 className="text-xl font-normal">Viewing requests</h2>
          {viewingRequests.length?viewingRequests.map(viewing=><article key={viewing.id} className="mt-4 border-t pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><b>{viewing.name} · Unit {viewing.unit_code}</b><p className="mt-1 text-sm text-[#64748B]">{viewing.area} · {new Date(viewing.requested_at).toLocaleString()}</p><p className="mt-1 text-xs text-[#64748B]">{viewing.tenant_name} · {viewing.tenant_email}</p>{viewing.message&&<p className="mt-2 text-sm">{viewing.message}</p>}</div><span className="text-xs font-normal text-[#B71C1C]">{viewing.status}</span></div>
            {viewing.status==='REQUESTED'&&<div className="mt-3 flex gap-2"><button onClick={()=>void updateViewing(viewing.id,'CONFIRMED')} className="rounded-lg bg-[#B71C1C] px-3 py-2 text-sm font-normal text-white">Confirm</button><button onClick={()=>void updateViewing(viewing.id,'DECLINED')} className="rounded-lg border px-3 py-2 text-sm font-normal">Decline</button></div>}
          </article>):<p className="mt-4 text-sm text-[#64748B]">New viewing requests will appear here.</p>}
        </section>
        <section className="rounded-3xl border border-[#D6DEEA] bg-white p-6">
          <h2 className="text-xl font-normal">Tenant enquiries</h2>
          {unitEnquiries.length?unitEnquiries.map(enquiry=><article key={enquiry.id} className="mt-4 border-t pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><b>{enquiry.property_name} · Unit {enquiry.unit_code}</b><span className="text-xs font-normal text-[#B71C1C]">{enquiry.status}</span></div>
            <p className="mt-1 text-sm text-[#64748B]">{enquiry.tenant_name} · {enquiry.tenant_email}</p><p className="mt-2 text-sm">{enquiry.message}</p>
            {enquiry.status==='NEW'?<form onSubmit={event=>void replyToEnquiry(event,enquiry.id)} className="mt-3"><textarea required minLength={2} maxLength={2000} value={replyDrafts[enquiry.id]??''} onChange={event=>setReplyDrafts(current=>({...current,[enquiry.id]:event.target.value}))} placeholder="Write a reply..." className="w-full rounded-xl border p-3 text-sm"/><button className="mt-2 rounded-lg bg-[#B71C1C] px-3 py-2 text-sm font-normal text-white">Send reply</button></form>:null}
          </article>):<p className="mt-4 text-sm text-[#64748B]">Renter messages will appear here.</p>}
        </section>
      </div>
    </main>
  )
}
