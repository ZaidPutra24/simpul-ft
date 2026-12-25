import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import { listNotificationsApi, markNotificationReadApi } from '../lib/api'
import { formatDateTime } from '../lib/constants'

const PAGE_SIZE = 50

export function NotificationsPage({ onNavigate }) {
  const { refreshUnreadCount } = useAuth()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [items, setItems] = useState([])
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [markingId, setMarkingId] = useState(null)

  const fetchList = useCallback(
    async (nextOffset = 0, append = false) => {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setError(null)
      try {
        const data = await listNotificationsApi({
          unread_only: unreadOnly,
          offset: nextOffset,
          limit: PAGE_SIZE,
        })
        const list = Array.isArray(data) ? data : []
        setItems((prev) => (append ? [...prev, ...list] : list))
        setOffset(nextOffset)
        setHasMore(list.length === PAGE_SIZE)
      } catch (err) {
        setError(err)
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [unreadOnly]
  )

  useEffect(() => {
    fetchList(0, false)
  }, [fetchList])

  const handleMarkRead = async (id) => {
    setMarkingId(id)
    try {
      const updated = await markNotificationReadApi(id)
      setItems((prev) =>
        unreadOnly
          ? prev.filter((item) => item.id !== id)
          : prev.map((item) => (item.id === id ? updated : item))
      )
      await refreshUnreadCount()
    } catch {
      // Keep item visible if request failed
    } finally {
      setMarkingId(null)
    }
  }

  return (
    <WorkspaceLayout
      activeRoute="/notifikasi"
      onNavigate={onNavigate}
      title="Notifikasi"
      subtitle="Pemberitahuan bersifat generik tanpa mencantumkan detail kasus demi menjaga privasi pelapor."
      actions={
        <div
          role="group"
          aria-label="Filter status baca notifikasi"
          className="inline-flex rounded border border-line bg-white p-1"
        >
          <button
            type="button"
            aria-pressed={!unreadOnly}
            onClick={() => setUnreadOnly(false)}
            className={`px-3.5 min-h-[38px] rounded text-[13px] font-semibold transition-colors ${
              !unreadOnly ? 'bg-dark text-white' : 'text-dark hover:bg-surface'
            }`}
          >
            Semua
          </button>
          <button
            type="button"
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly(true)}
            className={`px-3.5 min-h-[38px] rounded text-[13px] font-semibold transition-colors ${
              unreadOnly ? 'bg-dark text-white' : 'text-dark hover:bg-surface'
            }`}
          >
            Belum Dibaca
          </button>
        </div>
      }
    >
      {loading && <LoadingState label="Memuat notifikasi..." />}
      {!loading && error && (
        <ErrorState
          title="Gagal memuat notifikasi"
          error={error}
          onRetry={() => fetchList(0, false)}
        />
      )}
      {!loading && !error && items.length === 0 && (
        <EmptyState
          title={unreadOnly ? 'Tidak ada notifikasi belum dibaca' : 'Belum ada notifikasi'}
          description="Pembaruan status laporan, pesan baru, penugasan, atau jadwal mediasi akan tampil di sini."
        />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="space-y-3">
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li
                key={item.id}
                className={`rounded-lg border p-5 flex flex-wrap items-start justify-between gap-4 ${
                  item.is_read
                    ? 'bg-white border-line'
                    : 'bg-[#fffdf5] border-accent'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-bold text-dark">
                      {item.title}
                    </h2>
                    {!item.is_read && (
                      <span className="inline-block rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-dark">
                        Baru
                      </span>
                    )}
                  </div>
                  <p className="text-[14px] text-dark/85 leading-[1.55]">
                    {item.body}
                  </p>
                  <p className="text-[12px] text-muted">
                    {formatDateTime(item.created_at)}
                    {item.read_at ? ` · Dibaca ${formatDateTime(item.read_at)}` : ''}
                  </p>
                </div>

                {!item.is_read && (
                  <button
                    type="button"
                    disabled={markingId === item.id}
                    onClick={() => handleMarkRead(item.id)}
                    className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[42px] text-[13px] font-semibold text-dark hover:border-dark disabled:opacity-60 shrink-0"
                  >
                    {markingId === item.id ? 'Menyimpan...' : 'Tandai Dibaca'}
                  </button>
                )}
              </li>
            ))}
          </ul>

          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => fetchList(offset + PAGE_SIZE, true)}
                className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:border-dark disabled:opacity-60"
              >
                {loadingMore ? 'Memuat...' : 'Muat Lebih Banyak'}
              </button>
            </div>
          )}
        </div>
      )}
    </WorkspaceLayout>
  )
}
