import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Bath,
  BedDouble,
  Bell,
  CalendarDays,
  CheckCircle2,
  Heart,
  Home,
  Inbox,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Search,
  Settings,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { listings, money, type Listing } from '../data/marketplace'
import { authHeaders, currentUser, notifyAuthChange } from '../lib/session'
import { cacheSavedPropertyKeys, updateSavedProperty } from '../lib/savedProperties'

type FavoriteRow = {
  property_key: string
  unit_id: string | null
  unit_code: string | null
  unit_type: string | null
  monthly_rent: string | null
  deposit_amount: string | null
  last_verified_at: string | null
  name: string | null
  area: string | null
  address: string | null
  image_url: string | null
}

type Booking = {
  id: string
  tier: string
  status: string
  amount_due: string
  currency: string
  hold_expires_at: string | null
  name: string
  area: string
  unit_code: string
}

type Enquiry = {
  id: string
  property_key: string
  source: 'UNIT' | 'MARKETPLACE'
  listing_title: string
  seller_name: string
  message: string
  response_message: string | null
  status: string
  created_at: string
}

type PropertyAlert = {
  id: string
  label: string
  criteria: { area?: string; minRent?: number; maxRent?: number; bedrooms?: number; propertyType?: string }
  enabled: boolean
}

type Viewing = {
  id: string
  unit_id: string
  requested_at: string
  status: 'REQUESTED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'
  name: string
  area: string
  unit_code: string
  unit_type: string
}

type NotificationItem = {
  id: string
  title: string
  message: string
  link: string | null
  read_at: string | null
  created_at: string
}

type Preferences = {
  preferredArea: string
  minRent: string
  maxRent: string
  bedrooms: string
  propertyType: string
}

const currentYear = new Date().getFullYear()

function readFavoriteIds() {
  try {
    return localStorage.getItem('homelo.favorites')?.split(',').filter(Boolean) ?? []
  } catch {
    return []
  }
}

function readLegacyAlerts(): Array<{ label: string }> {
  try {
    const stored = localStorage.getItem('homelo.seeker-alerts')
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is { label: string } =>
      typeof item === 'object' && item !== null && 'label' in item && typeof item.label === 'string',
    )
  } catch {
    return []
  }
}

function formatRelativeDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Recently'
  const hours = Math.max(0, Math.floor((Date.now() - date.getTime()) / 3_600_000))
  if (hours < 1) return 'Just now'
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function formatViewingDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time to be confirmed'
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function PropertySeekerDashboard() {
  const user = currentUser()
  const navigate = useNavigate()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [enquiries, setEnquiries] = useState<Enquiry[]>([])
  const [favoriteIds, setFavoriteIds] = useState<string[]>(readFavoriteIds)
  const [favoriteRows, setFavoriteRows] = useState<FavoriteRow[]>([])
  const [alerts, setAlerts] = useState<PropertyAlert[]>([])
  const [viewings, setViewings] = useState<Viewing[]>([])
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [preferences, setPreferences] = useState<Preferences>({
    preferredArea: '',
    minRent: '',
    maxRent: '',
    bedrooms: '',
    propertyType: '',
  })
  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [searchText, setSearchText] = useState('')
  const [alertArea, setAlertArea] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingPreferences, setSavingPreferences] = useState(false)

  const savedListings = useMemo(
    () => [
      ...favoriteRows.filter((favorite) => favorite.unit_id).map((favorite) => ({
        id: favorite.property_key,
        title: favorite.name ? `${favorite.name} · Unit ${favorite.unit_code}` : 'Rental unit',
        area: favorite.area ?? favorite.address ?? 'Location not set',
        rent: Number(favorite.monthly_rent ?? 0),
        deposit: Number(favorite.deposit_amount ?? 0),
        type: favorite.unit_type ?? 'Rental unit',
        image: favorite.image_url ?? listings[0].image,
        verified: favorite.last_verified_at ? 'Availability verified' : 'Available now',
      })),
      ...listings.filter((listing) =>
        favoriteIds.includes(listing.id) && !favoriteRows.some((favorite) => favorite.property_key === listing.id && favorite.unit_id),
      ),
    ],
    [favoriteIds, favoriteRows],
  )
  const activeEnquiries = enquiries.filter((enquiry) => enquiry.status !== 'CLOSED')
  const upcomingViewings = viewings.filter(
    (viewing) => ['REQUESTED', 'CONFIRMED'].includes(viewing.status) && new Date(viewing.requested_at) >= new Date(),
  )

  useEffect(() => {
    let active = true
    async function loadDashboard() {
      try {
        const [bookingResponse, enquiryResponse, favoriteResponse, alertsResponse, viewingsResponse, preferencesResponse, notificationsResponse] = await Promise.all([
          fetch('/api/my/bookings', { headers: authHeaders() }),
          fetch('/api/my/property-enquiries', { headers: authHeaders() }),
          fetch('/api/my/favorites', { headers: authHeaders() }),
          fetch('/api/my/search-alerts', { headers: authHeaders() }),
          fetch('/api/my/viewings', { headers: authHeaders() }),
          fetch('/api/my/preferences', { headers: authHeaders() }),
          fetch('/api/my/notifications', { headers: authHeaders() }),
        ])
        const [bookingData, enquiryData, favoriteData, alertsData, viewingsData, preferencesData, notificationsData] = await Promise.all([
          bookingResponse.json(),
          enquiryResponse.json(),
          favoriteResponse.json(),
          alertsResponse.json(),
          viewingsResponse.json(),
          preferencesResponse.json(),
          notificationsResponse.json(),
        ])
        if (!bookingResponse.ok) throw new Error(bookingData.error ?? 'Could not load your bookings')
        if (!enquiryResponse.ok) throw new Error(enquiryData.error ?? 'Could not load your enquiries')
        if (!favoriteResponse.ok) throw new Error(favoriteData.error ?? 'Could not load saved properties')
        if (!alertsResponse.ok) throw new Error(alertsData.error ?? 'Could not load property alerts')
        if (!viewingsResponse.ok) throw new Error(viewingsData.error ?? 'Could not load your viewings')
        if (!preferencesResponse.ok) throw new Error(preferencesData.error ?? 'Could not load your preferences')
        if (!notificationsResponse.ok) throw new Error(notificationsData.error ?? 'Could not load notifications')
        const savedKeys = new Set<string>((favoriteData as FavoriteRow[]).map((favorite) => favorite.property_key))
        for (const legacyKey of readFavoriteIds()) {
          if (savedKeys.has(legacyKey)) continue
          const migrationResponse = await fetch('/api/my/favorites', {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ propertyKey: legacyKey }),
          })
          if (!migrationResponse.ok) throw new Error('Could not migrate your saved homes to your Homelo account')
          savedKeys.add(legacyKey)
        }
        const alertsByLabel = new Set((alertsData as PropertyAlert[]).map((alert) => alert.label))
        for (const legacyAlert of readLegacyAlerts()) {
          if (alertsByLabel.has(legacyAlert.label)) continue
          const migrationResponse = await fetch('/api/my/search-alerts', {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ label: legacyAlert.label, criteria: { area: legacyAlert.label } }),
          })
          if (!migrationResponse.ok) throw new Error('Could not migrate your saved alerts to your Homelo account')
          alertsByLabel.add(legacyAlert.label)
        }
        if (active) {
          setBookings(bookingData)
          setEnquiries(enquiryData)
          setFavoriteRows(favoriteData)
          setFavoriteIds(Array.from(savedKeys))
          cacheSavedPropertyKeys(savedKeys)
          const refreshedAlerts = alertsByLabel.size === (alertsData as PropertyAlert[]).length
            ? alertsData as PropertyAlert[]
            : await (async () => {
              const response = await fetch('/api/my/search-alerts', { headers: authHeaders() })
              const data = await response.json()
              if (!response.ok) throw new Error(data.error ?? 'Could not load property alerts')
              return data as PropertyAlert[]
            })()
          setAlerts(refreshedAlerts)
          localStorage.removeItem('homelo.seeker-alerts')
          setViewings(viewingsData)
          setNotifications(notificationsData)
          setPreferences({
            preferredArea: preferencesData.preferred_area ?? '',
            minRent: preferencesData.min_rent?.toString() ?? '',
            maxRent: preferencesData.max_rent?.toString() ?? '',
            bedrooms: preferencesData.bedrooms?.toString() ?? '',
            propertyType: preferencesData.property_type ?? '',
          })
          localStorage.setItem('homelo.favorites', Array.from(savedKeys).join(','))
        }
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load your dashboard')
      }
    }
    void loadDashboard()
    return () => { active = false }
  }, [])

  async function toggleFavorite(listing: Listing) {
    setError('')
    const saved = favoriteIds.includes(listing.id)
    try {
      const savedKeys = await updateSavedProperty(listing.id, !saved)
      const next = Array.from(savedKeys)
      setFavoriteIds(next)
      setFavoriteRows((rows) => rows.filter((favorite) => favorite.property_key !== listing.id))
      localStorage.setItem('homelo.favorites', next.join(','))
      if (!saved) setFavoriteRows((rows) => [...rows, {
        property_key: listing.id,
        unit_id: null,
        unit_code: null,
        unit_type: null,
        monthly_rent: null,
        deposit_amount: null,
        last_verified_at: null,
        name: null,
        area: null,
        address: null,
        image_url: null,
      }])
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update saved properties')
    }
  }

  async function saveSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    const area = alertArea.trim()
    const label = area || 'All available homes'
    try {
      const response = await fetch('/api/my/search-alerts', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ label, criteria: area ? { area } : {} }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not create property alert')
      setAlerts((current) => [data, ...current])
      setAlertArea('')
      setNotice('Property alert saved to your Homelo account.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not create property alert')
    }
  }

  async function toggleAlert(alert: PropertyAlert) {
    setError('')
    try {
      const response = await fetch(`/api/my/search-alerts/${alert.id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ enabled: !alert.enabled }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not update alert')
      setAlerts((current) => current.map((item) => item.id === alert.id ? data : item))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update alert')
    }
  }

  async function deleteAlert(id: string) {
    setError('')
    try {
      const response = await fetch(`/api/my/search-alerts/${id}`, { method: 'DELETE', headers: authHeaders() })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error ?? 'Could not delete alert')
      }
      setAlerts((current) => current.filter((alert) => alert.id !== id))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not delete alert')
    }
  }

  async function cancelViewing(id: string) {
    setError('')
    try {
      const response = await fetch(`/api/my/viewings/${id}`, { method: 'PATCH', headers: authHeaders() })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not cancel viewing')
      setViewings((current) => current.map((viewing) => viewing.id === id ? { ...viewing, status: 'CANCELLED' } : viewing))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not cancel viewing')
    }
  }

  async function markNotificationRead(notification: NotificationItem) {
    if (notification.read_at) return
    try {
      const response = await fetch(`/api/my/notifications/${notification.id}/read`, {
        method: 'PATCH',
        headers: authHeaders(),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not update notification')
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, read_at: data.read_at } : item))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update notification')
    }
  }

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSavingPreferences(true)
    try {
      const response = await fetch('/api/my/preferences', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          preferredArea: preferences.preferredArea || null,
          minRent: preferences.minRent === '' ? null : Number(preferences.minRent),
          maxRent: preferences.maxRent === '' ? null : Number(preferences.maxRent),
          bedrooms: preferences.bedrooms === '' ? null : Number(preferences.bedrooms),
          propertyType: preferences.propertyType || null,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not save your preferences')
      setPreferences({
        preferredArea: data.preferred_area ?? '',
        minRent: data.min_rent?.toString() ?? '',
        maxRent: data.max_rent?.toString() ?? '',
        bedrooms: data.bedrooms?.toString() ?? '',
        propertyType: data.property_type ?? '',
      })
      setNotice('Your search preferences have been saved.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save your preferences')
    } finally {
      setSavingPreferences(false)
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/my/profile', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ fullName }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not update your profile')
      localStorage.setItem('homelo.user', JSON.stringify(data.user))
      notifyAuthChange()
      setNotice('Your profile has been updated.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update your profile')
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/my/password', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error === 'CURRENT_PASSWORD_INCORRECT' ? 'Your current password is incorrect.' : data.error ?? 'Could not change your password')
      setCurrentPassword('')
      setNewPassword('')
      setNotice('Your password has been changed.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not change your password')
    }
  }

  function openSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = searchText.trim()
    navigate(query ? `/listings?area=${encodeURIComponent(query)}` : '/listings')
  }

  function signOut() {
    localStorage.removeItem('homelo.token')
    localStorage.removeItem('homelo.user')
    notifyAuthChange()
    navigate('/')
  }

  const initial = user?.fullName.trim().charAt(0).toUpperCase() || 'H'

  return (
    <div className="flex min-h-screen flex-col bg-[#f5fbfb] text-[#183638]">
      <header className="sticky top-0 z-30 w-full border-b border-[#e4ecea] bg-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <Link to="/" className="flex shrink-0 items-center gap-2 text-xl font-black tracking-tight text-[#007f79]">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#007f79] text-white"><Home size={18} /></span>
              Homelo
            </Link>
            <form onSubmit={openSearch} className="relative hidden w-64 md:block xl:w-72">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71807e]" />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search Nairobi, Mombasa, Kilimani..."
                aria-label="Search locations"
                className="h-10 w-full rounded-lg border border-[#cce5e3] bg-[#f5fbfb] pl-10 pr-3 text-sm text-[#183638] outline-none transition focus:border-[#007f79] focus:ring-2 focus:ring-[#007f79]/15"
              />
            </form>
          </div>

          <nav className="hidden items-center gap-6 lg:flex">
            <Link to="/listings" className="text-sm font-semibold text-[#526b69] transition hover:text-[#007f79]">Buy</Link>
            <Link to="/listings" className="text-sm font-semibold text-[#526b69] transition hover:text-[#007f79]">Rent</Link>
            <Link to="/listings" className="text-sm font-semibold text-[#526b69] transition hover:text-[#007f79]">Projects</Link>
            <Link to="/listings" className="text-sm font-semibold text-[#526b69] transition hover:text-[#007f79]">Agents</Link>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link to="/dashboard" className="hidden h-10 items-center rounded-lg bg-[#007f79] px-4 text-sm font-bold text-white transition hover:bg-[#006c67] sm:inline-flex">
              List Property
            </Link>
            <a href="#saved-favourites" aria-label="Saved favourites" className="relative grid h-10 w-10 place-items-center rounded-lg text-[#526b69] transition hover:bg-[#e5f6f5] hover:text-[#007f79]">
              <Heart size={19} />
              {savedListings.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#00a89d]" />}
            </a>
            <div className="relative">
              <button type="button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(!notificationsOpen)} className="relative grid h-10 w-10 place-items-center rounded-lg text-[#526b69] transition hover:bg-[#e5f6f5] hover:text-[#007f79]">
                <Bell size={19} />
                {notifications.some((item) => !item.read_at) && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#00b8cf]" />}
              </button>
              {notificationsOpen && <div className="absolute right-0 top-12 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-[#cce5e3] bg-white p-3 shadow-xl">
                <div className="flex items-center justify-between border-b border-[#e4ecea] px-2 pb-2">
                  <p className="font-bold text-[#183638]">Notifications</p>
                  <span className="text-xs text-[#71807e]">{notifications.filter((item) => !item.read_at).length} unread</span>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length ? notifications.map((item) => (
                    <Link key={item.id} to={item.link ?? '#property-alerts'} onClick={() => { void markNotificationRead(item); setNotificationsOpen(false) }} className={`block rounded-lg px-2 py-3 hover:bg-[#eff8f7] ${item.read_at ? '' : 'bg-[#f5fbfb]'}`}>
                      <p className="text-sm font-bold text-[#183638]">{item.title}</p>
                      <p className="mt-1 text-xs leading-5 text-[#526b69]">{item.message}</p>
                      <p className="mt-1 text-[11px] text-[#71807e]">{formatRelativeDate(item.created_at)}</p>
                    </Link>
                  )) : <p className="px-2 py-5 text-center text-sm text-[#71807e]">No notifications yet.</p>}
                </div>
              </div>}
            </div>
            <div className="flex items-center gap-2 pl-1">
              <span className="grid h-9 w-9 place-items-center rounded-full border border-[#b8ddda] bg-[#e5f6f5] text-sm font-black text-[#007f79]">{initial}</span>
              <div className="hidden max-w-32 xl:block">
                <p className="truncate text-sm font-bold leading-tight text-[#183638]">{user?.fullName ?? 'Homelo seeker'}</p>
                <p className="text-xs leading-tight text-[#71807e]">Property Seeker</p>
              </div>
            </div>
            <button type="button" aria-label="Toggle dashboard menu" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(!mobileNavOpen)} className="grid h-10 w-10 place-items-center rounded-lg text-[#526b69] hover:bg-[#e5f6f5] md:hidden">
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {mobileNavOpen && (
          <nav className="grid gap-1 border-t border-[#e4ecea] bg-white px-4 py-3 md:hidden">
            <Link to="/listings" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-[#e5f6f5]">Buy and rent homes</Link>
            <Link to="/listings" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-[#e5f6f5]">Browse projects and agents</Link>
            <Link to="/dashboard" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-[#e5f6f5]">List property</Link>
            <button type="button" onClick={signOut} className="rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-[#526b69] hover:bg-[#eff8f7]">Log Out</button>
          </nav>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col justify-between border-r border-[#e4ecea] bg-white px-4 py-6 md:flex lg:w-64">
          <div>
            <div className="border-b border-[#dcebea] px-3 pb-4">
              <p className="text-[11px] font-bold uppercase tracking-[.12em] text-[#71807e]">Seeker Portal</p>
              <p className="mt-1 text-lg font-black text-[#007f79]">My Dashboard</p>
            </div>
            <nav className="mt-5 space-y-1">
              <a href="#overview" className="flex items-center gap-3 rounded-r-lg border-l-2 border-[#007f79] bg-[#e5f6f5] py-2.5 pl-3 pr-2 text-sm font-bold text-[#007f79]">
                <LayoutDashboard size={18} /><span>Overview</span>
              </a>
              <a href="#saved-favourites" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-semibold text-[#526b69] transition hover:bg-[#eff8f7] hover:text-[#007f79]">
                <span className="flex items-center gap-3"><Heart size={18} /><span>Saved Favourites</span></span>
                <span className="rounded-full bg-[#e5f6f5] px-2 py-0.5 text-xs font-bold text-[#007f79]">{savedListings.length}</span>
              </a>
              <a href="#my-enquiries" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-semibold text-[#526b69] transition hover:bg-[#eff8f7] hover:text-[#007f79]">
                <span className="flex items-center gap-3"><Inbox size={18} /><span>My Enquiries</span></span>
                <span className="rounded-full bg-[#e5f6f5] px-2 py-0.5 text-xs font-bold text-[#007f79]">{activeEnquiries.length}</span>
              </a>
              <a href="#upcoming-viewings" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-semibold text-[#526b69] transition hover:bg-[#eff8f7] hover:text-[#007f79]">
                <span className="flex items-center gap-3"><CalendarDays size={18} /><span>Scheduled Viewings</span></span>
                <span className="rounded-full bg-[#e5f6f5] px-2 py-0.5 text-xs font-bold text-[#007f79]">{upcomingViewings.length}</span>
              </a>
              <a href="#my-bookings" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-semibold text-[#526b69] transition hover:bg-[#eff8f7] hover:text-[#007f79]">
                <span className="flex items-center gap-3"><Home size={18} /><span>My Bookings</span></span>
                <span className="rounded-full bg-[#e5f6f5] px-2 py-0.5 text-xs font-bold text-[#007f79]">{bookings.length}</span>
              </a>
              <a href="#property-alerts" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-semibold text-[#526b69] transition hover:bg-[#eff8f7] hover:text-[#007f79]">
                <span className="flex items-center gap-3"><Bell size={18} /><span>Property Alerts</span></span>
                <span className="rounded-full bg-[#e5f6f5] px-2 py-0.5 text-xs font-bold text-[#007f79]">{alerts.length}</span>
              </a>
              <a href="#account-settings" className="flex items-center gap-3 rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-semibold text-[#526b69] transition hover:bg-[#eff8f7] hover:text-[#007f79]">
                <Settings size={18} /><span>Account Settings</span>
              </a>
            </nav>
          </div>
          <button type="button" onClick={signOut} className="flex items-center gap-3 border-t border-[#dcebea] px-3 pt-5 text-left text-sm font-semibold text-[#526b69] transition hover:text-[#b42318]">
            <LogOut size={18} /><span>Log Out</span>
          </button>
        </aside>

        <main className="min-w-0 flex-1 space-y-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
          {notice && <p role="status" className="rounded-lg border border-[#b8d7d4] bg-[#e5f6f5] p-4 text-sm font-semibold text-[#006b63]">{notice}</p>}

          <section id="overview" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[26px] font-black tracking-tight text-[#183638] sm:text-3xl">Welcome back, {user?.fullName.split(' ')[0] ?? 'there'}</h1>
              <p className="mt-1 text-sm leading-6 text-[#526b69] sm:text-base">Manage your saved properties, enquiries, and viewing schedule.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="#account-settings" className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#b8d7d4] bg-white px-3.5 text-sm font-bold text-[#183638] transition hover:bg-[#eff8f7] sm:px-4">
                <SlidersHorizontal size={16} /><span>Edit Preferences</span>
              </a>
              <Link to="/listings" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#007f79] px-3.5 text-sm font-bold text-white transition hover:bg-[#006c67] sm:px-4">
                <Search size={16} /><span>Browse Homes</span>
              </Link>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Saved Properties', value: savedListings.length, detail: 'Your shortlisted homes', icon: Heart },
              { label: 'Active Enquiries', value: activeEnquiries.length, detail: 'Messages to property teams', icon: Inbox },
              { label: 'Scheduled Viewings', value: upcomingViewings.length, detail: 'Active viewing holds', icon: CalendarDays },
              { label: 'Property Alerts', value: alerts.length, detail: 'Saved search notifications', icon: Bell },
            ].map(({ label, value, detail, icon: Icon }) => (
              <div key={label} className="rounded-xl border border-[#cce5e3] bg-white p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#526b69]">{label}</span>
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#e5f6f5] text-[#007f79]"><Icon size={19} /></span>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-3xl font-black text-[#183638]">{value}</span>
                  <span className="text-xs text-[#71807e]">{detail}</span>
                </div>
              </div>
            ))}
          </section>

          <section id="saved-favourites" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-[#183638]">Saved Favourites</h2>
                <p className="mt-1 text-sm text-[#526b69]">Properties you have shortlisted on Homelo</p>
              </div>
              <Link to="/listings" className="inline-flex items-center gap-1 text-sm font-bold text-[#007f79] transition hover:text-[#006c67]">
                <span>View all {savedListings.length}</span><ArrowRight size={16} />
              </Link>
            </div>
            {savedListings.length ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {savedListings.slice(0, 3).map((listing) => (
                  <article key={listing.id} className="flex flex-col overflow-hidden rounded-xl border border-[#cce5e3] bg-white shadow-sm transition hover:shadow-md">
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#e5f6f5]">
                      <img src={listing.image} alt={listing.title} className="h-full w-full object-cover" />
                      <span className="absolute left-3 top-3 rounded-md bg-[#007f79] px-2.5 py-1 text-xs font-bold text-white">To Rent</span>
                      <button type="button" aria-label={`Remove ${listing.title} from favourites`} onClick={() => void toggleFavorite(listing)} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-[#007f79] shadow-sm transition hover:scale-105">
                        <Heart size={18} fill="currentColor" />
                      </button>
                    </div>
                    <div className="flex flex-1 flex-col justify-between space-y-4 p-4">
                      <div>
                        <p className="text-lg font-black text-[#007f79]">{money(listing.rent)} <span className="text-xs font-normal text-[#71807e]">/ mo</span></p>
                        <h3 className="mt-1 line-clamp-1 text-base font-bold text-[#183638]">{listing.title}</h3>
                        <p className="mt-1 flex items-center gap-1 text-sm text-[#526b69]"><MapPin size={14} className="text-[#00a89d]" />{listing.area}</p>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#e4ecea] pt-3 text-xs font-medium text-[#526b69]">
                        <span className="flex items-center gap-1"><BedDouble size={15} />{listing.type}</span>
                        <span className="flex items-center gap-1"><Bath size={15} />Verified listing</span>
                      </div>
                      <Link to="/listings" className="inline-flex h-10 items-center justify-center rounded-lg bg-[#007f79] text-sm font-bold text-white transition hover:bg-[#006c67]">View Home</Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#b8d7d4] bg-white px-6 py-10 text-center">
                <Heart size={25} className="mx-auto text-[#00a89d]" />
                <h3 className="mt-3 font-bold text-[#183638]">No saved favourites yet</h3>
                <p className="mt-1 text-sm text-[#71807e]">Save homes while browsing and they will show up here.</p>
                <Link to="/listings" className="mt-4 inline-flex rounded-lg bg-[#007f79] px-4 py-2.5 text-sm font-bold text-white">Browse homes</Link>
              </div>
            )}
          </section>

          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div id="my-enquiries" className="flex flex-col rounded-xl border border-[#cce5e3] bg-white p-5 shadow-sm lg:col-span-7 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-[#183638]">My Enquiries</h2>
                  <p className="mt-1 text-xs text-[#526b69]">Recent messages sent to property teams</p>
                </div>
                <Link to="/listings" className="text-sm font-bold text-[#007f79] hover:underline">Browse homes</Link>
              </div>
              {enquiries.length ? (
                <div className="divide-y divide-[#e4ecea]">
                  {enquiries.slice(0, 4).map((enquiry) => (
                    <article key={enquiry.id} className="flex flex-col justify-between gap-3 py-4 first:pt-1 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-[#183638]">{enquiry.seller_name}</h3>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${enquiry.status === 'RESPONDED' ? 'bg-[#d5f3ed] text-[#006b63]' : 'bg-[#e5f6f5] text-[#007f79]'}`}>
                            {enquiry.status === 'RESPONDED' ? 'Replied' : enquiry.status === 'CLOSED' ? 'Closed' : 'Pending'}
                          </span>
                        </div>
                        <p className="text-sm text-[#526b69]">{enquiry.listing_title}</p>
                        <p className="line-clamp-1 text-xs text-[#71807e]">{formatRelativeDate(enquiry.created_at)} · “{enquiry.message}”</p>
                        {enquiry.response_message && <p className="mt-2 rounded-lg bg-[#eff8f7] p-2 text-xs text-[#006b63]">Reply: {enquiry.response_message}</p>}
                      </div>
                      <Link to={enquiry.source === 'UNIT' ? `/units/${enquiry.property_key}` : '/listings'} className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[#b8d7d4] px-4 text-sm font-semibold text-[#183638] transition hover:bg-[#eff8f7]">View Property</Link>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center py-9 text-center">
                  <Inbox size={24} className="text-[#00a89d]" />
                  <p className="mt-3 text-sm font-bold text-[#183638]">No enquiries yet</p>
                  <p className="mt-1 text-xs text-[#71807e]">Contact a property team to start a conversation.</p>
                </div>
              )}
            </div>

            <div className="space-y-5 lg:col-span-5">
              <section id="property-alerts" className="rounded-xl border border-[#cce5e3] bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-black text-[#183638]">Property Alerts</h2>
                    <p className="mt-1 text-xs text-[#526b69]">Saved search notifications on this device</p>
                  </div>
                </div>
                <form onSubmit={saveSearch} className="mb-3 flex gap-2">
                  <input value={alertArea} onChange={(event) => setAlertArea(event.target.value)} placeholder="Area or search criteria" aria-label="Alert search criteria" className="min-w-0 flex-1 rounded-lg border border-[#cce5e3] bg-[#f5fbfb] px-3 py-2 text-sm outline-none focus:border-[#007f79]" />
                  <button type="submit" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#007f79] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#006c67]"><span>+ New Alert</span></button>
                </form>
                <div className="space-y-2.5">
                  {alerts.length ? alerts.map((alert) => (
                    <div key={alert.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#cce5e3] bg-[#f5fbfb] p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#183638]">{alert.label}</p>
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#d5f3ed] px-2 py-0.5 text-[11px] font-semibold text-[#006b63]"><CheckCircle2 size={12} />{alert.enabled ? 'Alert enabled' : 'Paused'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button type="button" role="switch" aria-checked={alert.enabled} aria-label={`${alert.enabled ? 'Pause' : 'Enable'} ${alert.label}`} onClick={() => void toggleAlert(alert)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${alert.enabled ? 'bg-[#007f79]' : 'bg-[#b8c9c7]'}`}>
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${alert.enabled ? 'left-[22px]' : 'left-0.5'}`} />
                        </button>
                        <button type="button" aria-label={`Delete ${alert.label}`} onClick={() => void deleteAlert(alert.id)} className="rounded px-2 py-1 text-xs font-semibold text-[#71807e] hover:bg-red-50 hover:text-red-700">Delete</button>
                      </div>
                    </div>
                  )) : <p className="rounded-lg bg-[#f5fbfb] p-3 text-sm text-[#71807e]">Create an alert to keep an eye on new homes in your preferred area.</p>}
                </div>
              </section>

              <section id="upcoming-viewings" className="rounded-xl border border-[#cce5e3] bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-lg font-black text-[#183638]">Upcoming Viewings</h2>
                  <span className="rounded-full bg-[#e5f6f5] px-2.5 py-1 text-xs font-bold text-[#007f79]">{upcomingViewings.length} Active</span>
                </div>
                {upcomingViewings.length ? (
                  <div className="space-y-2.5">
                    {upcomingViewings.slice(0, 3).map((booking) => (
                      <div key={booking.id} className="flex items-start gap-3 rounded-lg border border-[#cce5e3] bg-[#eff8f7] p-3">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#007f79] text-white"><CalendarDays size={19} /></div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#183638]">{booking.name} · Unit {booking.unit_code}</p>
                          <p className="mt-1 text-xs text-[#526b69]">{booking.area} · {formatViewingDate(booking.requested_at)}</p>
                          <span className="mt-1 inline-block text-[11px] font-bold text-[#007f79]">{booking.status}</span>
                        </div>
                        {booking.status !== 'COMPLETED' && <button type="button" onClick={() => void cancelViewing(booking.id)} className="shrink-0 rounded-lg border border-[#b8d7d4] px-2.5 py-1.5 text-xs font-semibold text-[#526b69] hover:bg-white">Cancel</button>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg bg-[#f5fbfb] px-4 py-6 text-center">
                    <CalendarDays size={22} className="mx-auto text-[#00a89d]" />
                    <p className="mt-2 text-sm font-semibold text-[#183638]">No upcoming viewings</p>
                    <p className="mt-1 text-xs text-[#71807e]">Your requested appointments will appear here after you schedule them.</p>
                  </div>
                )}
              </section>
            </div>
          </section>

          <section id="my-bookings" className="scroll-mt-24 rounded-xl border border-[#cce5e3] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#183638]">My Bookings</h2>
                <p className="mt-1 text-sm text-[#526b69]">Track holds and deposit bookings for your account.</p>
              </div>
              <Link to="/my-bookings" className="text-sm font-bold text-[#007f79] hover:underline">View booking details</Link>
            </div>
            {bookings.length ? <div className="mt-3 divide-y divide-[#e4ecea]">
              {bookings.slice(0, 3).map((booking) => (
                <div key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div><p className="font-bold text-[#183638]">{booking.name} · Unit {booking.unit_code}</p><p className="mt-1 text-xs text-[#71807e]">{booking.tier.replace('_', ' ')} · {booking.status.replace('_', ' ')}</p></div>
                  <p className="text-sm font-bold text-[#183638]">{booking.currency} {Number(booking.amount_due).toLocaleString()}</p>
                </div>
              ))}
            </div> : <p className="mt-4 text-sm text-[#71807e]">You have no bookings yet. Browse a home to request a viewing or reserve a unit.</p>}
          </section>

          <section id="account-settings" className="scroll-mt-24 rounded-xl border border-[#cce5e3] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5">
              <h2 className="text-lg font-black text-[#183638]">Account settings</h2>
              <p className="mt-1 text-sm text-[#526b69]">{user?.email} · Update your profile, password and home-search preferences.</p>
            </div>
            <form onSubmit={saveProfile} className="mb-6 flex flex-col gap-3 border-b border-[#e4ecea] pb-6 sm:flex-row sm:items-end">
              <label className="flex-1 text-sm font-semibold text-[#526b69]">Full name
                <input required minLength={2} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#cce5e3] px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]" />
              </label>
              <button className="rounded-lg border border-[#b8d7d4] px-4 py-2.5 text-sm font-bold text-[#007f79] hover:bg-[#eff8f7]">Update name</button>
            </form>
            <form onSubmit={savePreferences} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm font-semibold text-[#526b69]">Preferred area
                <input value={preferences.preferredArea} onChange={(event) => setPreferences({ ...preferences, preferredArea: event.target.value })} placeholder="e.g. Kilimani" className="mt-1.5 w-full rounded-lg border border-[#cce5e3] px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]" />
              </label>
              <label className="text-sm font-semibold text-[#526b69]">Minimum budget (KES)
                <input type="number" min="0" value={preferences.minRent} onChange={(event) => setPreferences({ ...preferences, minRent: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#cce5e3] px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]" />
              </label>
              <label className="text-sm font-semibold text-[#526b69]">Maximum budget (KES)
                <input type="number" min="0" value={preferences.maxRent} onChange={(event) => setPreferences({ ...preferences, maxRent: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#cce5e3] px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]" />
              </label>
              <label className="text-sm font-semibold text-[#526b69]">Bedrooms
                <select value={preferences.bedrooms} onChange={(event) => setPreferences({ ...preferences, bedrooms: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#cce5e3] bg-white px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]">
                  <option value="">Any</option><option value="0">Studio</option><option value="1">1 bedroom</option><option value="2">2 bedrooms</option><option value="3">3 bedrooms</option><option value="4">4+ bedrooms</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-[#526b69]">Property type
                <select value={preferences.propertyType} onChange={(event) => setPreferences({ ...preferences, propertyType: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#cce5e3] bg-white px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]">
                  <option value="">Any type</option><option value="Apartment">Apartment</option><option value="House">House</option><option value="Condo">Condo</option>
                </select>
              </label>
              <div className="flex items-end">
                <button disabled={savingPreferences} className="w-full rounded-lg bg-[#007f79] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#006c67] disabled:opacity-60">{savingPreferences ? 'Saving...' : 'Save preferences'}</button>
              </div>
            </form>
            <form onSubmit={changePassword} className="mt-6 grid gap-4 border-t border-[#e4ecea] pt-6 sm:grid-cols-3">
              <label className="text-sm font-semibold text-[#526b69]">Current password
                <input required type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#cce5e3] px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]" />
              </label>
              <label className="text-sm font-semibold text-[#526b69]">New password
                <input required minLength={10} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#cce5e3] px-3 py-2.5 text-[#183638] outline-none focus:border-[#007f79]" />
              </label>
              <div className="flex items-end"><button className="w-full rounded-lg border border-[#b8d7d4] px-4 py-2.5 text-sm font-bold text-[#007f79] hover:bg-[#eff8f7]">Change password</button></div>
            </form>
          </section>
        </main>
      </div>

      <footer className="mt-auto border-t border-[#e4ecea] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-7 text-center sm:flex-row sm:text-left lg:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="text-lg font-black text-[#007f79]">Homelo</Link>
            <span className="text-xs text-[#71807e]">© {currentYear} Homelo. All rights reserved.</span>
          </div>
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-semibold text-[#526b69]">
            <Link to="/" className="hover:text-[#007f79]">About Us</Link>
            <Link to="/listings" className="hover:text-[#007f79]">Buy</Link>
            <Link to="/listings" className="hover:text-[#007f79]">Rent</Link>
            <Link to="/listings" className="hover:text-[#007f79]">New Projects</Link>
            <Link to="/listings" className="hover:text-[#007f79]">Find an Agent</Link>
            <Link to="/" className="hover:text-[#007f79]">Terms &amp; Privacy</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
