import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { listNotificationsApi, markNotificationReadApi } from '../lib/api'
import { formatDateTime } from '../lib/constants'
import { Icon } from './Icon'

export function NotificationBell({ onNavigate, variant = 'light' }) {
  const { unreadCount, refreshUnreadCount } = useAuth()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [markingId, setMarkingId] = useState(null)
  const containerRef = useRef(null)

  const loadLatest = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listNotificationsApi({
        unread_only: false,
        offset: 0,
        limit: 5,
      })
      setItems(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    loadLatest()
    refreshUnreadCount()
  }, [open, loadLatest, refreshUnreadCount])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  const handleMarkRead = async (id) => {
    setMarkingId(id)
    try {
      const updated = await markNotificationReadApi(id)
      setItems((prev) => prev.map((item) => (item.id === id ? updated : item)))
      await refreshUnreadCount()
    } catch {
      // Keep current state if marking fails
    } finally {
      setMarkingId(null)
    }
  }

  const buttonTone =
    variant === 'dark'
      ? 'border-white/20 bg-white/5 text-white hover:bg-white/10'
      : 'border-line bg-white text-dark hover:bg-surface hover:border-dark/25'

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
        className={`relative inline-flex items-center justify-center w-[42px] h-[42px] rounded border transition-colors ${buttonTone}`}
      >
        <Icon name="bell" className="!w-[19px] !h-[19px]" />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-accent text-dark text-[11px] font-bold leading-none ring-2 ${
              variant === 'dark' ? 'ring-dark' : 'ring-white'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifikasi terbaru"
          className="fixed left-3 right-3 top-[68px] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[340px] bg-white border border-line rounded-lg shadow-lg z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-dark">Notifikasi</h2>
            {unreadCount > 0 && (
              <span className="text-[12px] font-semibold text-accent-ink">
                {unreadCount} belum dibaca
              </span>
            )}
          </div>

          <div className="max-h-[340px] overflow-y-auto">
            {loading && (
              <p className="px-4 py-6 text-[13px] text-muted text-center">
                Memuat notifikasi...
              </p>
            )}

            {!loading && error && (
              <div className="px-4 py-5 text-center space-y-2.5">
                <p className="text-[13px] text-[#b42318]">
                  Gagal memuat notifikasi.
                </p>
                <button
                  type="button"
                  onClick={loadLatest}
                  className="inline-flex items-center justify-center rounded border border-line bg-white px-3 min-h-[36px] text-[12.5px] font-semibold text-dark hover:border-dark/40"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {!loading && !error && items.length === 0 && (
              <p className="px-4 py-6 text-[13px] text-muted text-center">
                Belum ada notifikasi baru.
              </p>
            )}

            {!loading && !error && items.length > 0 && (
              <ul className="divide-y divide-line">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className={`px-4 py-3 space-y-1.5 ${
                      item.is_read ? 'bg-white' : 'bg-[#fffdf5]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-bold text-dark leading-snug">
                        {item.title}
                      </p>
                      {!item.is_read && (
                        <span className="shrink-0 w-2 h-2 mt-1.5 rounded-full bg-accent" aria-label="Belum dibaca" />
                      )}
                    </div>
                    <p className="text-[12.5px] text-muted leading-[1.45] line-clamp-2">
                      {item.body}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11.5px] text-muted">
                        {formatDateTime(item.created_at)}
                      </span>
                      {!item.is_read && (
                        <button
                          type="button"
                          disabled={markingId === item.id}
                          onClick={() => handleMarkRead(item.id)}
                          className="text-[12px] font-semibold text-accent-ink hover:underline disabled:opacity-60"
                        >
                          {markingId === item.id ? 'Menyimpan...' : 'Tandai dibaca'}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-line bg-surface">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onNavigate('/notifikasi')
              }}
              className="w-full min-h-[38px] inline-flex items-center justify-center rounded text-[13px] font-semibold text-dark hover:bg-white border border-transparent hover:border-line transition-colors"
            >
              Lihat semua notifikasi
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
