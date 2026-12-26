import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews'
import { listContentPages } from '../lib/api'
import { CONTENT_CODE_LABELS, formatDateTime } from '../lib/constants'

const TAB_ORDER = ['panduan', 'hak_korban', 'prosedur', 'kontak_pendampingan']

export function InfoCenterPage({ onNavigate, initialCode = 'panduan' }) {
  const [pages, setPages] = useState([])
  const [activeCode, setActiveCode] = useState(
    TAB_ORDER.includes(initialCode) ? initialCode : 'panduan'
  )
  const [loading, setLoading] = useState(true)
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
      if (sorted.length > 0 && !sorted.some((p) => p.code === activeCode)) {
        setActiveCode(sorted[0].code)
      }
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [activeCode])

  useEffect(() => {
    load()
  }, [load])

  const activePage = pages.find((p) => p.code === activeCode) || pages[0] || null

  return (
    <main className="py-8 sm:py-10 px-5 sm:px-8 lg:px-10">
      <div className="max-w-[1080px] mx-auto">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[30px] sm:text-[38px] font-extrabold tracking-[-0.035em] text-dark leading-[1.12]">
              Panduan, Hak Korban, dan Prosedur
            </h1>
            <p className="mt-2.5 text-muted max-w-[660px] leading-[1.6]">
              Informasi resmi layanan SIMPUL FT yang dikelola langsung oleh
              Admin SIMPUL Fakultas Teknik Universitas Halu Oleo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/lapor')}
            className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[46px] text-[14px] font-semibold text-dark hover:bg-accent-hover transition-colors"
          >
            Buat Laporan
          </button>
        </div>

        {loading && <LoadingState label="Memuat konten informasi resmi..." />}
        {!loading && error && (
          <ErrorState
            title="Konten informasi belum dapat dimuat"
            error={error}
            onRetry={load}
          />
        )}
        {!loading && !error && pages.length === 0 && (
          <EmptyState
            title="Belum ada konten tersedia"
            description="Admin SIMPUL belum menerbitkan halaman panduan."
          />
        )}

        {!loading && !error && pages.length > 0 && (
          <div className="grid lg:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
            <div
              role="tablist"
              aria-label="Topik informasi layanan"
              className="bg-white border border-line rounded-lg p-2 flex lg:flex-col gap-1 overflow-x-auto"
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
                    className={`min-h-[44px] px-3.5 py-2.5 rounded text-left text-[14px] font-semibold whitespace-nowrap lg:whitespace-normal transition-colors ${
                      isSelected
                        ? 'bg-[#fff8e1] text-dark border-l-[3px] border-accent'
                        : 'text-dark/80 hover:bg-surface hover:text-dark'
                    }`}
                  >
                    {CONTENT_CODE_LABELS[page.code] || page.title}
                  </button>
                )
              })}
            </div>

            {activePage && (
              <article
                role="tabpanel"
                className="bg-white border border-line rounded-lg p-6 sm:p-9"
              >
                <div className="pb-5 mb-6 border-b border-line">
                  <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-accent-ink mb-1.5">
                    {CONTENT_CODE_LABELS[activePage.code] || activePage.code}
                  </p>
                  <h2 className="text-[24px] sm:text-[28px] font-bold tracking-[-0.025em] text-dark leading-[1.2]">
                    {activePage.title}
                  </h2>
                  <p className="mt-2 text-[12.5px] text-muted">
                    Terakhir diperbarui: {formatDateTime(activePage.updated_at)}
                  </p>
                </div>

                <div className="whitespace-pre-line text-[15px] leading-[1.75] text-dark/90">
                  {activePage.body}
                </div>
              </article>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
