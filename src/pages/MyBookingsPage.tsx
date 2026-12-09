import { useState } from 'react'
import { BadgeCheck } from 'lucide-react'
import { listings, money } from '../data/marketplace'

export function MyBookingsPage() {
  const [code,setCode]=useState('')
  const [confirmed,setConfirmed]=useState(false)
  return (
    <main className="mx-auto max-w-6xl px-5 py-10 lg:px-8">
      <h1 className="text-4xl font-black tracking-tight text-[#007f79]">My bookings</h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="rounded-3xl border border-[#cce5e3] bg-white p-5">
          <div className="flex flex-col gap-5 sm:flex-row"><img src={listings[0].image} alt="" className="h-48 w-full rounded-2xl object-cover sm:h-40 sm:w-44"/><div className="flex-1"><span className="rounded-full bg-[#e5f6f5] px-3 py-1 text-xs font-bold text-[#006b63]">HELD IN ESCROW</span><h2 className="mt-3 text-xl font-black">{listings[0].title}</h2><p className="mt-1 text-sm text-[#748076]">{listings[0].area}</p><div className="mt-5 flex gap-5 text-sm"><div><span className="text-[#748076]">Deposit</span><b className="block">{money(85000)}</b></div><div><span className="text-[#748076]">Hold ends</span><b className="block">Confirmed</b></div></div></div></div>
          <div className="mt-5 grid gap-3 border-t border-[#cce5e3] pt-5 sm:grid-cols-3"><button className="rounded-xl border py-3 text-sm font-bold">View receipt</button><button className="rounded-xl border py-3 text-sm font-bold">Tenancy agreement</button><button className="rounded-xl border py-3 text-sm font-bold">Open dispute</button></div>
        </div>
        <aside className="h-fit rounded-3xl bg-[#007f79] p-6 text-white">
          <div className="mb-5 grid h-12 w-12 place-items-center rounded-full bg-[#00b8cf] text-[#007f79]"><BadgeCheck/></div>
          <h2 className="text-xl font-black">Confirm physical handover</h2><p className="mt-2 text-sm leading-6 text-white/65">Enter the 4-digit code provided by the landlord or caretaker after receiving the keys.</p>
          {confirmed ? <div className="mt-5 rounded-xl bg-[#00b8cf] p-4 font-bold text-[#007f79]">Handover confirmed. Payout queued.</div> : <><input value={code} onChange={(e)=>setCode(e.target.value.replace(/\D/g,'').slice(0,4))} inputMode="numeric" placeholder="4-digit code" className="mt-5 w-full rounded-xl px-4 py-4 text-center text-xl font-black tracking-[.5em] text-[#007f79] outline-none"/><button onClick={()=>code.length===4&&setConfirmed(true)} className="mt-3 w-full rounded-xl bg-[#00a89d] py-4 font-bold">Confirm handover</button></>}
        </aside>
      </div>
    </main>
  )
}
