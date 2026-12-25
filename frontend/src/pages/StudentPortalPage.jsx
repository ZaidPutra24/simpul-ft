import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews'
import { StatusBadge } from '../components/StatusBadge'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import { listMyAspirationsApi, listMyReportsApi } from '../lib/api'
import { formatDateTime } from '../lib/constants'

export function StudentPortalPage({ onNavigate }) {
  const { user } = useAuth()
  const [reports, setReports] = useState([])
  const [aspirations, setAspirations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [repData, aspData] = await Promise.all([
        listMyReportsApi(),
        listMyAspirationsApi(),
      ])
      setReports(Array.isArray(repData) ? repData : [])
      setAspirations(Array.isArray(aspData) ? aspData : [])
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  return (
    <WorkspaceLayout
      activeRoute="/portal"
      onNavigate={onNavigate}
      title="Portal Layanan Saya"
      subtitle={`Masuk sebagai ${user?.name || '-'} (${user?.nim_nip || '-'}). Pantau laporan terdaftar dan aspirasi yang Anda ajukan.`}
      actions={
        <>
          <button
            type="button"
            onClick={() => onNavigate('/lapor')}
            className="inline-flex items-center justify-center rounded bg-accent px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:bg-accent-hover transition-colors"
          >
            Buat Laporan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/aspirasi')}
            className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:border-dark transition-colors"
          >
            Sampaikan Aspirasi
          </button>
        </>
      }
    >
      {loading && <LoadingState label="Memuat laporan dan aspirasi Anda..." />}
      {!loading && error && (
        <ErrorState
          title="Gagal memuat data portal"
          error={error}
          onRetry={loadData}
        />
      )}

      {!loading && !error && (
        <div className="space-y-8">
          {/* My Reports */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[19px] font-bold text-dark">
                Laporan Milik Saya ({reports.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/lacak')}
                className="text-[13.5px] font-semibold text-accent-ink hover:underline"
              >
                Lacak laporan anonim dengan PIN
              </button>
            </div>

            {reports.length === 0 ? (
              <EmptyState
                title="Belum ada laporan terdaftar pada akun ini"
                description="Laporan dengan mode Terbuka atau Rahasia akan tampil otomatis di sini. Laporan Anonim dipantau menggunakan nomor tiket dan PIN."
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate('/lapor')}
                    className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover"
                  >
                    Buat Laporan Pertama
                  </button>
                }
              />
            ) : (
              <div className="bg-white border border-line rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13.5px]">
                    <thead>
                      <tr className="border-b border-line bg-surface text-[12px] uppercase tracking-[0.04em] text-muted">
                        <th className="py-3 px-4 font-bold">Nomor Tiket</th>
                        <th className="py-3 px-4 font-bold">Kategori</th>
                        <th className="py-3 px-4 font-bold">Mode</th>
                        <th className="py-3 px-4 font-bold">Urgensi</th>
                        <th className="py-3 px-4 font-bold">Status</th>
                        <th className="py-3 px-4 font-bold">Diperbarui</th>
                        <th className="py-3 px-4 font-bold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {reports.map((rep) => (
                        <tr key={rep.ticket_no} className="hover:bg-surface/60">
                          <td className="py-3.5 px-4 font-mono font-semibold text-dark whitespace-nowrap">
                            {rep.ticket_no}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-dark">
                            {rep.category_name}
                          </td>
                          <td className="py-3.5 px-4 text-muted">
                            {rep.identity_mode}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge type="urgency" value={rep.urgency} />
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge type="report" value={rep.status} />
                          </td>
                          <td className="py-3.5 px-4 text-muted whitespace-nowrap">
                            {formatDateTime(rep.updated_at)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(
                                  `/lacak/${encodeURIComponent(rep.ticket_no)}`
                                )
                              }
                              className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-3.5 min-h-[38px] text-[12.5px] font-semibold text-dark hover:border-dark"
                            >
                              Lihat Detail
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* My Aspirations */}
          <section className="space-y-4">
            <h2 className="text-[19px] font-bold text-dark">
              Aspirasi Saya ({aspirations.length})
            </h2>

            {aspirations.length === 0 ? (
              <EmptyState
                title="Belum ada aspirasi yang dikirim"
                description="Sampaikan saran atau usulan peningkatan layanan Fakultas Teknik melalui halaman aspirasi."
              />
            ) : (
              <div className="space-y-3">
                {aspirations.map((asp) => (
                  <article
                    key={asp.id}
                    className="bg-white border border-line rounded-lg p-5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-[15.5px] font-bold text-dark">
                        {asp.topic}
                      </h3>
                      <StatusBadge type="aspiration" value={asp.status} />
                    </div>
                    <p className="text-[14px] text-dark/90 leading-[1.6] whitespace-pre-line">
                      {asp.content}
                    </p>
                    <p className="text-[12px] text-muted">
                      Dikirim {formatDateTime(asp.created_at)}
                    </p>
                    {asp.response && (
                      <div className="rounded border-l-[3px] border-accent bg-surface p-3.5 text-[13.5px]">
                        <strong className="block text-[12px] uppercase tracking-[0.04em] text-accent-ink mb-1">
                          Tanggapan Fakultas
                        </strong>
                        <p className="text-dark leading-[1.55] whitespace-pre-line">
                          {asp.response}
                        </p>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </WorkspaceLayout>
  )
}
