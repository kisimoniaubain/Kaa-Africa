import { Link, useNavigate, useParams } from 'react-router-dom'
import { BadgeCheck, Check, MapPin, ShieldCheck } from 'lucide-react'
import { listings, money } from '../data/marketplace'

export function UnitPage() {
  const { unitId } = useParams()
  const navigate = useNavigate()
  const listing = listings.find((item) => item.id === unitId) ?? listings[0]
  return (
    <main className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
      <Link to="/listings" className="mb-5 inline-flex text-sm font-bold text-[#617066]">Back to listings</Link>
      <div className="grid gap-3 overflow-hidden rounded-3xl md:grid-cols-[2fr_1fr]">
        <img src={listing.image} alt={listing.title} className="h-[280px] w-full object-cover md:h-[520px]"/>
        <div className="hidden grid-cols-1 gap-3 md:grid">
          <img src="https://images.unsplash.com/photo-1560185007-c5ca9d2c014d?auto=format&fit=crop&w=700&q=85" alt="Living area" className="h-[254px] w-full object-cover"/>
          <img src="https://images.unsplash.com/photo-1560185127-6ed189bf02f4?auto=format&fit=crop&w=700&q=85" alt="Bedroom" className="h-[254px] w-full object-cover"/>
        </div>
      </div>
      <div className="grid gap-10 py-9 lg:grid-cols-[1fr_390px]">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-[#008f83]"><BadgeCheck size={16}/>{listing.verified}</div>
          <h1 className="text-4xl font-black tracking-tight text-[#007f79]">{listing.title}</h1>
          <p className="mt-2 flex items-center gap-2 text-[#748076]"><MapPin size={17}/>{listing.area}</p>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Bed',listing.type],['Bath','2 bathrooms'],['Size','95 m2'],['Parking','Included']].map(([label,value]) => <div key={label} className="rounded-2xl border border-[#cce5e3] p-4"><div className="text-xs text-[#748076]">{label}</div><div className="mt-1 font-bold">{value}</div></div>)}
          </div>
          <section className="mt-10"><h2 className="mb-4 text-xl font-black">About this home</h2><p className="max-w-2xl leading-7 text-[#617066]">A bright, well-maintained residence close to transport, shopping and essential services. Freshly verified and ready for a secure Homelo booking.</p></section>
          <section className="mt-8"><h2 className="mb-4 text-xl font-black">Utilities & recurring costs</h2><div className="grid gap-3 sm:grid-cols-2">{['Water: scheduled 6am to 6pm','Electricity: prepaid/postpaid','Garbage: included','Security: KES 1,500/month','Wi-Fi: fiber ready','Parking: 1 allocated bay'].map((item) => <div key={item} className="flex items-center gap-3 rounded-xl bg-[#e5f6f5] p-4 text-sm"><Check size={16} className="text-[#008f83]"/>{item}</div>)}</div></section>
        </div>
        <aside className="h-fit rounded-3xl border border-[#cce5e3] bg-white p-6 shadow-[0_16px_40px_rgba(40,70,52,.08)] lg:sticky lg:top-28">
          <p className="text-sm text-[#748076]">Monthly rent</p><p className="mt-1 text-3xl font-black">{money(listing.rent)}</p>
          <div className="my-5 border-t border-[#cce5e3]"/>
          <div className="grid gap-3 text-sm"><div className="flex justify-between"><span>Security deposit</span><b>{money(listing.deposit)}</b></div><div className="flex justify-between"><span>Service fee</span><b>{money(3500)}</b></div></div>
          <button onClick={() => navigate('/bookings/demo-booking/checkout')} className="mt-6 w-full rounded-xl bg-[#00a89d] py-4 font-bold text-white">Lock for viewing</button>
          <button onClick={() => navigate('/bookings/demo-booking/checkout')} className="mt-3 w-full rounded-xl border border-[#007f79] py-4 font-bold text-[#007f79]">Pay full deposit</button>
          <p className="mt-4 flex items-center gap-2 text-xs leading-5 text-[#748076]"><ShieldCheck size={15}/> Funds stay protected until handover.</p>
        </aside>
      </div>
    </main>
  )
}
