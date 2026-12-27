import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { StatusBadge } from '../components/StatusBadge'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import { listStaffAspirationsApi, respondAspirationApi } from '../lib/api'
import { ASPIRATION_STATUS_META, formatDateTime, hasAnyRole } from '../lib/constants'

export function StaffAspirationsPage({ onNavigate }) {
  const { roles } = useAuth()
  const canRespond = hasAnyRole(roles, ['admin_simpul', 'super_admin'])

  const [statusFilter, setStatusFilter] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [editingId, setEditingId] = useState(null)
  const [nextStatus, setNextStatus] = useState('ditanggapi')
  const [responseText, setResponseText] = useState('')
  const [saving, setSaving] = useState(false)
  const [alert, setAlert] = useState(null)

  const loadList = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listStaffAspirationsApi(statusFilter || undefined)
      setItems(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    loadList()
  }, [loadList])

  const startEdit = (item) => {
    setEditingId(item.id)
    setNextStatus(item.status === 'diajukan' ? 'ditanggapi' : item.status)
    setResponseText(item.response || '')
    setAlert(null)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!editingId) return
    if (nextStatus === 'ditanggapi' && !responseText.trim()) {
      setAlert({ tone: 'error', text: 'Tanggapan wajib diisi untuk status Ditanggapi.' })
      return
    }
    setSaving(true)
    setAlert(null)
    try {
      const updated = await respondAspirationApi(editingId, {
        status: nextStatus,
        response: responseText.trim(),
      })
      setItems((prev) => prev.map((a) => (a.id === editingId ? updated : a)))
      setEditingId(null)
      setAlert({ tone: 'success', text: 'Tanggapan aspirasi berhasil disimpan.' })
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal menyimpan tanggapan.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <WorkspaceLayout
      activeRoute="/staff/aspirasi"
      onNavigate={onNavigate}
      title="Aspirasi Masuk"
      subtitle="Tinjau saran dan masukan non-pengaduan dari mahasiswa serta berikan tanggapan resmi fakultas."
      actions={
        <div className="flex items-center gap-2.5">
          <label htmlFor="staff-asp-filter" className="text-[13px] font-bold text-dark">
            Status
          </label>
          <select
            id="staff-asp-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
          >
            <option value="">Semua Status</option>
            {Object.entries(ASPIRATION_STATUS_META).map(([k, meta]) => (
              <option key={k} value={k}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>
      }
    >
      {alert && (
        <div className="mb-5">
          <InlineAlert tone={alert.tone}>{alert.text}</InlineAlert>
        </div>
      )}

      {loading && <LoadingState label="Memuat daftar aspirasi..." />}
      {!loading && error && (
        <ErrorState
          title="Gagal memuat aspirasi"
          error={error}
          onRetry={loadList}
        />
      )}
      {!loading && !error && items.length === 0 && (
        <EmptyState
          title="Belum ada aspirasi masuk"
          description="Aspirasi mahasiswa akan muncul di sini sesuai filter status yang dipilih."
        />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="space-y-3.5">
          {items.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-line rounded-lg p-4 sm:p-6 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[16.5px] font-bold text-dark">{item.topic}</h2>
                  <p className="text-[12px] text-muted mt-0.5">
                    Diajukan {formatDateTime(item.created_at)}
                  </p>
                </div>
                <StatusBadge type="aspiration" value={item.status} />
              </div>

              <p className="text-[14px] text-dark/90 leading-[1.65] whitespace-pre-line">
                {item.content}
              </p>

              {item.response && editingId !== item.id && (
                <div className="rounded border-l-[3px] border-accent bg-surface p-3.5 text-[13.5px]">
                  <strong className="block text-[12px] uppercase tracking-[0.04em] text-accent-ink mb-1">
                    Tanggapan Resmi
                  </strong>
                  <p className="text-dark leading-[1.55] whitespace-pre-line">
                    {item.response}
                  </p>
                </div>
              )}

              {canRespond && editingId !== item.id && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[40px] text-[13px] font-semibold text-dark hover:border-dark"
                  >
                    {item.response ? 'Ubah Tanggapan' : 'Tanggapi Aspirasi'}
                  </button>
                </div>
              )}

              {canRespond && editingId === item.id && (
                <form
                  onSubmit={handleSave}
                  className="pt-4 mt-2 border-t border-line space-y-3"
                >
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`asp-st-${item.id}`}
                        className="block text-[13px] font-bold text-dark mb-1"
                      >
                        Status
                      </label>
                      <select
                        id={`asp-st-${item.id}`}
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
                      >
                        {Object.entries(ASPIRATION_STATUS_META).map(([k, meta]) => (
                          <option key={k} value={k}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor={`asp-resp-${item.id}`}
                      className="block text-[13px] font-bold text-dark mb-1"
                    >
                      Tanggapan Fakultas
                    </label>
                    <textarea
                      id={`asp-resp-${item.id}`}
                      rows={3}
                      value={responseText}
                      onChange={(e) => setResponseText(e.target.value)}
                      placeholder="Tuliskan tanggapan resmi dari fakultas..."
                      className="w-full p-3 rounded border border-line text-[13.5px]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded bg-accent px-5 min-h-[42px] text-[13.5px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60"
                    >
                      {saving ? 'Menyimpan...' : 'Simpan Tanggapan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded border border-line bg-white px-4 min-h-[42px] text-[13.5px] font-semibold text-dark"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </div>
      )}
    </WorkspaceLayout>
  )
}
