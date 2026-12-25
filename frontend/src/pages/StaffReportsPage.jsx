import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { StatusBadge } from '../components/StatusBadge'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import { FALLBACK_CATEGORIES } from '../data/simpulData'
import {
  addStaffReportMessageApi,
  assignReportOfficerApi,
  changeReportCategoryApi,
  downloadEvidenceApi,
  getStaffReportDetailApi,
  listReportCategories,
  listStaffReportsApi,
  listUsersApi,
  triggerBrowserDownload,
  updateReportStatusApi,
} from '../lib/api'
import {
  REPORT_STATUS_META,
  REPORT_TRANSITIONS,
  formatDateTime,
  hasAnyRole,
  toIsoUtc,
} from '../lib/constants'

const PAGE_SIZE = 50

export function StaffReportsPage({ reportIdParam = '', onNavigate }) {
  const { roles } = useAuth()
  const isAuditorOnly =
    roles.includes('auditor') &&
    !hasAnyRole(roles, ['admin_simpul', 'petugas_simpul', 'satgas_ppkpt', 'super_admin'])
  const canAssignOrRecategorize = hasAnyRole(roles, [
    'admin_simpul',
    'satgas_ppkpt',
    'super_admin',
  ])
  const canLoadUsers = roles.includes('super_admin')

  const [categories, setCategories] = useState(FALLBACK_CATEGORIES)
  const [officers, setOfficers] = useState([])

  // Queue filters & data
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [urgencyFilter, setUrgencyFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [offset, setOffset] = useState(0)
  const [queue, setQueue] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingQueue, setLoadingQueue] = useState(true)
  const [queueError, setQueueError] = useState(null)

  // Detail state
  const [selectedId, setSelectedId] = useState(reportIdParam || '')
  const [detail, setDetail] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState(null)

  // Mutation states
  const [nextStatus, setNextStatus] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [reportedUserId, setReportedUserId] = useState('')
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const [officerIdInput, setOfficerIdInput] = useState('')
  const [assignNote, setAssignNote] = useState('')
  const [assigning, setAssigning] = useState(false)

  const [newCategoryCode, setNewCategoryCode] = useState('')
  const [changingCat, setChangingCat] = useState(false)

  const [staffMessage, setStaffMessage] = useState('')
  const [sendingMsg, setSendingMsg] = useState(false)

  const [downloadingId, setDownloadingId] = useState(null)
  const [actionAlert, setActionAlert] = useState(null)

  useEffect(() => {
    setSelectedId(reportIdParam || '')
  }, [reportIdParam])

  useEffect(() => {
    listReportCategories()
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setCategories(res)
      })
      .catch(() => {})
    if (canLoadUsers) {
      listUsersApi({ offset: 0, limit: 200 })
        .then((res) => {
          if (Array.isArray(res)) {
            setOfficers(
              res.filter(
                (u) =>
                  u.is_active &&
                  hasAnyRole(u.role_codes, [
                    'petugas_simpul',
                    'satgas_ppkpt',
                    'admin_simpul',
                    'super_admin',
                  ])
              )
            )
          }
        })
        .catch(() => {})
    }
  }, [canLoadUsers])

  const loadQueue = useCallback(
    async (nextOffset = 0, append = false) => {
      setLoadingQueue(true)
      setQueueError(null)
      try {
        const data = await listStaffReportsApi({
          status: statusFilter || undefined,
          category_code: categoryFilter || undefined,
          urgency: urgencyFilter || undefined,
          date_from: dateFrom ? toIsoUtc(`${dateFrom}T00:00`) : undefined,
          date_to: dateTo ? toIsoUtc(`${dateTo}T23:59`) : undefined,
          offset: nextOffset,
          limit: PAGE_SIZE,
        })
        const list = Array.isArray(data) ? data : []
        setQueue((prev) => (append ? [...prev, ...list] : list))
        setOffset(nextOffset)
        setHasMore(list.length === PAGE_SIZE)
      } catch (err) {
        setQueueError(err)
      } finally {
        setLoadingQueue(false)
      }
    },
    [statusFilter, categoryFilter, urgencyFilter, dateFrom, dateTo]
  )

  useEffect(() => {
    loadQueue(0, false)
  }, [loadQueue])

  const loadDetail = useCallback(async (reportId) => {
    if (!reportId) {
      setDetail(null)
      return
    }
    setLoadingDetail(true)
    setDetailError(null)
    setActionAlert(null)
    try {
      const data = await getStaffReportDetailApi(reportId)
      setDetail(data)
      const allowedNext = REPORT_TRANSITIONS[data.status] || []
      setNextStatus(allowedNext[0] || '')
      setNewCategoryCode(data.category_code || '')
      setOfficerIdInput(data.assigned_officer_id || '')
    } catch (err) {
      setDetailError(err)
      setDetail(null)
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  useEffect(() => {
    if (selectedId) loadDetail(selectedId)
    else setDetail(null)
  }, [selectedId, loadDetail])

  const openReport = (id) => {
    setSelectedId(id)
    onNavigate(`/staff/laporan/${encodeURIComponent(id)}`)
  }

  const backToQueue = () => {
    setSelectedId('')
    setDetail(null)
    onNavigate('/staff/laporan')
    loadQueue(0, false)
  }

  const handleUpdateStatus = async (e) => {
    e.preventDefault()
    if (!detail || !nextStatus) return
    if (nextStatus === 'ditolak' && !statusNote.trim()) {
      setActionAlert({ tone: 'error', text: 'Alasan penolakan wajib diisi.' })
      return
    }
    setUpdatingStatus(true)
    setActionAlert(null)
    try {
      const payload = {
        to_status: nextStatus,
        note: statusNote.trim(),
      }
      if (
        detail.status === 'diajukan' &&
        nextStatus === 'diverifikasi' &&
        reportedUserId.trim()
      ) {
        payload.reported_user_id = reportedUserId.trim()
      }
      const updated = await updateReportStatusApi(selectedId, payload)
      setDetail(updated)
      const allowedNext = REPORT_TRANSITIONS[updated.status] || []
      setNextStatus(allowedNext[0] || '')
      setStatusNote('')
      setReportedUserId('')
      setActionAlert({ tone: 'success', text: 'Status laporan berhasil diperbarui.' })
    } catch (err) {
      setActionAlert({ tone: 'error', text: err?.message || 'Gagal memperbarui status.' })
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleAssignOfficer = async (e) => {
    e.preventDefault()
    if (!detail || !officerIdInput.trim()) return
    setAssigning(true)
    setActionAlert(null)
    try {
      await assignReportOfficerApi(selectedId, {
        officer_id: officerIdInput.trim(),
        note: assignNote.trim(),
      })
      setAssignNote('')
      setActionAlert({ tone: 'success', text: 'Petugas berhasil ditugaskan.' })
      await loadDetail(selectedId)
    } catch (err) {
      setActionAlert({ tone: 'error', text: err?.message || 'Gagal menugaskan petugas.' })
    } finally {
      setAssigning(false)
    }
  }

  const handleChangeCategory = async (e) => {
    e.preventDefault()
    if (!detail || !newCategoryCode || newCategoryCode === detail.category_code) return
    setChangingCat(true)
    setActionAlert(null)
    try {
      const updated = await changeReportCategoryApi(selectedId, newCategoryCode)
      setDetail(updated)
      setActionAlert({
        tone: 'success',
        text: 'Kategori laporan berhasil diperbarui.',
      })
    } catch (err) {
      setActionAlert({ tone: 'error', text: err?.message || 'Gagal mengubah kategori.' })
    } finally {
      setChangingCat(false)
    }
  }

  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!detail || !staffMessage.trim()) return
    setSendingMsg(true)
    setActionAlert(null)
    try {
      await addStaffReportMessageApi(selectedId, staffMessage.trim())
      setStaffMessage('')
      setActionAlert({ tone: 'success', text: 'Pesan petugas terkirim ke pelapor.' })
    } catch (err) {
      setActionAlert({ tone: 'error', text: err?.message || 'Gagal mengirim pesan.' })
    } finally {
      setSendingMsg(false)
    }
  }

  const handleDownloadEvidence = async (fileId) => {
    if (!detail) return
    setDownloadingId(fileId)
    setActionAlert(null)
    try {
      const { blob, filename } = await downloadEvidenceApi(detail.ticket_no, fileId)
      triggerBrowserDownload(blob, filename || `bukti-${fileId}`)
    } catch (err) {
      setActionAlert({ tone: 'error', text: err?.message || 'Gagal mengunduh berkas bukti.' })
    } finally {
      setDownloadingId(null)
    }
  }

  const resetFilters = () => {
    setStatusFilter('')
    setCategoryFilter('')
    setUrgencyFilter('')
    setDateFrom('')
    setDateTo('')
  }

  if (selectedId) {
    const allowedTransitions = detail ? REPORT_TRANSITIONS[detail.status] || [] : []
    const canModifyThisReport =
      !isAuditorOnly &&
      (!detail?.is_sensitive || hasAnyRole(roles, ['satgas_ppkpt', 'super_admin']))

    return (
      <WorkspaceLayout
        activeRoute={`/staff/laporan/${selectedId}`}
        onNavigate={onNavigate}
        title={detail ? `Laporan ${detail.ticket_no}` : 'Detail Laporan Petugas'}
        subtitle="Penanganan laporan mengikuti aturan peran, state machine status, dan audit akses sensitif."
        actions={
          <button
            type="button"
            onClick={backToQueue}
            className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:border-dark transition-colors"
          >
            Kembali ke Antrean
          </button>
        }
      >
        {loadingDetail && <LoadingState label="Memuat detail laporan..." />}
        {!loadingDetail && detailError && (
          <ErrorState
            title="Detail laporan tidak dapat diakses"
            error={detailError}
            onRetry={() => loadDetail(selectedId)}
          />
        )}

        {!loadingDetail && detail && (
          <div className="space-y-6">
            {actionAlert && (
              <InlineAlert tone={actionAlert.tone}>{actionAlert.text}</InlineAlert>
            )}

            {/* Case Header & Content */}
            <section className="bg-white border border-line rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <p className="font-mono text-[13px] font-bold text-accent-ink">
                    {detail.ticket_no}
                  </p>
                  <h2 className="text-[22px] font-bold text-dark mt-0.5">
                    {detail.category_name}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {detail.is_sensitive && (
                    <span className="inline-flex items-center rounded border border-[#f2d070] bg-[#fff8e1] px-2.5 py-0.5 text-[12px] font-semibold text-[#5e4200]">
                      Sensitif
                    </span>
                  )}
                  <StatusBadge type="report" value={detail.status} />
                  <StatusBadge type="urgency" value={detail.urgency} />
                  <span className="inline-flex items-center rounded border border-line bg-surface px-2.5 py-0.5 text-[12px] font-semibold text-dark">
                    {detail.identity_mode}
                  </span>
                </div>
              </div>

              <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13.5px]">
                <div>
                  <dt className="text-muted">Lokasi</dt>
                  <dd className="font-semibold text-dark mt-0.5">{detail.location}</dd>
                </div>
                <div>
                  <dt className="text-muted">Waktu Kejadian</dt>
                  <dd className="font-semibold text-dark mt-0.5">
                    {formatDateTime(detail.incident_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Pihak Terkait</dt>
                  <dd className="font-semibold text-dark mt-0.5">
                    {detail.related_party || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Preferensi Kontak</dt>
                  <dd className="font-semibold text-dark mt-0.5">
                    {detail.contact_pref || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">ID Pelapor</dt>
                  <dd className="font-mono text-[12.5px] font-semibold text-dark mt-0.5 break-all">
                    {detail.reporter_id || 'Dirahasiakan / Anonim'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">ID Petugas Ditugaskan</dt>
                  <dd className="font-mono text-[12.5px] font-semibold text-dark mt-0.5 break-all">
                    {detail.assigned_officer_id || 'Belum ditugaskan'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Respons Pertama</dt>
                  <dd className="font-semibold text-dark mt-0.5">
                    {formatDateTime(detail.first_response_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Ditutup / Selesai</dt>
                  <dd className="font-semibold text-dark mt-0.5">
                    {formatDateTime(detail.closed_at)}
                  </dd>
                </div>
              </dl>

              <div className="rounded border border-line bg-surface p-4 text-[14.5px] leading-[1.65] text-dark whitespace-pre-line">
                {detail.description}
              </div>

              {/* Evidence */}
              <div className="pt-4 border-t border-line">
                <h3 className="text-[15px] font-bold text-dark mb-3">
                  Berkas Bukti ({detail.evidence_file_ids.length})
                </h3>
                {detail.evidence_file_ids.length === 0 ? (
                  <p className="text-[13.5px] text-muted">Tidak ada berkas bukti.</p>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {detail.evidence_file_ids.map((fileId, idx) => (
                      <button
                        key={fileId}
                        type="button"
                        disabled={downloadingId === fileId}
                        onClick={() => handleDownloadEvidence(fileId)}
                        className="inline-flex items-center gap-2 rounded border border-dark/25 bg-white px-4 min-h-[42px] text-[13px] font-semibold text-dark hover:border-dark disabled:opacity-60"
                      >
                        <span>
                          {downloadingId === fileId
                            ? 'Mengunduh...'
                            : `Unduh Bukti #${idx + 1}`}
                        </span>
                        <span className="font-mono text-[11px] text-muted">
                          {String(fileId).slice(0, 8)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Staff Actions Grid */}
            {canModifyThisReport && (
              <div className="grid lg:grid-cols-2 gap-6 items-start">
                {/* Update Status */}
                <section className="bg-white border border-line rounded-lg p-6 space-y-4">
                  <h3 className="text-[17px] font-bold text-dark">
                    Perbarui Status Laporan
                  </h3>
                  {allowedTransitions.length === 0 ? (
                    <p className="text-[13.5px] text-muted">
                      Laporan berada pada status akhir (
                      <strong>{REPORT_STATUS_META[detail.status]?.label}</strong>) dan
                      tidak memiliki transisi status lanjutan.
                    </p>
                  ) : (
                    <form onSubmit={handleUpdateStatus} className="space-y-3.5">
                      <div>
                        <label
                          htmlFor="staff-next-status"
                          className="block text-[13.5px] font-bold text-dark mb-1"
                        >
                          Status Tujuan
                        </label>
                        <select
                          id="staff-next-status"
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="w-full h-[44px] px-3 rounded border border-line bg-white text-[14px]"
                        >
                          {allowedTransitions.map((st) => (
                            <option key={st} value={st}>
                              {REPORT_STATUS_META[st]?.label || st}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="staff-status-note"
                          className="block text-[13.5px] font-bold text-dark mb-1"
                        >
                          Catatan Status{' '}
                          {nextStatus === 'ditolak' && (
                            <span className="text-[#b42318]">(wajib untuk ditolak)</span>
                          )}
                        </label>
                        <textarea
                          id="staff-status-note"
                          rows={3}
                          value={statusNote}
                          onChange={(e) => setStatusNote(e.target.value)}
                          placeholder="Tuliskan ringkasan verifikasi atau tindak lanjut..."
                          className="w-full p-3 rounded border border-line text-[13.5px]"
                        />
                      </div>

                      {detail.status === 'diajukan' && nextStatus === 'diverifikasi' && (
                        <div>
                          <label
                            htmlFor="staff-reported-user"
                            className="block text-[13px] font-bold text-dark mb-1"
                          >
                            UUID Akun Pihak Terlapor (opsional, mencegah akses pihak
                            terlapor)
                          </label>
                          <input
                            id="staff-reported-user"
                            type="text"
                            value={reportedUserId}
                            onChange={(e) => setReportedUserId(e.target.value)}
                            placeholder="Opsional: UUID akun terlapor"
                            className="w-full h-[44px] px-3 rounded border border-line font-mono text-[13px]"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={updatingStatus}
                        className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60"
                      >
                        {updatingStatus ? 'Menyimpan...' : 'Simpan Perubahan Status'}
                      </button>
                    </form>
                  )}
                </section>

                {/* Send Message to Reporter */}
                <section className="bg-white border border-line rounded-lg p-6 space-y-4">
                  <h3 className="text-[17px] font-bold text-dark">
                    Kirim Pesan ke Pelapor
                  </h3>
                  <form onSubmit={handleSendMessage} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="staff-msg-input"
                        className="block text-[13.5px] font-bold text-dark mb-1"
                      >
                        Isi Pesan
                      </label>
                      <textarea
                        id="staff-msg-input"
                        rows={4}
                        value={staffMessage}
                        onChange={(e) => setStaffMessage(e.target.value)}
                        placeholder="Sampaikan permintaan klarifikasi atau hasil penanganan kepada pelapor..."
                        className="w-full p-3 rounded border border-line text-[13.5px]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={sendingMsg || !staffMessage.trim()}
                      className="inline-flex items-center justify-center rounded bg-dark px-5 min-h-[44px] text-[14px] font-semibold text-white hover:bg-[#32353b] disabled:opacity-60"
                    >
                      {sendingMsg ? 'Mengirim...' : 'Kirim Pesan'}
                    </button>
                  </form>
                </section>

                {/* Assign Officer */}
                {canAssignOrRecategorize && (
                  <section className="bg-white border border-line rounded-lg p-6 space-y-4">
                    <h3 className="text-[17px] font-bold text-dark">
                      Penugasan Petugas
                    </h3>
                    <p className="text-[13px] text-muted">
                      {detail.is_sensitive
                        ? 'Laporan sensitif hanya boleh ditugaskan kepada akun dengan peran Satgas PPKPT.'
                        : 'Tugaskan petugas penanggung jawab untuk menangani laporan ini.'}
                    </p>
                    <form onSubmit={handleAssignOfficer} className="space-y-3.5">
                      {officers.length > 0 ? (
                        <div>
                          <label
                            htmlFor="assign-officer-select"
                            className="block text-[13.5px] font-bold text-dark mb-1"
                          >
                            Pilih Petugas
                          </label>
                          <select
                            id="assign-officer-select"
                            value={officerIdInput}
                            onChange={(e) => setOfficerIdInput(e.target.value)}
                            className="w-full h-[44px] px-3 rounded border border-line bg-white text-[13.5px]"
                          >
                            <option value="">Pilih petugas...</option>
                            {officers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name} ({u.nim_nip})
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label
                            htmlFor="assign-officer-uuid"
                            className="block text-[13.5px] font-bold text-dark mb-1"
                          >
                            UUID Petugas
                          </label>
                          <input
                            id="assign-officer-uuid"
                            type="text"
                            value={officerIdInput}
                            onChange={(e) => setOfficerIdInput(e.target.value)}
                            placeholder="Masukkan UUID akun petugas"
                            className="w-full h-[44px] px-3 rounded border border-line font-mono text-[13px]"
                          />
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="assign-note"
                          className="block text-[13.5px] font-bold text-dark mb-1"
                        >
                          Catatan Penugasan (opsional)
                        </label>
                        <input
                          id="assign-note"
                          type="text"
                          value={assignNote}
                          onChange={(e) => setAssignNote(e.target.value)}
                          placeholder="Instruksi singkat untuk petugas"
                          className="w-full h-[44px] px-3 rounded border border-line text-[13.5px]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={assigning || !officerIdInput.trim()}
                        className="inline-flex items-center justify-center rounded border border-dark bg-white px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-surface disabled:opacity-60"
                      >
                        {assigning ? 'Menugaskan...' : 'Tugaskan Petugas'}
                      </button>
                    </form>
                  </section>
                )}

                {/* Change Category */}
                {canAssignOrRecategorize && (
                  <section className="bg-white border border-line rounded-lg p-6 space-y-4">
                    <h3 className="text-[17px] font-bold text-dark">
                      Ubah Kategori Laporan
                    </h3>
                    <p className="text-[13px] text-muted">
                      Jika diubah menjadi kategori sensitif, mediasi yang sedang
                      berjalan pada laporan ini akan dibatalkan otomatis.
                    </p>
                    <form onSubmit={handleChangeCategory} className="space-y-3.5">
                      <div>
                        <label
                          htmlFor="change-cat-select"
                          className="block text-[13.5px] font-bold text-dark mb-1"
                        >
                          Kategori Baru
                        </label>
                        <select
                          id="change-cat-select"
                          value={newCategoryCode}
                          onChange={(e) => setNewCategoryCode(e.target.value)}
                          className="w-full h-[44px] px-3 rounded border border-line bg-white text-[14px]"
                        >
                          {categories.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.name}
                              {c.is_sensitive ? ' (Sensitif)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={
                          changingCat || !newCategoryCode || newCategoryCode === detail.category_code
                        }
                        className="inline-flex items-center justify-center rounded border border-dark/30 bg-white px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:border-dark disabled:opacity-60"
                      >
                        {changingCat ? 'Memperbarui...' : 'Simpan Kategori Baru'}
                      </button>
                    </form>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </WorkspaceLayout>
    )
  }

  return (
    <WorkspaceLayout
      activeRoute="/staff/laporan"
      onNavigate={onNavigate}
      title="Antrean Laporan"
      subtitle="Daftar laporan sesuai kewenangan peran Anda. Laporan sensitif hanya tampil untuk Satgas PPKPT, Super Admin, dan Auditor."
    >
      {/* Filters */}
      <section className="bg-white border border-line rounded-lg p-5 mb-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div>
            <label
              htmlFor="filter-status"
              className="block text-[12px] font-bold text-muted uppercase tracking-[0.04em] mb-1"
            >
              Status
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
            >
              <option value="">Semua Status</option>
              {Object.entries(REPORT_STATUS_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-category"
              className="block text-[12px] font-bold text-muted uppercase tracking-[0.04em] mb-1"
            >
              Kategori
            </label>
            <select
              id="filter-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-urgency"
              className="block text-[12px] font-bold text-muted uppercase tracking-[0.04em] mb-1"
            >
              Urgensi
            </label>
            <select
              id="filter-urgency"
              value={urgencyFilter}
              onChange={(e) => setUrgencyFilter(e.target.value)}
              className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
            >
              <option value="">Semua Urgensi</option>
              <option value="tinggi">Tinggi</option>
              <option value="normal">Normal</option>
              <option value="rendah">Rendah</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-date-from"
              className="block text-[12px] font-bold text-muted uppercase tracking-[0.04em] mb-1"
            >
              Dari Tanggal
            </label>
            <input
              id="filter-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
            />
          </div>

          <div>
            <label
              htmlFor="filter-date-to"
              className="block text-[12px] font-bold text-muted uppercase tracking-[0.04em] mb-1"
            >
              Sampai Tanggal
            </label>
            <input
              id="filter-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
            />
          </div>
        </div>

        {(statusFilter || categoryFilter || urgencyFilter || dateFrom || dateTo) && (
          <div className="mt-3 pt-3 border-t border-line flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-[13px] font-semibold text-accent-ink hover:underline min-h-[36px]"
            >
              Reset Semua Filter
            </button>
          </div>
        )}
      </section>

      {loadingQueue && <LoadingState label="Memuat antrean laporan..." />}
      {!loadingQueue && queueError && (
        <ErrorState
          title="Gagal memuat antrean laporan"
          error={queueError}
          onRetry={() => loadQueue(0, false)}
        />
      )}
      {!loadingQueue && !queueError && queue.length === 0 && (
        <EmptyState
          title="Tidak ada laporan yang cocok"
          description="Belum ada laporan pada cakupan peran atau kriteria filter saat ini."
        />
      )}

      {!loadingQueue && !queueError && queue.length > 0 && (
        <div className="space-y-4">
          <div className="bg-white border border-line rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-line bg-surface text-[12px] uppercase tracking-[0.04em] text-muted">
                    <th className="py-3 px-4 font-bold">Tiket</th>
                    <th className="py-3 px-4 font-bold">Kategori</th>
                    <th className="py-3 px-4 font-bold">Identitas</th>
                    <th className="py-3 px-4 font-bold">Urgensi</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold">Masuk</th>
                    <th className="py-3 px-4 font-bold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {queue.map((item) => (
                    <tr key={item.id} className="hover:bg-surface/60">
                      <td className="py-3.5 px-4 font-mono font-semibold text-dark whitespace-nowrap">
                        {item.ticket_no}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-dark">
                          {item.category_name}
                        </span>
                        {item.is_sensitive && (
                          <span className="ml-2 inline-block rounded bg-[#fff8e1] border border-[#f2d070] px-1.5 py-0.5 text-[11px] font-semibold text-[#5e4200]">
                            Sensitif
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-muted">
                        {item.identity_mode}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge type="urgency" value={item.urgency} />
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge type="report" value={item.status} />
                      </td>
                      <td className="py-3.5 px-4 text-muted whitespace-nowrap">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openReport(item.id)}
                          className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-3.5 min-h-[38px] text-[12.5px] font-semibold text-dark hover:border-dark"
                        >
                          Kelola
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {hasMore && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => loadQueue(offset + PAGE_SIZE, true)}
                className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:border-dark"
              >
                Muat Lebih Banyak
              </button>
            </div>
          )}
        </div>
      )}
    </WorkspaceLayout>
  )
}
