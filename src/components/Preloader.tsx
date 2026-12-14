import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import logoVideo from '../assets/logo vid.mp4'

export function Preloader() {
  const [visible, setVisible] = useState(() => {
    if (Capacitor.isNativePlatform()) return true
    if (sessionStorage.getItem('homelo.preloader-shown')) return false
    sessionStorage.setItem('homelo.preloader-shown', 'true')
    return true
  })

  useEffect(() => {
    const timeout = window.setTimeout(() => setVisible(false), 7000)
    return () => window.clearTimeout(timeout)
  }, [])

  if (!visible) return null

  return (
    <div
      role="status"
      aria-label="Loading Kaa Africa"
      className="fixed inset-0 z-[100] grid place-items-center bg-[#f8fafc] transition-opacity"
    >
      <div className="flex w-full flex-col items-center px-6">
        <video
          autoPlay
          muted
          playsInline
          preload="auto"
          onEnded={() => setVisible(false)}
          onError={() => setVisible(false)}
          className="mix-blend-darken max-h-[28vh] w-full max-w-[360px] rounded-2xl object-contain"
        >
          <source src={logoVideo} type="video/mp4" />
        </video>
      </div>
    </div>
  )
}
