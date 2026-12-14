import { useEffect, useState } from 'react'
import logoVideo from '../assets/logo vid.mp4'

export function Preloader() {
  const [visible, setVisible] = useState(() => {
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
      aria-label="Loading Homelo"
      className="fixed inset-0 z-[100] grid place-items-center bg-[#f5fbfb] transition-opacity"
    >
      <div className="flex w-full flex-col items-center px-6">
        <video
          autoPlay
          muted
          playsInline
          preload="auto"
          onEnded={() => setVisible(false)}
          onError={() => setVisible(false)}
          className="mix-blend-darken max-h-[45vh] w-full max-w-[620px] object-contain"
        >
          <source src={logoVideo} type="video/mp4" />
        </video>
      </div>
    </div>
  )
}
