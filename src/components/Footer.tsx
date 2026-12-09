import logo from '../assets/logo.png'

export function Footer() {
  return (
    <footer className="mt-20 border-t border-[#c8e5e3] bg-[#007f79] text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-4 lg:px-8">
        <div><img src={logo} alt="Homelo rental map" className="mb-4 h-14 w-auto object-contain"/><p className="max-w-xs text-sm text-white/80">Rent with confidence. Hold, pay and move in with every step protected.</p></div>
        {['Rent', 'Host', 'Support'].map((group) => (
          <div key={group}>
            <div className="mb-4 font-bold">{group}</div>
            <div className="grid gap-2 text-sm text-white/70"><span>Search homes</span><span>How escrow works</span><span>Help center</span></div>
          </div>
        ))}
      </div>
    </footer>
  )
}
