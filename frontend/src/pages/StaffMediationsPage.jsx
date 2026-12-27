import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { StatusBadge } from '../components/StatusBadge'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import {
  addMediationAgreementApi,
  getMediationApi,
  listMediationMonitoringApi,
  listMediationsApi,
  listStaffOfficersApi,
  scheduleMediationApi,
  updateMediationAgreementStatusApi,
  updateMediationResultApi,
} from '../lib/api'
import {
  AGREEMENT_STATUS_META,
  MEDIATION_STATUS_META,
  formatDate,
  formatDateTime,
  hasAnyRole,
  toIsoUtc,
} from '../lib/constants'

const MEDIATION_TRANSITIONS = {
  diajukan: ['dijadwalkan', 'ditolak', 'dibatalkan'],
  dijadwalkan: ['berlangsung', 'dibatalkan', 'ditolak'],
  berlangsung: ['selesai', 'dibatalkan'],
  selesai: [],
  dibatalkan: [],
  ditolak: [],
}

export function StaffMediationsPage({ onNavigate }) {
  const { roles } = useAuth()
  const canSchedule = hasAnyRole(roles, ['admin_simpul', 'super_admin'])
  const canManage = hasAnyRole(roles, ['admin_simpul', 'petugas_simpul', 'super_admin'])

  const [activeTab, setActiveTab] = useState('list')
  const [statusFilter, setStatusFilter] = useState('')
  const [mediations, setMediations] = useState([])
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState(null)

  const [selected, setSelected] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [officers, setOfficers] = useState([])

  useEffect(() => {
    if (!canSchedule) return
    listStaffOfficersApi()
      .then((res) => {
        if (Array.isArray(res)) setOfficers(res)
      })
      .catch(() => {})
  }, [canSchedule])

  // Monitoring agreements
  const [overdueOnly, setOverdueOnly] = useState(true)
  const [agreements, setAgreements] = useState([])
  const [loadingMon, setLoadingMon] = useState(false)
  const [monError, setMonError] = useState(null)

  // Schedule form
  const [mediatorId, setMediatorId] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [place, setPlace] = useState('')
  const [scheduleNote, setScheduleNote] = useState('')
  const [savingSchedule, setSavingSchedule] = useState(false)

  // Result form
  const [resultStatus, setResultStatus] = useState('selesai')
  const [resultNote, setResultNote] = useState('')
  const [savingResult, setSavingResult] = useState(false)

  // New agreement form
  const [agrContent, setAgrContent] = useState('')
  const [agrDueDate, setAgrDueDate] = useState('')
  const [savingAgr, setSavingAgr] = useState(false)

  const [alert, setAlert] = useState(null)

  const loadList = useCallback(async () => {
    setLoadingList(true)
    setListError(null)
    try {
      const data = await listMediationsApi({
        status: statusFilter || undefined,
        offset: 0,
        limit: 50,
      })
      setMediations(Array.isArray(data) ? data : [])
    } catch (err) {
      setListError(err)
    } finally {
      setLoadingList(false)
    }
  }, [statusFilter])

  const loadMonitoring = useCallback(async () => {
    setLoadingMon(true)
    setMonError(null)
    try {
      const data = await listMediationMonitoringApi(overdueOnly)
      setAgreements(Array.isArray(data) ? data : [])
    } catch (err) {
      setMonError(err)
    } finally {
      setLoadingMon(false)
    }
  }, [overdueOnly])

  useEffect(() => {
    if (activeTab === 'list') loadList()
    else loadMonitoring()
  }, [activeTab, loadList, loadMonitoring])

  const openDetail = async (id) => {
    setLoadingDetail(true)
    setAlert(null)
    try {
      const data = await getMediationApi(id)
      setSelected(data)
      setMediatorId(data.mediator_id || '')
      setPlace(data.place || '')
      setResultNote(data.result_note || '')
      const nextAllowed = MEDIATION_TRANSITIONS[data.status] || []
      setResultStatus(nextAllowed[0] || '')
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal membuka detail mediasi.' })
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleSchedule = async (e) => {
    e.preventDefault()
    if (!selected || !mediatorId.trim() || !scheduledAt || !place.trim()) {
      setAlert({
        tone: 'error',
        text: 'Mediator, waktu jadwal, dan tempat mediasi wajib diisi.',
      })
      return
    }
    setSavingSchedule(true)
    setAlert(null)
    try {
      const updated = await scheduleMediationApi(selected.id, {
        mediator_id: mediatorId.trim(),
        scheduled_at: toIsoUtc(scheduledAt),
        place: place.trim(),
        note: scheduleNote.trim(),
      })
      setSelected(updated)
      setScheduleNote('')
      setResultStatus((MEDIATION_TRANSITIONS[updated.status] || [])[0] || '')
      setAlert({ tone: 'success', text: 'Jadwal mediasi berhasil disimpan.' })
      loadList()
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal menjadwalkan mediasi.' })
    } finally {
      setSavingSchedule(false)
    }
  }

  const handleUpdateResult = async (e) => {
    e.preventDefault()
    if (!selected) return
    setSavingResult(true)
    setAlert(null)
    try {
      const updated = await updateMediationResultApi(selected.id, {
        status: resultStatus,
        result_note: resultNote.trim(),
      })
      setSelected(updated)
      setResultStatus((MEDIATION_TRANSITIONS[updated.status] || [])[0] || '')
      setAlert({ tone: 'success', text: 'Hasil mediasi berhasil diperbarui.' })
      loadList()
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal memperbarui hasil mediasi.' })
    } finally {
      setSavingResult(false)
    }
  }

  const handleAddAgreement = async (e) => {
    e.preventDefault()
    if (!selected || !agrContent.trim() || !agrDueDate) {
      setAlert({ tone: 'error', text: 'Isi kesepakatan dan tenggat tanggal wajib diisi.' })
      return
    }
    setSavingAgr(true)
    setAlert(null)
    try {
      await addMediationAgreementApi(selected.id, {
        content: agrContent.trim(),
        due_date: agrDueDate,
      })
      setAgrContent('')
      setAgrDueDate('')
      setAlert({ tone: 'success', text: 'Kesepakatan mediasi berhasil dicatat.' })
      await openDetail(selected.id)
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal menambah kesepakatan.' })
    } finally {
      setSavingAgr(false)
    }
  }

  const handleAgreementStatus = async (agreementId, status) => {
    if (!selected) return
    setAlert(null)
    try {
      await updateMediationAgreementStatusApi(selected.id, agreementId, status)
      setAlert({ tone: 'success', text: 'Status kesepakatan diperbarui.' })
      await openDetail(selected.id)
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal mengubah status kesepakatan.' })
    }
  }

  const eligibleMediators = officers.filter(
    (u) =>
      Array.isArray(u.role_codes) &&
      (u.role_codes.includes('petugas_simpul') || u.role_codes.includes('admin_simpul'))
  )
  const allowedMediationTransitions = selected
    ? MEDIATION_TRANSITIONS[selected.status] || []
    : []

  return (
    <WorkspaceLayout
      activeRoute="/staff/mediasi"
      onNavigate={onNavigate}
      title="Mediasi & Kesepakatan"
      subtitle="Kelola permohonan mediasi non-sensitif, penjadwalan mediator, catatan hasil, dan monitoring tenggat kesepakatan."
      actions={
        <div
          role="tablist"
          aria-label="Tampilan mediasi"
          className="inline-flex rounded border border-line bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'list'}
            onClick={() => setActiveTab('list')}
            className={`px-4 min-h-[38px] rounded text-[13px] font-semibold transition-colors ${
              activeTab === 'list' ? 'bg-dark text-white' : 'text-dark hover:bg-surface'
            }`}
          >
            Daftar Mediasi
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'monitoring'}
            onClick={() => setActiveTab('monitoring')}
            className={`px-4 min-h-[38px] rounded text-[13px] font-semibold transition-colors ${
              activeTab === 'monitoring'
                ? 'bg-dark text-white'
                : 'text-dark hover:bg-surface'
            }`}
          >
            Monitoring Tenggat
          </button>
        </div>
      }
    >
      {alert && (
        <div className="mb-5">
          <InlineAlert tone={alert.tone}>{alert.text}</InlineAlert>
        </div>
      )}

      {activeTab === 'list' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-line rounded-lg p-4">
            <div className="flex items-center gap-3">
              <label
                htmlFor="med-status-filter"
                className="text-[13px] font-bold text-dark"
              >
                Status Mediasi
              </label>
              <select
                id="med-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
              >
                <option value="">Semua Status</option>
                {Object.entries(MEDIATION_STATUS_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
            {selected && (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-[13px] font-semibold text-accent-ink hover:underline"
              >
                Tutup Panel Detail
              </button>
            )}
          </div>

          {loadingList && <LoadingState label="Memuat daftar mediasi..." />}
          {!loadingList && listError && (
            <ErrorState
              title="Gagal memuat mediasi"
              error={listError}
              onRetry={loadList}
            />
          )}
          {!loadingList && !listError && mediations.length === 0 && (
            <EmptyState
              title="Belum ada data mediasi"
              description="Permohonan mediasi dari pelapor non-sensitif akan muncul di sini."
            />
          )}

          {!loadingList && !listError && mediations.length > 0 && (
            <div className="bg-white border border-line rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-line bg-surface text-[12px] uppercase tracking-[0.04em] text-muted">
                      <th className="py-3 px-4 font-bold">Tiket</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold">Jadwal</th>
                      <th className="py-3 px-4 font-bold">Tempat</th>
                      <th className="py-3 px-4 font-bold">Kesepakatan</th>
                      <th className="py-3 px-4 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {mediations.map((med) => (
                      <tr
                        key={med.id}
                        className={
                          selected?.id === med.id ? 'bg-[#fffdf5]' : 'hover:bg-surface/60'
                        }
                      >
                        <td className="py-3.5 px-4 font-mono font-semibold text-dark">
                          {med.ticket_no}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge type="mediation" value={med.status} />
                        </td>
                        <td className="py-3.5 px-4 text-muted whitespace-nowrap">
                          {formatDateTime(med.scheduled_at)}
                        </td>
                        <td className="py-3.5 px-4 text-dark">{med.place || '-'}</td>
                        <td className="py-3.5 px-4 text-muted">
                          {med.agreements?.length || 0} butir
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openDetail(med.id)}
                            className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-3.5 min-h-[38px] text-[12.5px] font-semibold text-dark hover:border-dark"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {loadingDetail && <LoadingState label="Memuat detail mediasi..." />}

          {!loadingDetail && selected && (
            <section className="bg-white border border-line rounded-lg p-4 sm:p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
                <div>
                  <p className="font-mono text-[12.5px] font-bold text-accent-ink">
                    {selected.ticket_no}
                  </p>
                  <h2 className="text-[20px] font-bold text-dark">
                    Detail Mediasi
                  </h2>
                </div>
                <StatusBadge type="mediation" value={selected.status} />
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                {canSchedule && (
                  <form onSubmit={handleSchedule} className="space-y-3 border border-line rounded-lg p-5">
                    <h3 className="text-[16px] font-bold text-dark">
                      Jadwalkan & Tunjuk Mediator
                    </h3>
                    <div>
                      <label htmlFor="med-mediator" className="block text-[13px] font-bold text-dark mb-1">
                        {eligibleMediators.length > 0 ? 'Pilih Mediator' : 'UUID Mediator'}
                      </label>
                      {eligibleMediators.length > 0 ? (
                        <select
                          id="med-mediator"
                          value={mediatorId}
                          onChange={(e) => setMediatorId(e.target.value)}
                          className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
                        >
                          <option value="">Pilih petugas mediator...</option>
                          {eligibleMediators.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} ({u.nim_nip})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id="med-mediator"
                          type="text"
                          value={mediatorId}
                          onChange={(e) => setMediatorId(e.target.value)}
                          placeholder="UUID akun mediator"
                          className="w-full h-[42px] px-3 rounded border border-line font-mono text-[13px]"
                        />
                      )}
                    </div>
                    <div>
                      <label htmlFor="med-sched-at" className="block text-[13px] font-bold text-dark mb-1">
                        Waktu Pertemuan
                      </label>
                      <input
                        id="med-sched-at"
                        type="datetime-local"
                        value={scheduledAt}
                        onChange={(e) => setScheduledAt(e.target.value)}
                        className="w-full h-[42px] px-3 rounded border border-line text-[13.5px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="med-sched-place" className="block text-[13px] font-bold text-dark mb-1">
                        Tempat
                      </label>
                      <input
                        id="med-sched-place"
                        type="text"
                        value={place}
                        onChange={(e) => setPlace(e.target.value)}
                        placeholder="Contoh: Ruang Rapat Dekanat"
                        className="w-full h-[42px] px-3 rounded border border-line text-[13.5px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="med-sched-note" className="block text-[13px] font-bold text-dark mb-1">
                        Catatan Jadwal (opsional)
                      </label>
                      <input
                        id="med-sched-note"
                        type="text"
                        value={scheduleNote}
                        onChange={(e) => setScheduleNote(e.target.value)}
                        className="w-full h-[42px] px-3 rounded border border-line text-[13.5px]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingSchedule}
                      className="rounded bg-accent px-5 min-h-[44px] text-[13.5px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60"
                    >
                      {savingSchedule ? 'Menyimpan...' : 'Simpan Jadwal'}
                    </button>
                  </form>
                )}

                {canManage && (
                  <form onSubmit={handleUpdateResult} className="space-y-3 border border-line rounded-lg p-5">
                    <h3 className="text-[16px] font-bold text-dark">
                      Perbarui Status & Hasil Mediasi
                    </h3>
                    {allowedMediationTransitions.length === 0 ? (
                      <p className="text-[13.5px] text-muted">
                        Mediasi berada pada status akhir (
                        <strong>{MEDIATION_STATUS_META[selected.status]?.label || selected.status}</strong>
                        ) dan tidak dapat diubah lagi.
                      </p>
                    ) : (
                      <>
                        <div>
                          <label htmlFor="med-res-status" className="block text-[13px] font-bold text-dark mb-1">
                            Status Mediasi
                          </label>
                          <select
                            id="med-res-status"
                            value={resultStatus}
                            onChange={(e) => setResultStatus(e.target.value)}
                            className="w-full h-[42px] px-3 rounded border border-line bg-white text-[13.5px]"
                          >
                            {allowedMediationTransitions.map((k) => (
                              <option key={k} value={k}>
                                {MEDIATION_STATUS_META[k]?.label || k}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="med-res-note" className="block text-[13px] font-bold text-dark mb-1">
                            Catatan Hasil
                          </label>
                          <textarea
                            id="med-res-note"
                            rows={4}
                            value={resultNote}
                            onChange={(e) => setResultNote(e.target.value)}
                            placeholder="Ringkasan hasil pertemuan mediasi..."
                            className="w-full p-3 rounded border border-line text-[13.5px]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={savingResult || !resultStatus}
                          className="rounded bg-dark px-5 min-h-[44px] text-[13.5px] font-semibold text-white hover:bg-[#32353b] disabled:opacity-60"
                        >
                          {savingResult ? 'Menyimpan...' : 'Simpan Hasil Mediasi'}
                        </button>
                      </>
                    )}
                  </form>
                )}
              </div>

              {/* Agreements List + Add Agreement */}
              <div className="pt-4 border-t border-line space-y-4">
                <h3 className="text-[16px] font-bold text-dark">
                  Kesepakatan Mediasi ({selected.agreements?.length || 0})
                </h3>

                {selected.agreements?.length > 0 && (
                  <ul className="space-y-2.5">
                    {selected.agreements.map((agr) => (
                      <li
                        key={agr.id}
                        className="rounded border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-medium text-dark">
                            {agr.content}
                          </p>
                          <p className="text-[12.5px] text-muted mt-1">
                            Tenggat: <strong>{formatDate(agr.due_date)}</strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge type="agreement" value={agr.status} />
                          {canManage && (
                            <select
                              aria-label="Ubah status kesepakatan"
                              value={agr.status}
                              onChange={(e) =>
                                handleAgreementStatus(agr.id, e.target.value)
                              }
                              className="h-[38px] px-2.5 rounded border border-line bg-white text-[12.5px]"
                            >
                              {Object.entries(AGREEMENT_STATUS_META).map(([k, meta]) => (
                                <option key={k} value={k}>
                                  {meta.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {canManage && (
                  <form
                    onSubmit={handleAddAgreement}
                    className="grid sm:grid-cols-[minmax(0,1fr)_180px_auto] gap-3 items-end pt-2"
                  >
                    <div>
                      <label htmlFor="agr-content" className="block text-[13px] font-bold text-dark mb-1">
                        Tambah Butir Kesepakatan
                      </label>
                      <input
                        id="agr-content"
                        type="text"
                        value={agrContent}
                        onChange={(e) => setAgrContent(e.target.value)}
                        placeholder="Isi kesepakatan tindak lanjut..."
                        className="w-full h-[44px] px-3 rounded border border-line text-[13.5px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="agr-due" className="block text-[13px] font-bold text-dark mb-1">
                        Tenggat
                      </label>
                      <input
                        id="agr-due"
                        type="date"
                        value={agrDueDate}
                        onChange={(e) => setAgrDueDate(e.target.value)}
                        className="w-full h-[44px] px-3 rounded border border-line text-[13.5px]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingAgr}
                      className="rounded border border-dark bg-white px-5 h-[44px] text-[13.5px] font-semibold text-dark hover:bg-surface disabled:opacity-60"
                    >
                      {savingAgr ? 'Menambah...' : 'Catat'}
                    </button>
                  </form>
                )}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-line rounded-lg p-4 flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 text-[14px] font-semibold text-dark">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
                className="w-4 h-4 accent-accent"
              />
              <span>Tampilkan yang melewati tenggat saja</span>
            </label>
          </div>

          {loadingMon && <LoadingState label="Memuat monitoring tenggat kesepakatan..." />}
          {!loadingMon && monError && (
            <ErrorState
              title="Gagal memuat monitoring"
              error={monError}
              onRetry={loadMonitoring}
            />
          )}
          {!loadingMon && !monError && agreements.length === 0 && (
            <EmptyState
              title={
                overdueOnly
                  ? 'Tidak ada kesepakatan yang terlambat'
                  : 'Belum ada kesepakatan mediasi'
              }
              description="Semua kesepakatan yang perlu dipantau akan muncul pada daftar ini."
            />
          )}

          {!loadingMon && !monError && agreements.length > 0 && (
            <div className="bg-white border border-line rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-line bg-surface text-[12px] uppercase tracking-[0.04em] text-muted">
                      <th className="py-3 px-4 font-bold">Kesepakatan</th>
                      <th className="py-3 px-4 font-bold">Tenggat</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold">Diperbarui</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {agreements.map((agr) => (
                      <tr key={agr.id}>
                        <td className="py-3.5 px-4 text-dark font-medium">
                          {agr.content}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-dark whitespace-nowrap">
                          {formatDate(agr.due_date)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge type="agreement" value={agr.status} />
                        </td>
                        <td className="py-3.5 px-4 text-muted whitespace-nowrap">
                          {formatDateTime(agr.updated_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </WorkspaceLayout>
  )
}
