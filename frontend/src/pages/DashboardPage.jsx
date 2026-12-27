import { useCallback, useEffect, useState } from 'react'
import { ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import {
  exportDashboardCsvApi,
  getDashboardApi,
  triggerBrowserDownload,
} from '../lib/api'
import { REPORT_STATUS_META } from '../lib/constants'

function formatMetric(value, { suppressed = false, suffix = '', decimals = 0 } = {}) {
  if (suppressed || value === null || value === undefined) {
    return suppressed ? 'Disembunyikan' : 'Belum tersedia'
  }
  const num = Number(value)
  if (Number.isNaN(num)) return String(value)
  const formatted = decimals > 0 ? num.toFixed(decimals) : String(num)
  return `${formatted}${suffix}`
}

export function DashboardPage({ onNavigate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [trendMode, setTrendMode] = useState('monthly')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getDashboardApi()
      setData(res)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleExportCsv = async () => {
    setExporting(true)
    setExportError('')
    try {
      const { blob, filename } = await exportDashboardCsvApi()
      triggerBrowserDownload(blob, filename || 'simpul-dashboard.csv')
    } catch (err) {
      setExportError(err?.message || 'Gagal mengekspor data CSV.')
    } finally {
      setExporting(false)
    }
  }

  const maxCatCount = data
    ? Math.max(
        1,
        ...data.by_category
          .filter((r) => !r.suppressed && typeof r.count === 'number')
          .map((r) => r.count)
      )
    : 1

  const trendRows = data
    ? trendMode === 'monthly'
      ? data.trend_monthly || []
      : data.trend_semester || []
    : []

  const maxTrendCount = Math.max(
    1,
    ...trendRows
      .filter((r) => !r.suppressed && typeof r.count === 'number')
      .map((r) => r.count)
  )

  return (
    <WorkspaceLayout
      activeRoute="/staff/dashboard"
      onNavigate={onNavigate}
      title="Dashboard Evaluasi SIMPUL FT"
      subtitle="Agregat operasional SIMPUL FT. Kategori sensitif digabungkan dan disembunyikan bila total di bawah ambang privasi (< 5 kasus)."
      actions={
        <button
          type="button"
          disabled={exporting || loading || Boolean(error)}
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[44px] text-[13.5px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
        >
          {exporting ? 'Mengekspor...' : 'Ekspor CSV'}
        </button>
      }
    >
      {exportError && (
        <div className="mb-5">
          <InlineAlert tone="error">{exportError}</InlineAlert>
        </div>
      )}

      {loading && <LoadingState label="Memuat agregat dashboard..." />}
      {!loading && error && (
        <ErrorState
          title="Gagal memuat dashboard evaluasi"
          error={error}
          onRetry={load}
        />
      )}

      {!loading && !error && data && (
        <div className="space-y-7">
          {data.total_suppressed && (
            <InlineAlert tone="warning" title="Perlindungan Privasi Agregat Aktif">
              Jumlah laporan kategori sensitif berada di bawah ambang batas
              minimal (5 laporan). Total keseluruhan, rincian status, tren, dan
              persentase tindak lanjut disembunyikan secara otomatis agar jumlah
              kasus sensitif tidak dapat disimpulkan lewat selisih angka.
            </InlineAlert>
          )}

          {/* KPI Summary Strip */}
          <section
            aria-label="Ringkasan indikator layanan"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="bg-white border border-line rounded-lg p-5">
              <p className="text-[12.5px] font-semibold text-muted">
                Total Laporan
              </p>
              <p className="mt-2 text-[26px] font-extrabold tracking-[-0.02em] text-dark tabular-nums">
                {formatMetric(data.total_reports, {
                  suppressed: data.total_suppressed,
                })}
              </p>
            </div>

            <div className="bg-white border border-line rounded-lg p-5">
              <p className="text-[12.5px] font-semibold text-muted">
                Persentase Ditindaklanjuti
              </p>
              <p className="mt-2 text-[26px] font-extrabold tracking-[-0.02em] text-dark tabular-nums">
                {formatMetric(data.followed_up_percent, {
                  suppressed: data.total_suppressed,
                  suffix: '%',
                  decimals: 1,
                })}
              </p>
            </div>

            <div className="bg-white border border-line rounded-lg p-5">
              <p className="text-[12.5px] font-semibold text-muted">
                Rata-rata Respons Awal
              </p>
              <p className="mt-2 text-[26px] font-extrabold tracking-[-0.02em] text-dark tabular-nums">
                {formatMetric(data.avg_response_hours, {
                  suppressed: data.total_suppressed,
                  suffix: ' jam',
                  decimals: 1,
                })}
              </p>
            </div>

            <div className="bg-white border border-line rounded-lg p-5">
              <p className="text-[12.5px] font-semibold text-muted">
                Skor Kepuasan Pelapor
              </p>
              <p className="mt-2 text-[26px] font-extrabold tracking-[-0.02em] text-dark tabular-nums">
                {data.satisfaction_avg !== null && data.satisfaction_avg !== undefined
                  ? `${Number(data.satisfaction_avg).toFixed(2)} / 5`
                  : 'Belum ada'}
              </p>
              <p className="mt-1 text-[12px] text-muted">
                Responden:{' '}
                {data.satisfaction_suppressed
                  ? 'Disembunyikan'
                  : data.satisfaction_count ?? 0}
              </p>
            </div>
          </section>

          {/* Breakdown: Category & Status */}
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <section className="bg-white border border-line rounded-lg p-6 space-y-4">
              <h2 className="text-[18px] font-bold text-dark">
                Distribusi per Kategori
              </h2>
              <ul className="space-y-3.5">
                {data.by_category.map((row) => {
                  const pct =
                    !row.suppressed && typeof row.count === 'number'
                      ? Math.round((row.count / maxCatCount) * 100)
                      : 0
                  return (
                    <li key={row.category_code} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[13.5px]">
                        <span className="font-semibold text-dark">
                          {row.category_name}
                        </span>
                        <span className="font-semibold tabular-nums text-muted">
                          {row.suppressed
                            ? 'Disembunyikan (privasi)'
                            : `${row.count} laporan`}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-surface overflow-hidden">
                        {!row.suppressed && (
                          <div
                            className={`h-full rounded-full ${
                              row.is_sensitive ? 'bg-dark' : 'bg-accent'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section className="bg-white border border-line rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[18px] font-bold text-dark">
                  Ringkasan per Status
                </h2>
                <span className="text-[12.5px] text-muted">
                  Rata-rata selesai:{' '}
                  <strong className="text-dark">
                    {formatMetric(data.avg_resolution_hours, {
                      suppressed: data.total_suppressed,
                      suffix: ' jam',
                      decimals: 1,
                    })}
                  </strong>
                </span>
              </div>

              {data.by_status.length === 0 ? (
                <p className="text-[14px] text-muted">Belum ada laporan tercatat.</p>
              ) : (
                <div className="divide-y divide-line">
                  {data.by_status.map((row) => (
                    <div
                      key={row.status}
                      className="py-3 flex items-center justify-between gap-3 text-[14px]"
                    >
                      <span className="font-medium text-dark">
                        {REPORT_STATUS_META[row.status]?.label || row.status}
                      </span>
                      <span className="font-bold tabular-nums text-dark">
                        {row.suppressed ? 'Disembunyikan' : row.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Trends */}
          <section className="bg-white border border-line rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[18px] font-bold text-dark">Tren Pengaduan</h2>
              <div
                role="group"
                aria-label="Periode tren pengaduan"
                className="inline-flex rounded border border-line bg-surface p-1"
              >
                <button
                  type="button"
                  aria-pressed={trendMode === 'monthly'}
                  onClick={() => setTrendMode('monthly')}
                  className={`px-3.5 min-h-[36px] rounded text-[13px] font-semibold ${
                    trendMode === 'monthly'
                      ? 'bg-dark text-white'
                      : 'text-dark hover:bg-white'
                  }`}
                >
                  Per Bulan
                </button>
                <button
                  type="button"
                  aria-pressed={trendMode === 'semester'}
                  onClick={() => setTrendMode('semester')}
                  className={`px-3.5 min-h-[36px] rounded text-[13px] font-semibold ${
                    trendMode === 'semester'
                      ? 'bg-dark text-white'
                      : 'text-dark hover:bg-white'
                  }`}
                >
                  Per Semester
                </button>
              </div>
            </div>

            {trendRows.length === 0 ? (
              <p className="text-[14px] text-muted">
                Belum ada data tren pada periode ini.
              </p>
            ) : (
              <ul className="space-y-3">
                {trendRows.map((row) => {
                  const pct =
                    !row.suppressed && typeof row.count === 'number'
                      ? Math.round((row.count / maxTrendCount) * 100)
                      : 0
                  return (
                    <li
                      key={row.period}
                      className="flex flex-col gap-1.5 sm:grid sm:grid-cols-[110px_minmax(0,1fr)_140px] sm:items-center sm:gap-3 text-[13.5px]"
                    >
                      <div className="flex items-center justify-between gap-2 sm:contents">
                        <span className="font-mono font-semibold text-dark">
                          {row.period}
                        </span>
                        <span className="sm:order-3 text-right font-semibold tabular-nums text-muted text-[12.5px] sm:text-[13.5px]">
                          {row.suppressed ? 'Disembunyikan' : `${row.count} laporan`}
                        </span>
                      </div>
                      <div className="sm:order-2 h-3 rounded bg-surface overflow-hidden">
                        {!row.suppressed && (
                          <div
                            className="h-full rounded bg-accent"
                            style={{ width: `${pct}%` }}
                          />
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </WorkspaceLayout>
  )
}
