import { useEffect, useState } from 'react'
import { Bell, Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { authHeaders, currentUser } from '../lib/session'
import { apiFetch as fetch } from '../lib/api'

type NotificationItem = {
  id: string
  title: string
  message: string
  link: string | null
  read_at: string | null
  created_at: string
}

export function NotificationsPage() {
  const user = currentUser()
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (user?.role !== 'TENANT') return

    let active = true
    void fetch('/api/my/notifications', { headers: authHeaders() })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Could not load notifications')
        if (active) setNotifications(data)
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load notifications')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [user?.id, user?.role])

  async function markAsRead(notification: NotificationItem) {
    if (notification.read_at) return
    setError('')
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

  return (
    <main className="mx-auto min-h-[70vh] max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#EAF0F8] text-[#B71C1C]"><Bell size={21} /></span>
        <div>
          <h1 className="text-2xl font-normal text-[#12243F]">Notifications</h1>
          <p className="mt-1 text-sm text-[#64748B]">Updates for your Kaa Africa account.</p>
        </div>
      </div>

      {!user ? (
        <div className="rounded-xl border border-[#D6DEEA] bg-white p-6 text-center">
          <p className="text-[#475569]">Sign in to view your notifications.</p>
          <Link to="/login" className="mt-4 inline-flex rounded-lg bg-[#B71C1C] px-4 py-3 text-sm text-white">Sign in</Link>
        </div>
      ) : user.role !== 'TENANT' ? (
        <div className="rounded-xl border border-[#D6DEEA] bg-white p-6 text-center text-sm text-[#475569]">
          Notifications are not available for this account type yet.
        </div>
      ) : (
        <div className="space-y-3">
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
          {loading ? (
            <p role="status" className="rounded-xl border border-[#D6DEEA] bg-white p-6 text-sm text-[#64748B]">Loading notifications...</p>
          ) : notifications.length ? notifications.map((notification) => (
            <article key={notification.id} className={`rounded-xl border border-[#D6DEEA] bg-white p-4 ${notification.read_at ? '' : 'border-l-4 border-l-[#B71C1C]'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-normal text-[#12243F]">{notification.title}</h2>
                  <p className="mt-1 text-sm leading-6 text-[#475569]">{notification.message}</p>
                  <time className="mt-2 block text-xs text-[#64748B]" dateTime={notification.created_at}>
                    {new Date(notification.created_at).toLocaleString()}
                  </time>
                </div>
                {!notification.read_at && (
                  <button type="button" onClick={() => void markAsRead(notification)} aria-label={`Mark ${notification.title} as read`} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[#0B3E8C] hover:bg-[#EAF0F8]">
                    <Check size={18} />
                  </button>
                )}
              </div>
              {notification.link && <Link to={notification.link} className="mt-3 inline-flex text-sm text-[#B71C1C] hover:underline">View details</Link>}
            </article>
          )) : (
            !error && <p className="rounded-xl border border-[#D6DEEA] bg-white p-6 text-center text-sm text-[#64748B]">You have no notifications yet.</p>
          )}
        </div>
      )}
    </main>
  )
}
