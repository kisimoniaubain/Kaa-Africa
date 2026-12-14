import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { money } from '../data/marketplace'
import { authHeaders, currentUser } from '../lib/session'
import { apiFetch as fetch } from '../lib/api'

export function LandSellerDashboard() {
  const user=currentUser()
  const [items,setItems]=useState<Array<{id:string,title:string,location:string,land_size:string,price:string,status:string}>>([])
  const [title,setTitle]=useState('')
  const [location,setLocation]=useState('')
  const [landSize,setLandSize]=useState('')
  const [price,setPrice]=useState('')
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  async function load() {
    const response=await fetch('/api/my/land-listings',{headers:authHeaders()})
    const data=await response.json()
    if(!response.ok) throw new Error(data.error??'Could not load land listings')
    setItems(data)
  }
  useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:'Could not load listings'))},[])
  async function createListing(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setError('');setNotice('')
    try {
      const response=await fetch('/api/land-listings',{method:'POST',headers:authHeaders(),body:JSON.stringify({title,location,landSize,price:Number(price),currency:'KES'})})
      const data=await response.json()
      if(!response.ok) throw new Error(data.error??'Could not add land listing')
      setTitle('');setLocation('');setLandSize('');setPrice('');setNotice('Land listing submitted for review.')
      await load()
    } catch(e) {setError(e instanceof Error?e.message:'Could not add land listing')}
  }
  if(user?.role!=='LAND_SELLER') return <main className="mx-auto max-w-xl px-5 py-20 text-center"><h1 className="text-3xl font-normal">Land seller account required</h1><p className="mt-3 text-[#64748B]">Register or sign in with a separate land seller account to manage land listings.</p><Link to={user?'/dashboard':'/register'} className="mt-6 inline-block rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">{user?'Go to your dashboard':'Create an account'}</Link></main>
  return <main className="mx-auto max-w-7xl px-5 py-10 lg:px-8"><p className="text-sm font-normal text-[#0B3E8C]">LAND SELLER DASHBOARD</p><h1 className="mt-2 text-4xl font-normal text-[#B71C1C]">Sell land with Kaa Africa</h1><p className="mt-2 text-[#64748B]">This seller account is separate from rental-property landlord accounts.</p>{notice&&<p role="status" className="mt-5 rounded-xl bg-[#EAF0F8] p-4 text-sm">{notice}</p>}{error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}<div className="mt-8 grid gap-6 lg:grid-cols-[380px_1fr]"><form onSubmit={createListing} className="h-fit rounded-3xl border bg-white p-6"><h2 className="mb-5 text-xl font-normal">Add land listing</h2><label className="mb-4 block text-sm font-normal">Listing title<input required value={title} onChange={e=>setTitle(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label><label className="mb-4 block text-sm font-normal">Location<input required value={location} onChange={e=>setLocation(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-normal">Land size<input required value={landSize} onChange={e=>setLandSize(e.target.value)} placeholder="e.g. 1/8 acre" className="mt-2 w-full rounded-xl border p-3 font-normal"/></label><label className="text-sm font-normal">Price (KES)<input required type="number" min="1" value={price} onChange={e=>setPrice(e.target.value)} className="mt-2 w-full rounded-xl border p-3 font-normal"/></label></div><button className="mt-5 rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">Submit for review</button></form><section className="rounded-3xl border bg-white p-6"><h2 className="text-xl font-normal">Your land listings</h2>{items.length?items.map(item=><div key={item.id} className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><div><b>{item.title}</b><p className="text-sm text-[#64748B]">{item.location} - {item.land_size}</p></div><div className="text-right"><b>{money(Number(item.price))}</b><p className="text-xs text-[#64748B]">{item.status}</p></div></div>):<p className="mt-4 text-sm text-[#64748B]">No land listings yet.</p>}</section></div></main>
}
