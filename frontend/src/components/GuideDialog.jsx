import { useCallback, useEffect, useState } from 'react'
import { listContentPages } from '../lib/api'
import { CONTENT_CODE_LABELS, formatDateTime } from '../lib/constants'
import { EmptyState, ErrorState, LoadingState } from './StateViews'

const TAB_ORDER = ['panduan', 'hak_korban', 'prosedur', 'kontak_pendampingan']

export function GuideDialog({ open, onClose }) {
  const [pages, setPages] = useState([])
  const [activeCode, setActiveCode] = useState('panduan')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listContentPages()
      const sorted = [...(data || [])].sort(
        (a, b) => TAB_ORDER.indexOf(a.code) - TAB_ORDER.indexOf(b.code)
      )
      setPages(sorted)
      setActiveCode((prev) =>
        sorted.length > 0 && !sorted.some((p) => p.code === prev)
          ? sorted[0].code
          : prev
      )
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    load()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, load, onClose])

  if (!open) return null

  const activePage = pages.find((p) => p.code === activeCode) || pages[0] || null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-dialog-title"
        className="w-full max-w-[780px] max-h-[85vh] bg-white rounded-lg shadow-xl border border-line flex flex-col overflow-hidden"
      >
        <div className="px-5 sm:px-7 py-4 border-b border-line flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="guide-dialog-title"
              className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-dark"
            >
              Panduan & Informasi SIMPUL FT
            </h2>
            <p className="text-[12.5px] text-muted mt-0.5">
              Hak korban, prosedur penanganan, dan kanal pendampingan resmi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="w-10 h-10 rounded border border-line bg-white hover:bg-surface grid place-items-center text-[22px] leading-none text-dark shrink-0"
          >
            ×
          </button>
        </div>

        {!loading && !error && pages.length > 0 && (
          <div
            role="tablist"
            aria-label="Topik panduan layanan"
            className="px-5 sm:px-7 py-2.5 border-b border-line bg-surface flex items-center gap-1.5 overflow-x-auto shrink-0"
          >
            {pages.map((page) => {
              const isSelected = activePage?.code === page.code
              return (
                <button
                  key={page.code}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveCode(page.code)}
                  className={`min-h-[38px] px-3.5 rounded text-[13px] font-semibold whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-dark text-white'
                      : 'bg-transparent text-dark/80 hover:bg-white hover:text-dark'
                  }`}
                >
                  {CONTENT_CODE_LABELS[page.code] || page.title}
                </button>
              )
            })}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6">
          {loading && <LoadingState label="Memuat informasi panduan..." />}
          {!loading && error && (
            <ErrorState
              title="Panduan belum dapat dimuat"
              error={error}
              onRetry={load}
            />
          )}
          {!loading && !error && pages.length === 0 && (
            <EmptyState
              title="Belum ada konten panduan"
              description="Admin SIMPUL belum menerbitkan informasi layanan."
            />
          )}
          {!loading && !error && activePage && (
            <article role="tabpanel" className="space-y-4">
              <div className="pb-3.5 border-b border-line">
                <h3 className="text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-dark leading-[1.25]">
                  {activePage.title}
                </h3>
                <p className="mt-1 text-[12px] text-muted">
                  Terakhir diperbarui: {formatDateTime(activePage.updated_at)}
                </p>
              </div>
              <div className="whitespace-pre-line text-[14.5px] leading-[1.7] text-dark/90">
                {activePage.body}
              </div>
            </article>
          )}
        </div>

        <div className="px-5 sm:px-7 py-3 border-t border-line bg-surface flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 min-h-[40px] text-[13.5px] font-semibold text-dark hover:border-dark transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  )
}
