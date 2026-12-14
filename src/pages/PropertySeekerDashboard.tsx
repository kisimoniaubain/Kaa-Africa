import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Bath,
  BedDouble,
  Bell,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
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
import { StyledDropdown } from '../components/StyledDropdown'
import { apiFetch as fetch } from '../lib/api'
import logo from '../assets/logo.png'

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
  const location = useLocation()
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
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [alertArea, setAlertArea] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingPreferences, setSavingPreferences] = useState(false)
  const notificationsOpen = location.hash === '#notifications'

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
          if (!migrationResponse.ok) throw new Error('Could not migrate your saved homes to your Kaa Africa account')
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
          if (!migrationResponse.ok) throw new Error('Could not migrate your saved alerts to your Kaa Africa account')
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
      setNotice('Property alert saved to your Kaa Africa account.')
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
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#12243F]">
      <header className="sticky top-0 z-30 w-full border-b border-[#D6DEEA] bg-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-6">
            <Link to="/" aria-label="Kaa Africa home" className="flex min-w-0 shrink items-center">
              <img src={logo} alt="Kaa Africa" className="h-8 w-auto min-w-0 max-w-28 object-contain object-left" />
            </Link>
            <form onSubmit={openSearch} className="relative hidden w-64 md:block xl:w-72">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search Nairobi, Mombasa, Kilimani..."
                aria-label="Search locations"
                className="h-10 w-full rounded-lg border border-[#D6DEEA] bg-[#F8FAFC] pl-10 pr-3 text-sm text-[#12243F] outline-none transition focus:border-[#B71C1C] focus:ring-2 focus:ring-[#B71C1C]/15"
              />
            </form>
          </div>

          <nav className="hidden items-center gap-6 lg:flex">
            <Link to="/listings" className="text-sm font-normal text-[#475569] transition hover:text-[#B71C1C]">Buy</Link>
            <Link to="/listings" className="text-sm font-normal text-[#475569] transition hover:text-[#B71C1C]">Rent</Link>
            <Link to="/listings" className="text-sm font-normal text-[#475569] transition hover:text-[#B71C1C]">Projects</Link>
            <Link to="/listings" className="text-sm font-normal text-[#475569] transition hover:text-[#B71C1C]">Agents</Link>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link to="/dashboard" className="hidden h-10 items-center rounded-lg bg-[#B71C1C] px-4 text-sm font-normal text-white transition hover:bg-[#971919] sm:inline-flex">
              List Property
            </Link>
            <a href="#saved-favourites" aria-label="Saved favourites" className="relative grid h-10 w-10 place-items-center rounded-lg text-[#475569] transition hover:bg-[#EAF0F8] hover:text-[#B71C1C]">
              <Heart size={19} />
              {savedListings.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#0B3E8C]" />}
            </a>
            <div className="relative">
              <button type="button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => navigate(location.hash === '#notifications' ? `${location.pathname}${location.search}` : `${location.pathname}${location.search}#notifications`)} className="relative grid h-10 w-10 place-items-center rounded-lg text-[#475569] transition hover:bg-[#EAF0F8] hover:text-[#B71C1C]">
                <Bell size={19} />
                {notifications.some((item) => !item.read_at) && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#0B3E8C]" />}
              </button>
              {notificationsOpen && <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 right-4 z-[70] w-auto rounded-xl border border-[#D6DEEA] bg-white p-3 shadow-xl md:absolute md:bottom-auto md:left-auto md:right-0 md:top-12 md:z-40 md:w-[min(22rem,calc(100vw-2rem))]">
                <div className="flex items-center justify-between border-b border-[#D6DEEA] px-2 pb-2">
                  <p className="font-normal text-[#12243F]">Notifications</p>
                  <span className="text-xs text-[#64748B]">{notifications.filter((item) => !item.read_at).length} unread</span>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length ? notifications.map((item) => (
                    <Link key={item.id} to={item.link ?? '#property-alerts'} onClick={() => { void markNotificationRead(item) }} className={`block rounded-lg px-2 py-3 hover:bg-[#F1F5F9] ${item.read_at ? '' : 'bg-[#F8FAFC]'}`}>
                      <p className="text-sm font-normal text-[#12243F]">{item.title}</p>
                      <p className="mt-1 text-xs leading-5 text-[#475569]">{item.message}</p>
                      <p className="mt-1 text-[11px] text-[#64748B]">{formatRelativeDate(item.created_at)}</p>
                    </Link>
                  )) : <p className="px-2 py-5 text-center text-sm text-[#64748B]">No notifications yet.</p>}
                </div>
              </div>}
            </div>
            <div className="flex items-center gap-2 pl-1">
              <span className="grid h-9 w-9 place-items-center rounded-full border border-[#D6DEEA] bg-[#EAF0F8] text-sm font-normal text-[#B71C1C]">{initial}</span>
              <div className="hidden max-w-32 xl:block">
                <p className="truncate text-sm font-normal leading-tight text-[#12243F]">{user?.fullName ?? 'Kaa Africa seeker'}</p>
                <p className="text-xs leading-tight text-[#64748B]">Property Seeker</p>
              </div>
            </div>
            <button type="button" aria-label="Toggle dashboard menu" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(!mobileNavOpen)} className="grid h-11 w-11 place-items-center rounded-lg text-[#475569] hover:bg-[#EAF0F8] md:hidden">
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {mobileNavOpen && (
          <nav className="grid max-h-[calc(100dvh-4rem)] gap-1 overflow-y-auto border-t border-[#D6DEEA] bg-white px-4 py-3 md:hidden">
            <a href="#overview" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">Overview</a>
            <a href="#saved-favourites" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">Saved favourites</a>
            <a href="#my-enquiries" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">My enquiries</a>
            <a href="#upcoming-viewings" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">Scheduled viewings</a>
            <a href="#my-bookings" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">My bookings</a>
            <a href="#property-alerts" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">Property alerts</a>
            <a href="#account-settings" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">Account settings</a>
            <Link to="/listings" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">Browse homes</Link>
            <Link to="/dashboard" onClick={() => setMobileNavOpen(false)} className="rounded-lg px-3 py-3 text-sm font-normal hover:bg-[#EAF0F8]">List property</Link>
            <button type="button" onClick={signOut} className="rounded-lg px-3 py-2.5 text-left text-sm font-normal text-[#475569] hover:bg-[#F1F5F9]">Log Out</button>
          </nav>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col justify-between border-r border-[#D6DEEA] bg-white px-4 py-6 md:flex lg:w-64">
          <div>
            <div className="border-b border-[#D6DEEA] px-3 pb-4">
              <Link to="/" aria-label="Kaa Africa home" className="mb-4 inline-flex">
                <img src={logo} alt="Kaa Africa" className="h-10 w-auto max-w-full object-contain object-left" />
              </Link>
              <p className="text-[11px] font-normal uppercase tracking-[.12em] text-[#64748B]">Seeker Portal</p>
              <p className="mt-1 text-lg font-normal text-[#B71C1C]">My Dashboard</p>
            </div>
            <nav className="mt-5 space-y-1">
              <a href="#overview" className="flex items-center gap-3 rounded-r-lg border-l-2 border-[#B71C1C] bg-[#EAF0F8] py-2.5 pl-3 pr-2 text-sm font-normal text-[#B71C1C]">
                <LayoutDashboard size={18} /><span>Overview</span>
              </a>
              <a href="#saved-favourites" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-normal text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#B71C1C]">
                <span className="flex items-center gap-3"><Heart size={18} /><span>Saved Favourites</span></span>
                <span className="rounded-full bg-[#EAF0F8] px-2 py-0.5 text-xs font-normal text-[#B71C1C]">{savedListings.length}</span>
              </a>
              <a href="#my-enquiries" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-normal text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#B71C1C]">
                <span className="flex items-center gap-3"><Inbox size={18} /><span>My Enquiries</span></span>
                <span className="rounded-full bg-[#EAF0F8] px-2 py-0.5 text-xs font-normal text-[#B71C1C]">{activeEnquiries.length}</span>
              </a>
              <a href="#upcoming-viewings" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-normal text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#B71C1C]">
                <span className="flex items-center gap-3"><CalendarDays size={18} /><span>Scheduled Viewings</span></span>
                <span className="rounded-full bg-[#EAF0F8] px-2 py-0.5 text-xs font-normal text-[#B71C1C]">{upcomingViewings.length}</span>
              </a>
              <a href="#my-bookings" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-normal text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#B71C1C]">
                <span className="flex items-center gap-3"><Home size={18} /><span>My Bookings</span></span>
                <span className="rounded-full bg-[#EAF0F8] px-2 py-0.5 text-xs font-normal text-[#B71C1C]">{bookings.length}</span>
              </a>
              <a href="#property-alerts" className="flex items-center justify-between rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-normal text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#B71C1C]">
                <span className="flex items-center gap-3"><Bell size={18} /><span>Property Alerts</span></span>
                <span className="rounded-full bg-[#EAF0F8] px-2 py-0.5 text-xs font-normal text-[#B71C1C]">{alerts.length}</span>
              </a>
              <a href="#account-settings" className="flex items-center gap-3 rounded-r-lg py-2.5 pl-3 pr-2 text-sm font-normal text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#B71C1C]">
                <Settings size={18} /><span>Account Settings</span>
              </a>
            </nav>
          </div>
          <button type="button" onClick={signOut} className="flex items-center gap-3 border-t border-[#D6DEEA] px-3 pt-5 text-left text-sm font-normal text-[#475569] transition hover:text-[#b42318]">
            <LogOut size={18} /><span>Log Out</span>
          </button>
        </aside>

        <main className="min-w-0 flex-1 space-y-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="rounded-xl border border-[#D6DEEA] bg-white px-4 py-3 md:hidden">
            <p className="text-[11px] font-normal uppercase tracking-[.12em] text-[#64748B]">Seeker Portal</p>
            <p className="text-sm font-normal text-[#B71C1C]">My Dashboard</p>
          </div>
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
          {notice && <p role="status" className="rounded-lg border border-[#D6DEEA] bg-[#EAF0F8] p-4 text-sm font-normal text-[#971919]">{notice}</p>}

          <section id="overview" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[26px] font-normal tracking-tight text-[#12243F] sm:text-3xl">Welcome back, {user?.fullName.split(' ')[0] ?? 'there'}</h1>
              <p className="mt-1 text-sm leading-6 text-[#475569] sm:text-base">Manage your saved properties, enquiries, and viewing schedule.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="#account-settings" className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#D6DEEA] bg-white px-3.5 text-sm font-normal text-[#12243F] transition hover:bg-[#F1F5F9] sm:px-4">
                <SlidersHorizontal size={16} /><span>Edit Preferences</span>
              </a>
              <Link to="/listings" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#B71C1C] px-3.5 text-sm font-normal text-white transition hover:bg-[#971919] sm:px-4">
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
              <div key={label} className="rounded-xl border border-[#D6DEEA] bg-white p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-normal text-[#475569]">{label}</span>
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EAF0F8] text-[#B71C1C]"><Icon size={19} /></span>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-3xl font-normal text-[#12243F]">{value}</span>
                  <span className="text-xs text-[#64748B]">{detail}</span>
                </div>
              </div>
            ))}
          </section>

          <section id="saved-favourites" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-normal text-[#12243F]">Saved Favourites</h2>
                <p className="mt-1 text-sm text-[#475569]">Properties you have shortlisted on Kaa Africa</p>
              </div>
              <Link to="/listings" className="inline-flex items-center gap-1 text-sm font-normal text-[#B71C1C] transition hover:text-[#971919]">
                <span>View all {savedListings.length}</span><ArrowRight size={16} />
              </Link>
            </div>
            {savedListings.length ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {savedListings.slice(0, 3).map((listing) => (
                  <article key={listing.id} className="flex flex-col overflow-hidden rounded-xl border border-[#D6DEEA] bg-white shadow-sm transition hover:shadow-md">
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EAF0F8]">
                      <img src={listing.image} alt={listing.title} className="h-full w-full object-cover" />
                      <span className="absolute left-3 top-3 rounded-md bg-[#B71C1C] px-2.5 py-1 text-xs font-normal text-white">To Rent</span>
                      <button type="button" aria-label={`Remove ${listing.title} from favourites`} onClick={() => void toggleFavorite(listing)} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-[#B71C1C] shadow-sm transition hover:scale-105">
                        <Heart size={18} fill="currentColor" />
                      </button>
                    </div>
                    <div className="flex flex-1 flex-col justify-between space-y-4 p-4">
                      <div>
                        <p className="text-lg font-normal text-[#B71C1C]">{money(listing.rent)} <span className="text-xs font-normal text-[#64748B]">/ mo</span></p>
                        <h3 className="mt-1 line-clamp-1 text-base font-normal text-[#12243F]">{listing.title}</h3>
                        <p className="mt-1 flex items-center gap-1 text-sm text-[#475569]"><MapPin size={14} className="text-[#0B3E8C]" />{listing.area}</p>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#D6DEEA] pt-3 text-xs font-normal text-[#475569]">
                        <span className="flex items-center gap-1"><BedDouble size={15} />{listing.type}</span>
                        <span className="flex items-center gap-1"><Bath size={15} />Verified listing</span>
                      </div>
                      <Link to="/listings" className="inline-flex h-10 items-center justify-center rounded-lg bg-[#B71C1C] text-sm font-normal text-white transition hover:bg-[#971919]">View Home</Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D6DEEA] bg-white px-6 py-10 text-center">
                <Heart size={25} className="mx-auto text-[#0B3E8C]" />
                <h3 className="mt-3 font-normal text-[#12243F]">No saved favourites yet</h3>
                <p className="mt-1 text-sm text-[#64748B]">Save homes while browsing and they will show up here.</p>
                <Link to="/listings" className="mt-4 inline-flex rounded-lg bg-[#B71C1C] px-4 py-2.5 text-sm font-normal text-white">Browse homes</Link>
              </div>
            )}
          </section>

          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div id="my-enquiries" className="flex flex-col rounded-xl border border-[#D6DEEA] bg-white p-5 shadow-sm lg:col-span-7 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-normal text-[#12243F]">My Enquiries</h2>
                  <p className="mt-1 text-xs text-[#475569]">Recent messages sent to property teams</p>
                </div>
                <Link to="/listings" className="text-sm font-normal text-[#B71C1C] hover:underline">Browse homes</Link>
              </div>
              {enquiries.length ? (
                <div className="divide-y divide-[#D6DEEA]">
                  {enquiries.slice(0, 4).map((enquiry) => (
                    <article key={enquiry.id} className="flex flex-col justify-between gap-3 py-4 first:pt-1 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-normal text-[#12243F]">{enquiry.seller_name}</h3>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-normal ${enquiry.status === 'RESPONDED' ? 'bg-[#EAF0F8] text-[#971919]' : 'bg-[#EAF0F8] text-[#B71C1C]'}`}>
                            {enquiry.status === 'RESPONDED' ? 'Replied' : enquiry.status === 'CLOSED' ? 'Closed' : 'Pending'}
                          </span>
                        </div>
                        <p className="text-sm text-[#475569]">{enquiry.listing_title}</p>
                        <p className="line-clamp-1 text-xs text-[#64748B]">{formatRelativeDate(enquiry.created_at)} · “{enquiry.message}”</p>
                        {enquiry.response_message && <p className="mt-2 rounded-lg bg-[#F1F5F9] p-2 text-xs text-[#971919]">Reply: {enquiry.response_message}</p>}
                      </div>
                      <Link to={enquiry.source === 'UNIT' ? `/units/${enquiry.property_key}` : '/listings'} className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[#D6DEEA] px-4 text-sm font-normal text-[#12243F] transition hover:bg-[#F1F5F9]">View Property</Link>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center py-9 text-center">
                  <Inbox size={24} className="text-[#0B3E8C]" />
                  <p className="mt-3 text-sm font-normal text-[#12243F]">No enquiries yet</p>
                  <p className="mt-1 text-xs text-[#64748B]">Contact a property team to start a conversation.</p>
                </div>
              )}
            </div>

            <div className="space-y-5 lg:col-span-5">
              <section id="property-alerts" className="rounded-xl border border-[#D6DEEA] bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-normal text-[#12243F]">Property Alerts</h2>
                    <p className="mt-1 text-xs text-[#475569]">Saved search notifications on this device</p>
                  </div>
                </div>
                <form onSubmit={saveSearch} className="mb-3 flex gap-2">
                  <input value={alertArea} onChange={(event) => setAlertArea(event.target.value)} placeholder="Area or search criteria" aria-label="Alert search criteria" className="min-w-0 flex-1 rounded-lg border border-[#D6DEEA] bg-[#F8FAFC] px-3 py-2 text-sm outline-none focus:border-[#B71C1C]" />
                  <button type="submit" className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#B71C1C] px-3 py-2 text-xs font-normal text-white transition hover:bg-[#971919]"><span>+ New Alert</span></button>
                </form>
                <div className="space-y-2.5">
                  {alerts.length ? alerts.map((alert) => (
                    <div key={alert.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#D6DEEA] bg-[#F8FAFC] p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-normal text-[#12243F]">{alert.label}</p>
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#EAF0F8] px-2 py-0.5 text-[11px] font-normal text-[#971919]"><CheckCircle2 size={12} />{alert.enabled ? 'Alert enabled' : 'Paused'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button type="button" role="switch" aria-checked={alert.enabled} aria-label={`${alert.enabled ? 'Pause' : 'Enable'} ${alert.label}`} onClick={() => void toggleAlert(alert)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${alert.enabled ? 'bg-[#B71C1C]' : 'bg-[#D6DEEA]'}`}>
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${alert.enabled ? 'left-[22px]' : 'left-0.5'}`} />
                        </button>
                        <button type="button" aria-label={`Delete ${alert.label}`} onClick={() => void deleteAlert(alert.id)} className="rounded px-2 py-1 text-xs font-normal text-[#64748B] hover:bg-red-50 hover:text-red-700">Delete</button>
                      </div>
                    </div>
                  )) : <p className="rounded-lg bg-[#F8FAFC] p-3 text-sm text-[#64748B]">Create an alert to keep an eye on new homes in your preferred area.</p>}
                </div>
              </section>

              <section id="upcoming-viewings" className="rounded-xl border border-[#D6DEEA] bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-lg font-normal text-[#12243F]">Upcoming Viewings</h2>
                  <span className="rounded-full bg-[#EAF0F8] px-2.5 py-1 text-xs font-normal text-[#B71C1C]">{upcomingViewings.length} Active</span>
                </div>
                {upcomingViewings.length ? (
                  <div className="space-y-2.5">
                    {upcomingViewings.slice(0, 3).map((booking) => (
                      <div key={booking.id} className="flex items-start gap-3 rounded-lg border border-[#D6DEEA] bg-[#F1F5F9] p-3">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#B71C1C] text-white"><CalendarDays size={19} /></div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-normal text-[#12243F]">{booking.name} · Unit {booking.unit_code}</p>
                          <p className="mt-1 text-xs text-[#475569]">{booking.area} · {formatViewingDate(booking.requested_at)}</p>
                          <span className="mt-1 inline-block text-[11px] font-normal text-[#B71C1C]">{booking.status}</span>
                        </div>
                        {booking.status !== 'COMPLETED' && <button type="button" onClick={() => void cancelViewing(booking.id)} className="shrink-0 rounded-lg border border-[#D6DEEA] px-2.5 py-1.5 text-xs font-normal text-[#475569] hover:bg-white">Cancel</button>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg bg-[#F8FAFC] px-4 py-6 text-center">
                    <CalendarDays size={22} className="mx-auto text-[#0B3E8C]" />
                    <p className="mt-2 text-sm font-normal text-[#12243F]">No upcoming viewings</p>
                    <p className="mt-1 text-xs text-[#64748B]">Your requested appointments will appear here after you schedule them.</p>
                  </div>
                )}
              </section>
            </div>
          </section>

          <section id="my-bookings" className="scroll-mt-24 rounded-xl border border-[#D6DEEA] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-normal text-[#12243F]">My Bookings</h2>
                <p className="mt-1 text-sm text-[#475569]">Track holds and deposit bookings for your account.</p>
              </div>
              <Link to="/my-bookings" className="text-sm font-normal text-[#B71C1C] hover:underline">View booking details</Link>
            </div>
            {bookings.length ? <div className="mt-3 divide-y divide-[#D6DEEA]">
              {bookings.slice(0, 3).map((booking) => (
                <div key={booking.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div><p className="font-normal text-[#12243F]">{booking.name} · Unit {booking.unit_code}</p><p className="mt-1 text-xs text-[#64748B]">{booking.tier.replace('_', ' ')} · {booking.status.replace('_', ' ')}</p></div>
                  <p className="text-sm font-normal text-[#12243F]">{booking.currency} {Number(booking.amount_due).toLocaleString()}</p>
                </div>
              ))}
            </div> : <p className="mt-4 text-sm text-[#64748B]">You have no bookings yet. Browse a home to request a viewing or reserve a unit.</p>}
          </section>

          <section id="account-settings" className="scroll-mt-24 rounded-xl border border-[#D6DEEA] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5">
              <h2 className="text-lg font-normal text-[#12243F]">Account settings</h2>
              <p className="mt-1 text-sm text-[#475569]">{user?.email} · Update your profile, password and home-search preferences.</p>
            </div>
            <form onSubmit={saveProfile} className="mb-6 flex flex-col gap-3 border-b border-[#D6DEEA] pb-6 sm:flex-row sm:items-end">
              <label className="flex-1 text-sm font-normal text-[#475569]">Full name
                <input required minLength={2} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
              </label>
              <button className="rounded-lg border border-[#D6DEEA] px-4 py-2.5 text-sm font-normal text-[#B71C1C] hover:bg-[#F1F5F9]">Update name</button>
            </form>
            <form onSubmit={savePreferences} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm font-normal text-[#475569]">Preferred area
                <input value={preferences.preferredArea} onChange={(event) => setPreferences({ ...preferences, preferredArea: event.target.value })} placeholder="e.g. Kilimani" className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
              </label>
              <label className="text-sm font-normal text-[#475569]">Minimum budget (KES)
                <input type="number" min="0" value={preferences.minRent} onChange={(event) => setPreferences({ ...preferences, minRent: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
              </label>
              <label className="text-sm font-normal text-[#475569]">Maximum budget (KES)
                <input type="number" min="0" value={preferences.maxRent} onChange={(event) => setPreferences({ ...preferences, maxRent: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
              </label>
              <StyledDropdown
                label="Bedrooms"
                value={preferences.bedrooms}
                onChange={(bedrooms) => setPreferences({ ...preferences, bedrooms })}
                options={[
                  { label: 'Any', value: '' },
                  { label: 'Studio', value: '0' },
                  { label: '1 bedroom', value: '1' },
                  { label: '2 bedrooms', value: '2' },
                  { label: '3 bedrooms', value: '3' },
                  { label: '4+ bedrooms', value: '4' },
                ]}
              />
              <StyledDropdown
                label="Property type"
                value={preferences.propertyType}
                onChange={(propertyType) => setPreferences({ ...preferences, propertyType })}
                options={[
                  { label: 'Any type', value: '' },
                  { label: 'Apartment', value: 'Apartment' },
                  { label: 'House', value: 'House' },
                  { label: 'Condo', value: 'Condo' },
                ]}
              />
              <div className="flex items-end">
                <button disabled={savingPreferences} className="w-full rounded-lg bg-[#B71C1C] px-4 py-2.5 text-sm font-normal text-white transition hover:bg-[#971919] disabled:opacity-60">{savingPreferences ? 'Saving...' : 'Save preferences'}</button>
              </div>
            </form>
            <form onSubmit={changePassword} className="mt-6 grid gap-4 border-t border-[#D6DEEA] pt-6 sm:grid-cols-3">
              <div>
                <label htmlFor="current-password" className="text-sm font-normal text-[#475569]">Current password</label>
                <div className="relative mt-1.5">
                  <input id="current-password" required type={showCurrentPassword?'text':'password'} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 pr-11 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                  <button type="button" aria-label={showCurrentPassword?'Hide current password':'Show current password'} aria-pressed={showCurrentPassword} onClick={() => setShowCurrentPassword(!showCurrentPassword)} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-[#64748B] hover:text-[#12243F]">
                    {showCurrentPassword?<EyeOff size={18}/>:<Eye size={18}/>}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="new-password" className="text-sm font-normal text-[#475569]">New password</label>
                <div className="relative mt-1.5">
                  <input id="new-password" required minLength={10} type={showNewPassword?'text':'password'} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 pr-11 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                  <button type="button" aria-label={showNewPassword?'Hide new password':'Show new password'} aria-pressed={showNewPassword} onClick={() => setShowNewPassword(!showNewPassword)} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-[#64748B] hover:text-[#12243F]">
                    {showNewPassword?<EyeOff size={18}/>:<Eye size={18}/>}
                  </button>
                </div>
              </div>
              <div className="flex items-end"><button className="w-full rounded-lg border border-[#D6DEEA] px-4 py-2.5 text-sm font-normal text-[#B71C1C] hover:bg-[#F1F5F9]">Change password</button></div>
            </form>
          </section>
        </main>
      </div>

      <footer className="mt-auto border-t border-[#D6DEEA] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-7 text-center sm:flex-row sm:text-left lg:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="text-lg font-normal text-[#B71C1C]">Kaa Africa</Link>
            <span className="text-xs text-[#64748B]">© {currentYear} Kaa Africa. All rights reserved.</span>
          </div>
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-normal text-[#475569]">
            <Link to="/" className="hover:text-[#B71C1C]">About Us</Link>
            <Link to="/listings" className="hover:text-[#B71C1C]">Buy</Link>
            <Link to="/listings" className="hover:text-[#B71C1C]">Rent</Link>
            <Link to="/listings" className="hover:text-[#B71C1C]">New Projects</Link>
            <Link to="/listings" className="hover:text-[#B71C1C]">Find an Agent</Link>
            <Link to="/" className="hover:text-[#B71C1C]">Terms &amp; Privacy</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
