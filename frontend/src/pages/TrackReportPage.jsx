import { useCallback, useEffect, useRef, useState } from 'react'
import { ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { CATEGORY_DETAILS_BY_CODE } from '../data/simpulData'
import {
  addReporterEvidenceApi,
  addReporterMessageApi,
  cancelReportApi,
  createReportFeedbackApi,
  downloadEvidenceApi,
  getReportDetailApi,
  requestMediationApi,
  trackReportApi,
  triggerBrowserDownload,
} from '../lib/api'
import {
  REPORT_STATUS_META,
  TRACK_PROGRESS_STEPS,
  formatDateTime,
  toIsoUtc,
} from '../lib/constants'

export function TrackReportPage({ ticketParam = '', onNavigate }) {
  const { isAuthenticated, getTrackSession, saveTrackSession } = useAuth()
  const initialTicket = ticketParam ? decodeURIComponent(ticketParam).toUpperCase() : ''

  const [ticketInput, setTicketInput] = useState(initialTicket)
  const [pinInput, setPinInput] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState('')

  const [activeTicket, setActiveTicket] = useState(initialTicket)
  const [detail, setDetail] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState(null)

  // Messaging state
  const [messageBody, setMessageBody] = useState('')
  const [sendingMsg, setSendingMsg] = useState(false)
  const [msgFeedback, setMsgFeedback] = useState(null)

  // Evidence upload & download state
  const [uploadFiles, setUploadFiles] = useState([])
  const [uploadingEvidence, setUploadingEvidence] = useState(false)
  const [evidenceFeedback, setEvidenceFeedback] = useState(null)
  const [downloadPinPrompt, setDownloadPinPrompt] = useState('')
  const [downloadingId, setDownloadingId] = useState(null)
  const evidenceInputRef = useRef(null)

  // Mediation request state
  const [medPlace, setMedPlace] = useState('')
  const [medDate, setMedDate] = useState('')
  const [medNote, setMedNote] = useState('')
  const [submittingMed, setSubmittingMed] = useState(false)
  const [medFeedback, setMedFeedback] = useState(null)

  // Cancel state
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelFeedback, setCancelFeedback] = useState(null)

  // Feedback / rating state
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [submittingFeedback, setSubmittingFeedback] = useState(false)
  const [feedbackNotice, setFeedbackNotice] = useState(null)

  const session = getTrackSession(activeTicket)
  const trackToken = session?.token || null
  const storedPin = session?.pin || null

  const loadDetail = useCallback(
    async (ticketNo, tokenOverride = undefined) => {
      if (!ticketNo) return
      const tokenToUse = tokenOverride !== undefined ? tokenOverride : trackToken
      if (!tokenToUse && !isAuthenticated) {
        setDetail(null)
        return
      }
      setLoadingDetail(true)
      setDetailError(null)
      try {
        const data = await getReportDetailApi(ticketNo, { trackToken: tokenToUse })
        setDetail(data)
      } catch (err) {
        setDetailError(err)
        setDetail(null)
      } finally {
        setLoadingDetail(false)
      }
    },
    [isAuthenticated, trackToken]
  )

  useEffect(() => {
    if (initialTicket) {
      setActiveTicket(initialTicket)
      setTicketInput(initialTicket)
    }
  }, [initialTicket])

  useEffect(() => {
    if (activeTicket && (trackToken || isAuthenticated)) {
      loadDetail(activeTicket, trackToken)
    }
  }, [activeTicket, trackToken, isAuthenticated, loadDetail])

  const handleUnlock = async (e) => {
    e.preventDefault()
    setUnlockError('')
    const cleanTicket = ticketInput.trim().toUpperCase()
    const cleanPin = pinInput.trim()

    if (!cleanTicket || !cleanPin) {
      setUnlockError('Masukkan nomor tiket dan PIN 6 digit Anda.')
      return
    }

    setUnlocking(true)
    try {
      const tracked = await trackReportApi(cleanTicket, cleanPin)
      saveTrackSession(tracked.ticket_no, {
        token: tracked.track_session_token,
        pin: cleanPin,
        expiresIn: tracked.track_session_expires_in || 1800,
      })
      setActiveTicket(tracked.ticket_no)
      onNavigate(`/lacak/${encodeURIComponent(tracked.ticket_no)}`)
      await loadDetail(tracked.ticket_no, tracked.track_session_token)
    } catch (err) {
      setUnlockError(err?.message || 'Tiket atau PIN tidak valid.')
    } finally {
      setUnlocking(false)
    }
  }

  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!messageBody.trim() || !detail) return
    setSendingMsg(true)
    setMsgFeedback(null)
    try {
      await addReporterMessageApi(detail.ticket_no, messageBody.trim(), { trackToken })
      setMessageBody('')
      setMsgFeedback({ tone: 'success', text: 'Pesan terkirim ke petugas.' })
      await loadDetail(detail.ticket_no, trackToken)
    } catch (err) {
      setMsgFeedback({
        tone: 'error',
        text: err?.message || 'Gagal mengirim pesan.',
      })
    } finally {
      setSendingMsg(false)
    }
  }

  const handleUploadEvidence = async (e) => {
    e.preventDefault()
    if (!uploadFiles.length || !detail) return
    setUploadingEvidence(true)
    setEvidenceFeedback(null)
    try {
      const res = await addReporterEvidenceApi(detail.ticket_no, uploadFiles, { trackToken })
      setUploadFiles([])
      if (evidenceInputRef.current) evidenceInputRef.current.value = ''
      setEvidenceFeedback({
        tone: 'success',
        text: `${res?.file_ids?.length || uploadFiles.length} berkas bukti berhasil ditambahkan.`,
      })
      await loadDetail(detail.ticket_no, trackToken)
    } catch (err) {
      setEvidenceFeedback({
        tone: 'error',
        text: err?.message || 'Gagal mengunggah bukti tambahan.',
      })
    } finally {
      setUploadingEvidence(false)
    }
  }

  const handleDownloadEvidence = async (fileId) => {
    if (!detail) return
    setEvidenceFeedback(null)
    const pinToUse = storedPin || downloadPinPrompt.trim() || null
    if (!pinToUse && !isAuthenticated) {
      setEvidenceFeedback({
        tone: 'warning',
        text: 'Masukkan PIN 6 digit di kolom PIN unduh terlebih dahulu.',
      })
      return
    }
    setDownloadingId(fileId)
    try {
      const { blob, filename } = await downloadEvidenceApi(detail.ticket_no, fileId, {
        pin: pinToUse,
      })
      triggerBrowserDownload(blob, filename || `bukti-${fileId}`)
    } catch (err) {
      setEvidenceFeedback({
        tone: 'error',
        text: err?.message || 'Gagal mengunduh berkas bukti.',
      })
    } finally {
      setDownloadingId(null)
    }
  }

  const handleRequestMediation = async (e) => {
    e.preventDefault()
    if (!detail) return
    setSubmittingMed(true)
    setMedFeedback(null)
    try {
      await requestMediationApi(
        detail.ticket_no,
        {
          scheduled_at: medDate ? toIsoUtc(medDate) : null,
          place: medPlace.trim(),
          note: medNote.trim(),
        },
        { trackToken }
      )
      setMedPlace('')
      setMedDate('')
      setMedNote('')
      setMedFeedback({
        tone: 'success',
        text: 'Permohonan mediasi berhasil diajukan dan akan ditinjau petugas.',
      })
    } catch (err) {
      setMedFeedback({
        tone: 'error',
        text: err?.message || 'Gagal mengajukan mediasi.',
      })
    } finally {
      setSubmittingMed(false)
    }
  }

  const handleCancelReport = async () => {
    if (!detail) return
    setCancelling(true)
    setCancelFeedback(null)
    try {
      const res = await cancelReportApi(detail.ticket_no, { trackToken })
      setConfirmCancel(false)
      setCancelFeedback({
        tone: 'success',
        text: res?.message || 'Laporan berhasil dibatalkan.',
      })
      await loadDetail(detail.ticket_no, trackToken)
    } catch (err) {
      setCancelFeedback({
        tone: 'error',
        text: err?.message || 'Laporan tidak dapat dibatalkan.',
      })
    } finally {
      setCancelling(false)
    }
  }

  const handleSubmitFeedback = async (e) => {
    e.preventDefault()
    if (!detail) return
    setSubmittingFeedback(true)
    setFeedbackNotice(null)
    try {
      await createReportFeedbackApi(
        detail.ticket_no,
        { rating: Number(rating), comment: comment.trim() || null },
        { pin: storedPin, trackToken }
      )
      setComment('')
      setFeedbackNotice({
        tone: 'success',
        text: 'Terima kasih. Penilaian layanan Anda telah tercatat.',
      })
    } catch (err) {
      setFeedbackNotice({
        tone: 'error',
        text: err?.message || 'Gagal mengirim penilaian layanan.',
      })
    } finally {
      setSubmittingFeedback(false)
    }
  }

  const categoryInfo = detail ? CATEGORY_DETAILS_BY_CODE[detail.category_code] : null
  const isTerminal = detail
    ? ['ditolak', 'ditutup', 'dibatalkan'].includes(detail.status)
    : false
  const canRequestMediation = Boolean(
    detail && !isTerminal && categoryInfo?.allow_mediation && !categoryInfo?.is_sensitive
  )
  const currentStep = detail ? (REPORT_STATUS_META[detail.status]?.stepIndex ?? -1) : -1

  return (
    <main className="py-6 sm:py-10 px-4 sm:px-8">
      <div className="max-w-[1360px] mx-auto space-y-6 sm:space-y-8">
        <div>
          <h1 className="text-[24px] sm:text-[34px] lg:text-[38px] font-extrabold tracking-[-0.035em] text-dark leading-[1.15]">
            Pelacakan & Komunikasi Laporan
          </h1>
          <p className="mt-2.5 text-muted max-w-[680px] leading-[1.6]">
            Pantau status penanganan laporan secara aman menggunakan nomor tiket
            dan PIN 6 digit (sesi aktif selama 30 menit) atau melalui akun Anda.
          </p>
        </div>

        {/* Unlock Form (always available to switch ticket or unlock with PIN) */}
        {!detail && !loadingDetail && (
          <section className="bg-white border border-line rounded-lg p-6 sm:p-8 max-w-[640px]">
            <h2 className="text-[19px] font-bold text-dark mb-1.5">
              Buka Tiket Laporan
            </h2>
            <p className="text-[14px] text-muted mb-5">
              Masukkan nomor tiket dan PIN 6 digit yang diberikan saat pembuatan
              laporan.
            </p>
            <form onSubmit={handleUnlock} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="track-page-ticket"
                  className="block text-[14px] font-bold text-dark mb-1.5"
                >
                  Nomor Tiket
                </label>
                <input
                  id="track-page-ticket"
                  type="text"
                  value={ticketInput}
                  onChange={(e) => setTicketInput(e.target.value)}
                  placeholder="Contoh: SFT-7F3A9C12E4B056D8"
                  className="w-full h-[46px] px-3.5 rounded border border-line font-mono text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>

              <div>
                <label
                  htmlFor="track-page-pin"
                  className="block text-[14px] font-bold text-dark mb-1.5"
                >
                  PIN Akses (6 digit)
                </label>
                <input
                  id="track-page-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={16}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Masukkan 6 digit PIN"
                  className="w-full h-[46px] px-3.5 rounded border border-line font-mono text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>

              {unlockError && <InlineAlert tone="error">{unlockError}</InlineAlert>}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={unlocking}
                  className="inline-flex items-center justify-center rounded bg-accent px-6 min-h-[46px] text-[14.5px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
                >
                  {unlocking ? 'Memverifikasi...' : 'Buka Detail Laporan'}
                </button>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/portal')}
                    className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 min-h-[46px] text-[14px] font-semibold text-dark hover:border-dark transition-colors"
                  >
                    Lihat Daftar Laporan Saya
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        {loadingDetail && <LoadingState label="Memuat detail dan linimasa laporan..." />}

        {!loadingDetail && detailError && (
          <ErrorState
            title="Detail laporan tidak dapat dibuka"
            error={detailError}
            onRetry={() => loadDetail(activeTicket, trackToken)}
          />
        )}

        {!loadingDetail && detail && (
          <div className="space-y-6">
            {/* Summary Banner */}
            <section className="bg-white border border-line rounded-lg p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 mb-6 border-b border-line">
                <div>
                  <p className="font-mono text-[13px] font-bold tracking-[0.06em] text-accent-ink">
                    {detail.ticket_no}
                  </p>
                  <h2 className="mt-1 text-[22px] sm:text-[26px] font-bold text-dark">
                    {detail.category_name}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge type="report" value={detail.status} />
                  <StatusBadge type="urgency" value={detail.urgency} />
                  <span className="inline-flex items-center rounded border border-line bg-surface px-2.5 py-0.5 text-[12px] font-semibold text-dark">
                    {detail.identity_mode}
                  </span>
                </div>
              </div>

              {/* 6-Step Progress */}
              {currentStep >= 0 && (
                <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-6">
                  {TRACK_PROGRESS_STEPS.map((label, idx) => {
                    const done = idx < currentStep
                    const current = idx === currentStep
                    return (
                      <li
                        key={label}
                        className={`rounded border px-3 py-2.5 text-[12.5px] ${
                          current
                            ? 'border-accent bg-[#fff8e1] text-dark font-bold'
                            : done
                              ? 'border-[#cfd3da] bg-[#f1f2f4] text-dark font-semibold'
                              : 'border-line bg-surface text-muted'
                        }`}
                      >
                        <span className="block text-[10.5px] uppercase tracking-[0.05em] mb-0.5">
                          Tahap {idx + 1}
                        </span>
                        {label}
                      </li>
                    )
                  })}
                </ol>
              )}

              <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13.5px] mb-6">
                <div>
                  <dt className="text-muted">Lokasi Kejadian</dt>
                  <dd className="font-semibold text-dark mt-0.5">{detail.location}</dd>
                </div>
                <div>
                  <dt className="text-muted">Waktu Kejadian</dt>
                  <dd className="font-semibold text-dark mt-0.5">
                    {formatDateTime(detail.incident_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Pihak / Unit Terkait</dt>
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
              </dl>

              <div className="rounded border border-line bg-surface p-4 text-[14.5px] leading-[1.65] text-dark whitespace-pre-line">
                {detail.description}
              </div>

              {/* Cancel Report Action */}
              {detail.status === 'diajukan' && (
                <div className="mt-5 pt-5 border-t border-line flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[13px] text-muted">
                    Laporan masih berstatus <strong>diajukan</strong> dan masih
                    dapat dibatalkan oleh pelapor.
                  </p>
                  {!confirmCancel ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="inline-flex items-center justify-center rounded border border-[#991b1b]/35 bg-white px-4 min-h-[44px] text-[13.5px] font-semibold text-[#991b1b] hover:bg-[#fef2f2] transition-colors"
                    >
                      Batalkan Laporan
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-[#991b1b]">
                        Yakin ingin membatalkan?
                      </span>
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={handleCancelReport}
                        className="rounded bg-[#b42318] px-4 min-h-[44px] text-[13px] font-semibold text-white hover:bg-[#912018] disabled:opacity-60"
                      >
                        {cancelling ? 'Membatalkan...' : 'Ya, Batalkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        className="rounded border border-line bg-white px-4 min-h-[44px] text-[13px] font-semibold text-dark"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>
              )}

              {cancelFeedback && (
                <div className="mt-4">
                  <InlineAlert tone={cancelFeedback.tone}>
                    {cancelFeedback.text}
                  </InlineAlert>
                </div>
              )}
            </section>

            {/* Main 2-column workspace: Timeline + Messages & Evidence + Actions */}
            <div className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)] gap-6 items-start">
              {/* Left Column: Timeline & Messages */}
              <div className="space-y-6">
                <section className="bg-white border border-line rounded-lg p-6">
                  <h3 className="text-[18px] font-bold text-dark mb-4">
                    Komunikasi Aman dengan Petugas
                  </h3>

                  {detail.messages.length === 0 ? (
                    <p className="text-[14px] text-muted py-4 border-y border-line mb-4">
                      Belum ada pesan pada tiket ini. Anda dapat mengirim
                      keterangan tambahan kepada petugas di bawah ini.
                    </p>
                  ) : (
                    <ul className="space-y-2.5 mb-5 max-h-[400px] overflow-y-auto pr-1">
                      {detail.messages.map((msg) => (
                        <li
                          key={msg.id}
                          className={`flex ${msg.is_self ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`w-fit max-w-[82%] rounded-2xl border px-3.5 py-2.5 text-[14px] ${
                              msg.is_self
                                ? 'rounded-br-sm border-accent/50 bg-[#fff8e1]'
                                : 'rounded-bl-sm border-line bg-surface'
                            }`}
                          >
                            <p className="text-[11.5px] font-bold text-dark/80 mb-0.5">
                              {msg.is_self ? 'Anda (Pelapor)' : 'Petugas SIMPUL'}
                            </p>
                            <p className="text-dark leading-[1.5] whitespace-pre-wrap break-words">
                              {msg.body}
                            </p>
                            <p className="mt-1 text-[11px] text-muted text-right">
                              {formatDateTime(msg.created_at)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {!isTerminal && (
                    <form onSubmit={handleSendMessage} className="space-y-3">
                      <label
                        htmlFor="reporter-msg-body"
                        className="block text-[13.5px] font-bold text-dark"
                      >
                        Tulis Pesan Tambahan
                      </label>
                      <textarea
                        id="reporter-msg-body"
                        rows={3}
                        value={messageBody}
                        onChange={(e) => setMessageBody(e.target.value)}
                        placeholder="Tambahkan klarifikasi atau informasi lanjutan..."
                        className="w-full p-3 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                      />
                      {msgFeedback && (
                        <InlineAlert tone={msgFeedback.tone}>
                          {msgFeedback.text}
                        </InlineAlert>
                      )}
                      <button
                        type="submit"
                        disabled={sendingMsg || !messageBody.trim()}
                        className="inline-flex items-center justify-center rounded bg-dark px-5 min-h-[44px] text-[14px] font-semibold text-white hover:bg-[#32353b] disabled:opacity-60 transition-colors"
                      >
                        {sendingMsg ? 'Mengirim...' : 'Kirim Pesan'}
                      </button>
                    </form>
                  )}
                </section>

                <section className="bg-white border border-line rounded-lg p-6">
                  <h3 className="text-[18px] font-bold text-dark mb-4">
                    Linimasa Penanganan
                  </h3>
                  {detail.timeline.length === 0 ? (
                    <p className="text-[14px] text-muted">Belum ada catatan linimasa.</p>
                  ) : (
                    <ol className="space-y-3 border-l-2 border-line pl-4">
                      {detail.timeline.map((item, idx) => (
                        <li key={`${item.kind}-${item.at}-${idx}`} className="text-[13.5px]">
                          <p className="text-[12px] text-muted">
                            {formatDateTime(item.at)}
                          </p>
                          <p className="font-semibold text-dark mt-0.5">
                            {item.kind === 'status'
                              ? `Perubahan status: ${
                                  REPORT_STATUS_META[item.to_status]?.label || item.to_status
                                }`
                              : item.kind === 'message'
                                ? item.is_self
                                  ? 'Pesan dari Pelapor'
                                  : 'Pesan dari Petugas'
                                : `Status: ${
                                    REPORT_STATUS_META[item.status]?.label || item.kind
                                  }`}
                          </p>
                          {item.message && (
                            <p className="text-muted mt-0.5 leading-[1.5]">
                              {item.message}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>

              {/* Right Column: Evidence, Mediation, Feedback */}
              <div className="space-y-6">
                {/* Evidence Panel */}
                <section className="bg-white border border-line rounded-lg p-6 space-y-4">
                  <h3 className="text-[18px] font-bold text-dark">
                    Berkas Bukti ({detail.evidence_file_ids.length})
                  </h3>

                  {!storedPin && !isAuthenticated && detail.evidence_file_ids.length > 0 && (
                    <div>
                      <label
                        htmlFor="download-pin-input"
                        className="block text-[12.5px] font-semibold text-dark mb-1"
                      >
                        PIN 6 digit (diperlukan untuk unduh bukti)
                      </label>
                      <input
                        id="download-pin-input"
                        type="password"
                        value={downloadPinPrompt}
                        onChange={(e) => setDownloadPinPrompt(e.target.value)}
                        placeholder="Masukkan PIN"
                        className="w-full h-[44px] px-3 rounded border border-line font-mono text-[13.5px]"
                      />
                    </div>
                  )}

                  {detail.evidence_file_ids.length === 0 ? (
                    <p className="text-[13.5px] text-muted">
                      Belum ada berkas bukti yang dilampirkan.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {detail.evidence_file_ids.map((fileId, idx) => (
                        <li
                          key={fileId}
                          className="flex items-center justify-between gap-3 rounded border border-line bg-surface px-3.5 py-2.5 text-[13.5px]"
                        >
                          <span className="font-medium text-dark truncate">
                            Bukti #{idx + 1}{' '}
                            <span className="font-mono text-[11.5px] text-muted">
                              ({String(fileId).slice(0, 8)})
                            </span>
                          </span>
                          <button
                            type="button"
                            disabled={downloadingId === fileId}
                            onClick={() => handleDownloadEvidence(fileId)}
                            className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-3 min-h-[38px] text-[12.5px] font-semibold text-dark hover:border-dark disabled:opacity-60"
                          >
                            {downloadingId === fileId ? 'Mengunduh...' : 'Unduh'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {!isTerminal && (
                    <form
                      onSubmit={handleUploadEvidence}
                      className="pt-4 border-t border-line space-y-3"
                    >
                      <label
                        htmlFor="add-evidence-input"
                        className="block text-[13.5px] font-bold text-dark"
                      >
                        Tambah Bukti Baru (JPG/PNG/WebP, maks 20 MB)
                      </label>
                      <input
                        ref={evidenceInputRef}
                        id="add-evidence-input"
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setUploadFiles(Array.from(e.target.files || []))}
                        className="block w-full text-[13px] text-muted file:mr-3 file:rounded file:border file:border-dark/25 file:bg-white file:px-3 file:py-2 file:text-[13px] file:font-semibold file:text-dark"
                      />
                      <button
                        type="submit"
                        disabled={uploadingEvidence || uploadFiles.length === 0}
                        className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:border-dark disabled:opacity-60 transition-colors"
                      >
                        {uploadingEvidence ? 'Mengunggah...' : 'Unggah Bukti'}
                      </button>
                    </form>
                  )}

                  {evidenceFeedback && (
                    <InlineAlert tone={evidenceFeedback.tone}>
                      {evidenceFeedback.text}
                    </InlineAlert>
                  )}
                </section>

                {/* Mediation Request */}
                {canRequestMediation && (
                  <section className="bg-white border border-line rounded-lg p-6 space-y-4">
                    <div>
                      <h3 className="text-[18px] font-bold text-dark">
                        Ajukan Mediasi
                      </h3>
                      <p className="mt-1 text-[13px] text-muted leading-[1.55]">
                        Tersedia untuk kategori non-sensitif. Petugas akan
                        meninjau dan menjadwalkan pertemuan fasilitasi.
                      </p>
                    </div>
                    <form onSubmit={handleRequestMediation} className="space-y-3">
                      <div>
                        <label
                          htmlFor="med-place"
                          className="block text-[13px] font-bold text-dark mb-1"
                        >
                          Usulan Lokasi (opsional)
                        </label>
                        <input
                          id="med-place"
                          type="text"
                          value={medPlace}
                          onChange={(e) => setMedPlace(e.target.value)}
                          placeholder="Contoh: Ruang Rapat Dekanat"
                          className="w-full h-[44px] px-3 rounded border border-line text-[13.5px]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="med-date"
                          className="block text-[13px] font-bold text-dark mb-1"
                        >
                          Usulan Waktu (opsional)
                        </label>
                        <input
                          id="med-date"
                          type="datetime-local"
                          value={medDate}
                          onChange={(e) => setMedDate(e.target.value)}
                          className="w-full h-[44px] px-3 rounded border border-line text-[13.5px]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="med-note"
                          className="block text-[13px] font-bold text-dark mb-1"
                        >
                          Catatan Permohonan
                        </label>
                        <textarea
                          id="med-note"
                          rows={2}
                          value={medNote}
                          onChange={(e) => setMedNote(e.target.value)}
                          placeholder="Sampaikan pihak yang diharapkan hadir atau konteks mediasi..."
                          className="w-full p-3 rounded border border-line text-[13.5px]"
                        />
                      </div>
                      {medFeedback && (
                        <InlineAlert tone={medFeedback.tone}>
                          {medFeedback.text}
                        </InlineAlert>
                      )}
                      <button
                        type="submit"
                        disabled={submittingMed}
                        className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
                      >
                        {submittingMed ? 'Mengajukan...' : 'Kirim Permohonan Mediasi'}
                      </button>
                    </form>
                  </section>
                )}

                {/* Feedback Form (when status === 'selesai') */}
                {detail.status === 'selesai' && (
                  <section className="bg-white border-2 border-accent rounded-lg p-6 space-y-4">
                    <div>
                      <h3 className="text-[18px] font-bold text-dark">
                        Penilaian & Evaluasi Layanan
                      </h3>
                      <p className="mt-1 text-[13px] text-muted">
                        Laporan ini berstatus selesai. Berikan penilaian (1
                        sampai 5) untuk membantu evaluasi layanan fakultas.
                      </p>
                    </div>
                    <form onSubmit={handleSubmitFeedback} className="space-y-4">
                      <fieldset>
                        <legend className="text-[13.5px] font-bold text-dark mb-2">
                          Skor Kepuasan (1 = Sangat Kurang, 5 = Sangat Baik)
                        </legend>
                        <div className="flex gap-2">
                          {[1, 2, 3, 4, 5].map((val) => (
                            <button
                              key={val}
                              type="button"
                              aria-pressed={rating === val}
                              onClick={() => setRating(val)}
                              className={`w-11 h-11 rounded border font-bold text-[15px] transition-colors ${
                                rating === val
                                  ? 'border-accent bg-accent text-dark'
                                  : 'border-line bg-white text-dark hover:border-dark/40'
                              }`}
                            >
                              {val}
                            </button>
                          ))}
                        </div>
                      </fieldset>

                      <div>
                        <label
                          htmlFor="feedback-comment"
                          className="block text-[13px] font-bold text-dark mb-1"
                        >
                          Komentar (opsional)
                        </label>
                        <textarea
                          id="feedback-comment"
                          rows={3}
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="Tuliskan masukan mengenai kecepatan dan kejelasan penanganan..."
                          className="w-full p-3 rounded border border-line text-[13.5px]"
                        />
                      </div>

                      {feedbackNotice && (
                        <InlineAlert tone={feedbackNotice.tone}>
                          {feedbackNotice.text}
                        </InlineAlert>
                      )}

                      <button
                        type="submit"
                        disabled={submittingFeedback}
                        className="inline-flex items-center justify-center rounded bg-dark px-5 min-h-[44px] text-[14px] font-semibold text-white hover:bg-[#32353b] disabled:opacity-60 transition-colors"
                      >
                        {submittingFeedback ? 'Menyimpan...' : 'Kirim Penilaian'}
                      </button>
                    </form>
                  </section>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
