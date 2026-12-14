import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { authHeaders, currentUser, notifyAuthChange, type HomeloUser } from '../lib/session'
import { dashboardLabelForRole, dashboardPathForRole } from '../lib/dashboardRoutes'
import { StyledDropdown } from '../components/StyledDropdown'
import { apiFetch as fetch } from '../lib/api'

type Preferences = {
  preferredArea: string
  minRent: string
  maxRent: string
  bedrooms: string
  propertyType: string
}

const emptyPreferences: Preferences = {
  preferredArea: '',
  minRent: '',
  maxRent: '',
  bedrooms: '',
  propertyType: '',
}

export function ProfilePage() {
  const user = currentUser()
  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [preferences, setPreferences] = useState<Preferences>(emptyPreferences)
  const [loadingProfile, setLoadingProfile] = useState(user?.role === 'TENANT')
  const [profileLoaded, setProfileLoaded] = useState(user?.role !== 'TENANT')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPreferences, setSavingPreferences] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (user?.role !== 'TENANT') return

    let active = true
    void (async () => {
      try {
        const [profileResponse, preferencesResponse] = await Promise.all([
          fetch('/api/my/profile', { headers: authHeaders() }),
          fetch('/api/my/preferences', { headers: authHeaders() }),
        ])
        const [profileData, preferencesData] = await Promise.all([
          profileResponse.json(),
          preferencesResponse.json(),
        ])
        if (!profileResponse.ok) throw new Error(profileData.error ?? 'Could not load your profile')
        if (!preferencesResponse.ok) throw new Error(preferencesData.error ?? 'Could not load your search preferences')
        if (active) {
          setFullName(profileData.user.fullName)
          setPhone(profileData.user.phone ?? '')
          setPreferences({
            preferredArea: preferencesData.preferred_area ?? '',
            minRent: preferencesData.min_rent?.toString() ?? '',
            maxRent: preferencesData.max_rent?.toString() ?? '',
            bedrooms: preferencesData.bedrooms?.toString() ?? '',
            propertyType: preferencesData.property_type ?? '',
          })
          setProfileLoaded(true)
        }
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load your profile')
      } finally {
        if (active) setLoadingProfile(false)
      }
    })()

    return () => { active = false }
  }, [user?.id, user?.role])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSavingProfile(true)
    try {
      const response = await fetch('/api/my/profile', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ fullName, phone }),
      })
      const data: { error?: string; user?: HomeloUser } = await response.json()
      if (!response.ok || !data.user) throw new Error(data.error ?? 'Could not update your profile')
      localStorage.setItem('homelo.user', JSON.stringify(data.user))
      setFullName(data.user.fullName)
      setPhone(data.user.phone ?? '')
      notifyAuthChange()
      setNotice('Your profile has been updated.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update your profile')
    } finally {
      setSavingProfile(false)
    }
  }

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (preferences.minRent && preferences.maxRent && Number(preferences.minRent) > Number(preferences.maxRent)) {
      setError('Minimum budget cannot be greater than maximum budget.')
      return
    }
    setSavingPreferences(true)
    try {
      const response = await fetch('/api/my/preferences', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          preferredArea: preferences.preferredArea.trim() || null,
          minRent: preferences.minRent === '' ? null : Number(preferences.minRent),
          maxRent: preferences.maxRent === '' ? null : Number(preferences.maxRent),
          bedrooms: preferences.bedrooms === '' ? null : Number(preferences.bedrooms),
          propertyType: preferences.propertyType || null,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Could not save your search preferences')
      setNotice('Your search preferences have been saved.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save your search preferences')
    } finally {
      setSavingPreferences(false)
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
      if (!response.ok) {
        throw new Error(data.error === 'CURRENT_PASSWORD_INCORRECT'
          ? 'Your current password is incorrect.'
          : data.error ?? 'Could not change your password')
      }
      setCurrentPassword('')
      setNewPassword('')
      setNotice('Your password has been changed.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not change your password')
    }
  }

  return (
    <main className="mx-auto min-h-[70vh] max-w-3xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#EAF0F8] text-[#B71C1C]"><UserRound size={21} /></span>
        <div>
          <h1 className="text-2xl font-normal text-[#12243F]">Profile</h1>
          <p className="mt-1 text-sm text-[#64748B]">Manage your personal information, preferences, and account security.</p>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-[#D6DEEA] bg-[#EAF0F8] p-4 text-sm text-[#0B3E8C]">{notice}</p>}

      {!user ? (
        <div className="rounded-xl border border-[#D6DEEA] bg-white p-6 text-center">
          <p className="text-[#475569]">Sign in to view and manage your profile.</p>
          <Link to="/login" className="mt-4 inline-flex rounded-lg bg-[#B71C1C] px-4 py-3 text-sm text-white">Sign in</Link>
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-[#D6DEEA] bg-white p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-4 border-b border-[#D6DEEA] pb-5">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#EAF0F8] text-xl text-[#B71C1C]">
                {user.fullName.trim().charAt(0).toUpperCase() || 'U'}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-lg font-normal text-[#12243F]">{fullName || user.fullName}</h2>
                <p className="truncate text-sm text-[#64748B]">{user.email}</p>
                <p className="mt-1 text-xs text-[#64748B]">{dashboardLabelForRole(user.role)}</p>
              </div>
            </div>

            {user.role === 'TENANT' ? (
              loadingProfile ? (
                <p role="status" className="text-sm text-[#64748B]">Loading your profile...</p>
              ) : profileLoaded ? (
                <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm text-[#475569]">Full name
                    <input required minLength={2} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                  </label>
                  <label className="text-sm text-[#475569]">Phone number
                    <input type="tel" autoComplete="tel" maxLength={32} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+254 7..." className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                  </label>
                  <div className="sm:col-span-2">
                    <button disabled={savingProfile} className="rounded-lg bg-[#B71C1C] px-4 py-3 text-sm text-white hover:bg-[#971919] disabled:opacity-60">
                      {savingProfile ? 'Saving...' : 'Save profile'}
                    </button>
                  </div>
                </form>
              ) : (
                <p role="status" className="text-sm text-[#64748B]">Profile details could not be loaded. Refresh the page to try again.</p>
              )
            ) : (
              <p className="text-sm text-[#475569]">Email address: {user.email}</p>
            )}
          </section>

          {user.role === 'TENANT' ? (
            <>
              <section className="rounded-xl border border-[#D6DEEA] bg-white p-5 sm:p-6">
                <h2 className="text-lg font-normal text-[#12243F]">Home search preferences</h2>
                <p className="mt-1 text-sm text-[#64748B]">We use these preferences to tailor the homes you see.</p>
                {loadingProfile ? (
                  <p role="status" className="mt-5 text-sm text-[#64748B]">Loading your preferences...</p>
                ) : !profileLoaded ? (
                  <p role="status" className="mt-5 text-sm text-[#64748B]">Preferences could not be loaded. Refresh the page to try again.</p>
                ) : (
                  <form onSubmit={savePreferences} className="mt-5 grid gap-4 sm:grid-cols-2">
                    <label className="text-sm text-[#475569]">Preferred area
                      <input value={preferences.preferredArea} onChange={(event) => setPreferences({ ...preferences, preferredArea: event.target.value })} maxLength={120} placeholder="e.g. Kilimani" className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                    </label>
                    <label className="text-sm text-[#475569]">Minimum monthly budget (KES)
                      <input type="number" min="0" value={preferences.minRent} onChange={(event) => setPreferences({ ...preferences, minRent: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                    </label>
                    <label className="text-sm text-[#475569]">Maximum monthly budget (KES)
                      <input type="number" min="1" value={preferences.maxRent} onChange={(event) => setPreferences({ ...preferences, maxRent: event.target.value })} className="mt-1.5 w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 text-[#12243F] outline-none focus:border-[#B71C1C]" />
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
                      <button disabled={savingPreferences} className="w-full rounded-lg bg-[#B71C1C] px-4 py-3 text-sm text-white hover:bg-[#971919] disabled:opacity-60">
                        {savingPreferences ? 'Saving...' : 'Save preferences'}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              <section className="rounded-xl border border-[#D6DEEA] bg-white p-5 sm:p-6">
                <h2 className="text-lg font-normal text-[#12243F]">Account security</h2>
                <p className="mt-1 text-sm text-[#64748B]">Change your password to keep your account secure.</p>
                <form onSubmit={changePassword} className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="profile-current-password" className="text-sm text-[#475569]">Current password</label>
                    <div className="relative mt-1.5">
                      <input id="profile-current-password" required type={showCurrentPassword ? 'text' : 'password'} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 pr-12 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                      <button type="button" aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'} aria-pressed={showCurrentPassword} onClick={() => setShowCurrentPassword(!showCurrentPassword)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-[#64748B] hover:text-[#12243F]">
                        {showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="profile-new-password" className="text-sm text-[#475569]">New password</label>
                    <div className="relative mt-1.5">
                      <input id="profile-new-password" required minLength={10} type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-lg border border-[#D6DEEA] px-3 py-2.5 pr-12 text-[#12243F] outline-none focus:border-[#B71C1C]" />
                      <button type="button" aria-label={showNewPassword ? 'Hide new password' : 'Show new password'} aria-pressed={showNewPassword} onClick={() => setShowNewPassword(!showNewPassword)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-[#64748B] hover:text-[#12243F]">
                        {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                  <button className="rounded-lg border border-[#D6DEEA] px-4 py-3 text-sm text-[#B71C1C] hover:bg-[#F1F5F9] sm:col-span-2 sm:justify-self-start">
                    Change password
                  </button>
                </form>
              </section>
            </>
          ) : (
            <section className="rounded-xl border border-[#D6DEEA] bg-white p-5 sm:p-6">
              <h2 className="text-lg font-normal text-[#12243F]">Account</h2>
              <p className="mt-2 text-sm text-[#475569]">Manage your {dashboardLabelForRole(user.role).toLowerCase()} account and listings from your dashboard.</p>
              <Link to={dashboardPathForRole(user.role)} className="mt-4 inline-flex rounded-lg bg-[#B71C1C] px-4 py-3 text-sm text-white hover:bg-[#971919]">Open dashboard</Link>
            </section>
          )}
        </>
      )}
    </main>
  )
}
