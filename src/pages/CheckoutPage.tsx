import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock3 } from 'lucide-react'
import { listings, money } from '../data/marketplace'

export function CheckoutPage() {
  const [method, setMethod] = useState<'mpesa'|'card'>('mpesa')
  const [paid, setPaid] = useState(false)
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[1fr_380px] lg:px-8">
      <div><Link to="/units/westlands-a4" className="text-sm font-bold">Back to property</Link><h1 className="mt-6 text-3xl font-black text-[#007f79]">Secure checkout</h1><div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#e5f6f5] p-4 text-sm"><Clock3 size={18}/><b>Unit held for 01:27:42</b><span className="ml-auto text-[#008f83]">Active hold</span></div>
        <h2 className="mt-8 mb-4 font-bold">Choose a payment method</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <button onClick={() => setMethod('mpesa')} className={`rounded-2xl border p-5 text-left ${method==='mpesa'?'border-[#007f79] ring-2 ring-[#007f79]/10':'border-[#cce5e3]'}`}><b>M-Pesa</b><p className="mt-1 text-sm text-[#748076]">STK Push to your phone</p></button>
          <button onClick={() => setMethod('card')} className={`rounded-2xl border p-5 text-left ${method==='card'?'border-[#007f79] ring-2 ring-[#007f79]/10':'border-[#cce5e3]'}`}><b>Card / PayPal</b><p className="mt-1 text-sm text-[#748076]">International checkout</p></button>
        </div>
        {method==='mpesa' ? <label className="mt-5 block text-sm font-bold">M-Pesa phone number<input className="mt-2 w-full rounded-xl border border-[#cce5e3] px-4 py-4 outline-none" placeholder="2547XXXXXXXX"/></label> : <input className="mt-5 w-full rounded-xl border border-[#cce5e3] px-4 py-4" placeholder="Email for secure checkout"/>}
        <button onClick={() => setPaid(true)} className="mt-6 w-full rounded-xl bg-[#007f79] py-4 font-bold text-white">{paid?'Payment initiated':'Pay securely'}</button>
        {paid && <div className="mt-4 rounded-xl bg-[#e5f6f5] p-4 text-sm"><b>Check your phone.</b> Confirm the Homelo payment prompt. Funds remain in escrow until handover.</div>}
      </div>
      <aside className="h-fit rounded-3xl border border-[#cce5e3] bg-white p-6"><h2 className="font-black">Booking summary</h2><div className="mt-5 flex gap-3"><img src={listings[0].image} alt="" className="h-20 w-20 rounded-xl object-cover"/><div><b>{listings[0].title}</b><p className="mt-1 text-sm text-[#748076]">{listings[0].area}</p></div></div><div className="my-5 border-t"/><div className="grid gap-3 text-sm"><div className="flex justify-between"><span>Security deposit</span><b>{money(85000)}</b></div><div className="flex justify-between"><span>First rent</span><b>{money(85000)}</b></div><div className="flex justify-between"><span>Service fee</span><b>{money(3500)}</b></div></div><div className="mt-5 flex justify-between border-t pt-5 text-lg font-black"><span>Total</span><span>{money(173500)}</span></div></aside>
    </main>
  )
}
