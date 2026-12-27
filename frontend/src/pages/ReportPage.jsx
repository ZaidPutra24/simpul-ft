import { useEffect, useMemo, useRef, useState } from 'react'
import { InlineAlert } from '../components/StateViews'
import { Icon } from '../components/Icon'
import { useAuth } from '../context/AuthContext'
import { IDENTITY_MODES, URGENCY_LEVELS } from '../data/formOptions'
import { CATEGORY_DETAILS_BY_CODE, FALLBACK_CATEGORIES } from '../data/simpulData'
import { createReportApi, listReportCategories, trackReportApi } from '../lib/api'
import { formatDateTime, toIsoUtc, toLocalDateTimeInputValue } from '../lib/constants'

const MAX_FILES = 5
const MAX_BYTES = 20 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const CONTACT_CHANNELS = [
  { value: 'jalur aman aplikasi', label: 'Jalur Aman Aplikasi (lewat Lacak Tiket)' },
  { value: 'WhatsApp', label: 'WhatsApp', inputLabel: 'Nomor WhatsApp', inputType: 'tel', placeholder: 'Contoh: 081234567890' },
  { value: 'Email', label: 'Email', inputLabel: 'Alamat Email', inputType: 'email', placeholder: 'Contoh: nama@email.com' },
  { value: 'Telepon', label: 'Telepon', inputLabel: 'Nomor Telepon', inputType: 'tel', placeholder: 'Contoh: 081234567890' },
]

export function ReportPage({ onNavigate, initialCategory = '' }) {
  const { isAuthenticated, user, saveTrackSession } = useAuth()
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES)
  const [categoryCode, setCategoryCode] = useState(initialCategory || '')
  const [identityMode, setIdentityMode] = useState('ANONIM')
  const [urgency, setUrgency] = useState('normal')
  const [incidentAt, setIncidentAt] = useState(() => toLocalDateTimeInputValue())
  const [location, setLocation] = useState('')
  const [relatedParty, setRelatedParty] = useState('')
  const [contactChannel, setContactChannel] = useState('jalur aman aplikasi')
  const [contactValue, setContactValue] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState([])
  const [fileError, setFileError] = useState('')
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(null)
  const [copied, setCopied] = useState(false)
  const [openingTrack, setOpeningTrack] = useState(false)
  const fileInputRef = useRef(null)

  useEffect(() => {
    if (initialCategory) setCategoryCode(initialCategory)
  }, [initialCategory])

  useEffect(() => {
    let active = true
    listReportCategories()
      .then((apiItems) => {
        if (!active || !Array.isArray(apiItems) || apiItems.length === 0) return
        setCategories(
          apiItems.map((item) => {
            const fallback = CATEGORY_DETAILS_BY_CODE[item.code] || {}
            return {
              code: item.code,
              name: item.name || fallback.name || item.code,
              icon: fallback.icon || 'more',
              desc: fallback.desc || '',
              is_sensitive: Boolean(item.is_sensitive),
              allow_anonymous: Boolean(item.allow_anonymous),
              allow_mediation: Boolean(item.allow_mediation),
            }
          })
        )
      })
      .catch(() => {
        // Keep canonical fallback when offline
      })
    return () => {
      active = false
    }
  }, [])

  const selectedCategory = useMemo(
    () => categories.find((c) => c.code === categoryCode) || null,
    [categories, categoryCode]
  )

  const requiresLogin = !isAuthenticated

  const handleFiles = (fileList) => {
    setFileError('')
    const incoming = Array.from(fileList || [])
    if (!incoming.length) return

    const next = [...files]
    for (const file of incoming) {
      if (next.length >= MAX_FILES) {
        setFileError(`Maksimal ${MAX_FILES} berkas bukti per laporan.`)
        break
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        setFileError('Format bukti hanya boleh JPG, PNG, atau WebP.')
        continue
      }
      if (file.size > MAX_BYTES) {
        setFileError(`Ukuran "${file.name}" melebihi batas 20 MB.`)
        continue
      }
      next.push(file)
    }
    setFiles(next)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx))
    setFileError('')
  }

  const selectedChannel = useMemo(
    () => CONTACT_CHANNELS.find((c) => c.value === contactChannel) || CONTACT_CHANNELS[0],
    [contactChannel]
  )
  const composedContactPref =
    contactChannel === 'jalur aman aplikasi'
      ? 'jalur aman aplikasi'
      : `${contactChannel}: ${contactValue.trim()}`

  const validate = () => {
    const nextErrors = {}
    if (!categoryCode) nextErrors.categoryCode = 'Pilih salah satu kategori laporan.'
    if (requiresLogin) {
      nextErrors.identityMode = `Mode ${identityMode} memerlukan login akun terlebih dahulu.`
    }
    if (!location.trim()) nextErrors.location = 'Tuliskan lokasi kejadian secara spesifik.'
    if (!incidentAt) {
      nextErrors.incidentAt = 'Masukkan tanggal dan waktu kejadian.'
    } else {
      const parsed = new Date(incidentAt)
      if (Number.isNaN(parsed.getTime())) {
        nextErrors.incidentAt = 'Format waktu kejadian tidak valid.'
      } else if (parsed.getTime() > Date.now() + 5 * 60 * 1000) {
        nextErrors.incidentAt = 'Waktu kejadian tidak boleh di masa depan.'
      }
    }
    if (contactChannel !== 'jalur aman aplikasi') {
      const val = contactValue.trim()
      if (!val) {
        nextErrors.contactPref = `Masukkan ${selectedChannel.inputLabel.toLowerCase()} yang dapat dihubungi.`
      } else if (contactChannel === 'Email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        nextErrors.contactPref = 'Format alamat email tidak valid.'
      } else if (
        (contactChannel === 'WhatsApp' || contactChannel === 'Telepon') &&
        !/^[+\d\s\-()]{8,20}$/.test(val)
      ) {
        nextErrors.contactPref = 'Masukkan nomor telepon/WhatsApp yang valid (8 hingga 20 karakter).'
      }
    }
    if (description.trim().length < 10) {
      nextErrors.description = 'Jelaskan kronologi kejadian secara ringkas dan jelas (minimal 10 karakter).'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError('')
    if (!validate()) return

    setIsSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('category_code', categoryCode)
      formData.append('identity_mode', identityMode)
      formData.append('description', description.trim())
      formData.append('location', location.trim())
      formData.append('incident_at', toIsoUtc(incidentAt))
      formData.append('related_party', relatedParty.trim())
      formData.append('contact_pref', composedContactPref)
      formData.append('urgency', urgency)
      for (const file of files) {
        formData.append('evidence', file)
      }

      const created = await createReportApi(formData, {
        anonymous: identityMode === 'ANONIM',
      })

      setSubmitted({
        ...created,
        category: selectedCategory,
        location: location.trim(),
        fileCount: files.length,
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      if (err?.details?.length) {
        const mapped = {}
        for (const item of err.details) {
          if (item.field) mapped[item.field] = item.message
        }
        setErrors((prev) => ({ ...prev, ...mapped }))
      }
      setSubmitError(err?.message || 'Gagal mengirim laporan. Periksa data dan koneksi server.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyTicket = async () => {
    if (!submitted) return
    const text = `Nomor Tiket: ${submitted.ticket_no}\nPIN Akses: ${submitted.access_pin}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  const handleOpenTracking = async () => {
    if (!submitted) return
    setOpeningTrack(true)
    try {
      const tracked = await trackReportApi(submitted.ticket_no, submitted.access_pin)
      saveTrackSession(tracked.ticket_no, {
        token: tracked.track_session_token,
        pin: submitted.access_pin,
        expiresIn: tracked.track_session_expires_in || 1800,
      })
      onNavigate(`/lacak/${encodeURIComponent(tracked.ticket_no)}`)
    } catch {
      onNavigate(`/lacak/${encodeURIComponent(submitted.ticket_no)}`)
    } finally {
      setOpeningTrack(false)
    }
  }

  const resetForm = () => {
    setCategoryCode('')
    setIdentityMode('ANONIM')
    setUrgency('normal')
    setIncidentAt(toLocalDateTimeInputValue())
    setLocation('')
    setRelatedParty('')
    setContactChannel('jalur aman aplikasi')
    setContactValue('')
    setDescription('')
    setFiles([])
    setFileError('')
    setErrors({})
    setSubmitError('')
    setSubmitted(null)
    setCopied(false)
  }

  if (submitted) {
    return (
      <main className="py-6 sm:py-10 px-4 sm:px-8">
        <div className="max-w-[780px] mx-auto">
          <div className="bg-white border border-line rounded-lg p-5 sm:p-10 shadow-sm">
            <div className="inline-flex items-center rounded bg-[#e9f8ef] border border-[#b6e4c8] px-3 py-1.5 text-[12.5px] font-semibold text-[#146c3a] mb-5">
              Laporan berhasil diterima sistem
            </div>
            <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-[-0.03em] text-dark mb-3">
              Simpan Nomor Tiket dan PIN Anda
            </h1>
            <p className="text-muted text-[15px] leading-[1.65] mb-6">
              PIN akses 6 digit hanya ditampilkan <strong>satu kali</strong> dan
              tidak dapat dipulihkan jika hilang. Gunakan tiket dan PIN ini
              untuk memantau perkembangan, mengirim pesan aman, atau mengunduh
              bukti.
            </p>

            <div className="grid sm:grid-cols-2 gap-4 p-5 rounded-lg bg-[#141517] text-white mb-6">
              <div>
                <span className="block text-[11px] uppercase tracking-[0.08em] text-[#b8bcc6] mb-1">
                  Nomor Tiket
                </span>
                <strong className="font-mono text-[16px] sm:text-[18px] tracking-[0.5px] break-all text-accent">
                  {submitted.ticket_no}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] uppercase tracking-[0.08em] text-[#b8bcc6] mb-1">
                  PIN Akses (Sekali Tampil)
                </span>
                <strong className="font-mono text-[22px] tracking-[4px] text-white">
                  {submitted.access_pin}
                </strong>
              </div>
            </div>

            <dl className="grid sm:grid-cols-2 gap-y-3 gap-x-6 text-[14px] border-t border-b border-line py-5 mb-7">
              <div>
                <dt className="text-muted">Kategori</dt>
                <dd className="font-semibold text-dark mt-0.5">
                  {submitted.category?.name || '-'}
                  {submitted.category?.is_sensitive ? ' (Sensitif)' : ''}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Mode Identitas</dt>
                <dd className="font-semibold text-dark mt-0.5">
                  {submitted.identity_mode}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Status Awal</dt>
                <dd className="font-semibold text-dark mt-0.5 capitalize">
                  {submitted.status}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Waktu Diterima</dt>
                <dd className="font-semibold text-dark mt-0.5">
                  {formatDateTime(submitted.created_at)}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleCopyTicket}
                className="inline-flex items-center justify-center rounded bg-accent px-5 min-h-[46px] text-[14px] font-semibold text-dark hover:bg-accent-hover transition-colors"
              >
                {copied ? 'Berhasil Disalin' : 'Salin Tiket & PIN'}
              </button>
              <button
                type="button"
                disabled={openingTrack}
                onClick={handleOpenTracking}
                className="inline-flex items-center justify-center rounded bg-dark px-5 min-h-[46px] text-[14px] font-semibold text-white hover:bg-[#32353b] disabled:opacity-60 transition-colors"
              >
                {openingTrack ? 'Membuka...' : 'Pantau Laporan Sekarang'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 min-h-[46px] text-[14px] font-semibold text-dark hover:border-dark transition-colors"
              >
                Buat Laporan Lain
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="py-6 sm:py-10 px-4 sm:px-8">
      <div className="max-w-[1360px] mx-auto space-y-6">
        <div>
          <h1 className="text-[24px] sm:text-[34px] lg:text-[38px] font-extrabold tracking-[-0.035em] text-dark leading-[1.15]">
            Buat Laporan Pengaduan
          </h1>
          <p className="mt-3 text-muted leading-[1.6]">
            Sampaikan kejadian yang Anda alami atau saksikan di lingkungan
            Fakultas Teknik UHO. Laporan dienkripsi di server, dan memilih mode
            Anonim memastikan identitas akun Anda tidak dicatat pada laporan.
          </p>
        </div>

        <section
          aria-labelledby="panduan-singkat-heading"
          className="bg-white border border-line rounded-lg px-4 py-4 sm:px-9 sm:py-6 space-y-3"
        >
          <h2
            id="panduan-singkat-heading"
            className="text-[16px] font-bold text-dark"
          >
            Panduan Singkat
          </h2>

          <ul className="space-y-2 pt-3 border-t border-line text-[13.5px] leading-[1.6] text-muted list-disc pl-5">
            <li>Pastikan lokasi dan urutan kejadian tertulis jelas.</li>
            <li>
              Simpan baik-baik nomor tiket dan PIN 6 digit yang muncul setelah
              pengiriman karena PIN hanya tampil satu kali.
            </li>
            <li>
              Target respons awal: <strong className="text-dark">1 x 24 jam</strong> untuk kasus
              sensitif, dan <strong className="text-dark">3 hari kerja</strong> untuk kategori
              lainnya.
            </li>
          </ul>
        </section>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white border border-line rounded-lg p-4 sm:p-9 space-y-7 sm:space-y-8"
        >
            {/* 1. Kategori */}
            <fieldset>
              <legend className="block text-[15px] font-bold text-dark mb-1.5">
                1. Kategori Laporan <span className="text-[#b42318]">*</span>
              </legend>
              <p className="text-[13.5px] text-muted mb-4">
                Pilih satu kategori yang paling menggambarkan masalah utama.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {categories.map((cat) => {
                  const active = categoryCode === cat.code
                  return (
                    <button
                      key={cat.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setCategoryCode(cat.code)
                        setErrors((prev) => ({ ...prev, categoryCode: undefined }))
                      }}
                      className={`flex flex-col items-start gap-2 rounded border p-3.5 min-h-[82px] text-left transition-colors ${
                        active
                          ? 'border-accent bg-[#fff8e1] text-dark'
                          : 'border-line bg-white hover:border-dark/35 text-dark'
                      }`}
                    >
                      <Icon
                        name={cat.icon}
                        className={active ? 'text-accent-dark' : 'text-muted'}
                      />
                      <span className="text-[13.5px] font-semibold leading-tight">
                        {cat.name}
                      </span>
                    </button>
                  )
                })}
              </div>
              {errors.categoryCode && (
                <p className="mt-2 text-[13px] font-medium text-[#b42318]">
                  {errors.categoryCode}
                </p>
              )}

              {selectedCategory?.is_sensitive && (
                <div className="mt-4 p-4 rounded border-l-4 border-accent bg-[#fff8e1] text-[13.5px] leading-[1.6] text-[#5e4200]">
                  <strong className="block text-dark mb-1">
                    Kategori Sensitif: Penanganan Terbatas
                  </strong>
                  Laporan ini hanya dapat diakses oleh Satgas PPKPT dan petugas
                  berwenang (target respons awal 1 x 24 jam). Mediasi
                  dinonaktifkan untuk kategori ini. Anda dapat memilih mode{' '}
                  <strong>Anonim</strong> atau <strong>Rahasia</strong>.
                </div>
              )}
            </fieldset>

            {/* 2. Mode Identitas */}
            <fieldset>
              <legend className="block text-[15px] font-bold text-dark mb-1.5">
                2. Mode Identitas Pelapor
              </legend>
              <div className="grid sm:grid-cols-3 gap-3 mt-3">
                {IDENTITY_MODES.map((mode) => {
                  const active = identityMode === mode.value
                  return (
                    <label
                      key={mode.value}
                      className={`cursor-pointer rounded border p-4 transition-colors focus-within:outline focus-within:outline-[3px] focus-within:outline-accent focus-within:outline-offset-2 ${
                        active
                          ? 'border-accent bg-[#fff8e1]'
                          : 'border-line bg-white hover:border-dark/35'
                      }`}
                    >
                      <input
                        type="radio"
                        name="identity_mode"
                        value={mode.value}
                        checked={active}
                        onChange={(e) => {
                          setIdentityMode(e.target.value)
                          setErrors((prev) => ({ ...prev, identityMode: undefined }))
                        }}
                        className="sr-only"
                      />
                      <span className="block text-[14.5px] font-bold text-dark mb-1">
                        {mode.label}
                      </span>
                      <span className="block text-[12.5px] leading-[1.5] text-muted">
                        {mode.desc}
                      </span>
                    </label>
                  )
                })}
              </div>

              {requiresLogin && (
                <div className="mt-3">
                  <InlineAlert tone="warning" title={`Mode ${identityMode} memerlukan login`}>
                    <p>
                      Untuk mengirim laporan dengan identitas{' '}
                      <strong>{identityMode}</strong>, masuk terlebih dahulu
                      menggunakan akun mahasiswa Anda, atau pilih mode{' '}
                      <strong>Anonim</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/login?redirect=/lapor')}
                      className="mt-2.5 inline-flex items-center justify-center rounded bg-dark px-4 min-h-[44px] text-[13px] font-semibold text-white hover:bg-[#32353b] transition-colors"
                    >
                      Masuk Akun Sekarang
                    </button>
                  </InlineAlert>
                </div>
              )}

              {isAuthenticated && identityMode !== 'ANONIM' && (
                <p className="mt-2.5 text-[13px] text-muted">
                  Terkait dengan akun: <strong className="text-dark">{user?.name}</strong> (
                  {user?.nim_nip}).
                </p>
              )}
              {errors.identityMode && (
                <p className="mt-2 text-[13px] font-medium text-[#b42318]">
                  {errors.identityMode}
                </p>
              )}
            </fieldset>

            {/* 3. Detail Kejadian */}
            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="report-location"
                  className="block text-[14px] font-bold text-dark mb-1.5"
                >
                  Lokasi Kejadian <span className="text-[#b42318]">*</span>
                </label>
                <input
                  id="report-location"
                  type="text"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value)
                    setErrors((prev) => ({ ...prev, location: undefined }))
                  }}
                  placeholder="Contoh: Gedung A, Ruang 301"
                  className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                {errors.location && (
                  <p className="mt-1.5 text-[13px] font-medium text-[#b42318]">
                    {errors.location}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="report-date"
                  className="block text-[14px] font-bold text-dark mb-1.5"
                >
                  Waktu Kejadian <span className="text-[#b42318]">*</span>
                </label>
                <input
                  id="report-date"
                  type="datetime-local"
                  value={incidentAt}
                  max={toLocalDateTimeInputValue()}
                  onChange={(e) => {
                    setIncidentAt(e.target.value)
                    setErrors((prev) => ({ ...prev, incidentAt: undefined }))
                  }}
                  className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                {errors.incidentAt && (
                  <p className="mt-1.5 text-[13px] font-medium text-[#b42318]">
                    {errors.incidentAt}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="report-related-party"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Pihak atau Unit Terkait (opsional)
              </label>
              <input
                id="report-related-party"
                type="text"
                value={relatedParty}
                onChange={(e) => setRelatedParty(e.target.value)}
                placeholder="Contoh: Pengelola Laboratorium Komputer atau Subbagian Akademik"
                className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>

            <div>
              <label
                htmlFor="report-desc"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Kronologi / Uraian Laporan{' '}
                <span className="text-[#b42318]">*</span>
              </label>
              <textarea
                id="report-desc"
                rows={5}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value)
                  setErrors((prev) => ({ ...prev, description: undefined }))
                }}
                placeholder="Ceritakan urutan kejadian, pihak atau layanan terkait, serta dampak yang Anda alami..."
                className="w-full p-3.5 rounded border border-line text-[14px] leading-[1.6] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 resize-y"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[12.5px]">
                {errors.description ? (
                  <span className="font-medium text-[#b42318]">
                    {errors.description}
                  </span>
                ) : (
                  <span className="text-muted">Minimal 10 karakter.</span>
                )}
                <span className="text-muted">{description.trim().length} karakter</span>
              </div>
            </div>

            {/* 4. Urgensi & Preferensi Kontak */}
            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="report-urgency"
                  className="block text-[14px] font-bold text-dark mb-1.5"
                >
                  Tingkat Urgensi
                </label>
                <select
                  id="report-urgency"
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value)}
                  className="w-full h-[46px] px-3.5 rounded border border-line bg-white text-[14px] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                >
                  {URGENCY_LEVELS.map((lvl) => (
                    <option key={lvl.value} value={lvl.value}>
                      {lvl.label}: {lvl.desc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-contact"
                  className="block text-[14px] font-bold text-dark mb-1.5"
                >
                  Preferensi Komunikasi Aman{' '}
                  <span className="text-[#b42318]">*</span>
                </label>
                <select
                  id="report-contact"
                  value={contactChannel}
                  onChange={(e) => {
                    setContactChannel(e.target.value)
                    setContactValue('')
                    setErrors((prev) => ({ ...prev, contactPref: undefined }))
                  }}
                  className="w-full h-[46px] px-3.5 rounded border border-line bg-white text-[14px] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                >
                  {CONTACT_CHANNELS.map((ch) => (
                    <option key={ch.value} value={ch.value}>
                      {ch.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {contactChannel !== 'jalur aman aplikasi' && (
              <div className="space-y-2">
                <label
                  htmlFor="report-contact-value"
                  className="block text-[14px] font-bold text-dark"
                >
                  {selectedChannel.inputLabel}{' '}
                  <span className="text-[#b42318]">*</span>
                </label>
                <input
                  id="report-contact-value"
                  type={selectedChannel.inputType}
                  value={contactValue}
                  onChange={(e) => {
                    setContactValue(e.target.value)
                    setErrors((prev) => ({ ...prev, contactPref: undefined }))
                  }}
                  placeholder={selectedChannel.placeholder}
                  className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                {errors.contactPref && (
                  <p className="text-[13px] font-medium text-[#b42318]">
                    {errors.contactPref}
                  </p>
                )}
                {identityMode !== 'TERBUKA' && (
                  <p className="text-[12.5px] leading-[1.5] text-[#755000] bg-[#fff8e1] border border-[#f2d070] rounded px-3.5 py-2.5">
                    Catatan privasi: mode <strong>{identityMode}</strong> tetap
                    mencantumkan informasi kontak ini kepada petugas yang
                    berwenang menangani laporan. Jika tidak ingin identitas
                    pribadi terlihat, pilih <strong>Jalur Aman Aplikasi</strong>.
                  </p>
                )}
              </div>
            )}

            {/* 5. Bukti Pendukung */}
            <div>
              <label
                htmlFor="report-evidence"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Lampiran Bukti (opsional)
              </label>
              <p className="text-[13px] text-muted mb-3">
                Maksimal 5 gambar (JPG, PNG, atau WebP), ukuran maks 20 MB per
                berkas. Metadata foto (EXIF) otomatis dibersihkan di server.
              </p>
              <div className="rounded-lg border border-dashed border-[#c7cbd3] bg-surface p-5 text-center">
                <input
                  ref={fileInputRef}
                  id="report-evidence"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFiles(e.target.files)}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[44px] text-[14px] font-semibold text-dark hover:border-dark transition-colors"
                >
                  Pilih Berkas Gambar
                </button>
                <p className="mt-2 text-[12.5px] text-muted">
                  {files.length} / {MAX_FILES} berkas dipilih
                </p>
              </div>
              {fileError && (
                <p className="mt-2 text-[13px] font-medium text-[#b42318]">
                  {fileError}
                </p>
              )}
              {files.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {files.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded border border-line bg-white px-3.5 py-2.5 text-[13.5px]"
                    >
                      <span className="truncate text-dark font-medium">
                        {file.name}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[12px] text-muted">
                          {(file.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          className="min-h-[36px] px-2 text-[12.5px] font-semibold text-[#b42318] hover:underline"
                        >
                          Hapus
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {submitError && <InlineAlert tone="error">{submitError}</InlineAlert>}

            <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-4">
              <p className="text-[12.5px] text-muted max-w-[380px]">
                Data laporan Anda dikirim secara aman dan terenkripsi ke SIMPUL FT.
              </p>
              <button
                type="submit"
                disabled={isSubmitting || requiresLogin}
                className="w-full sm:w-auto inline-flex items-center justify-center rounded bg-accent px-7 min-h-[48px] text-[15px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
              >
                {isSubmitting ? 'Mengirim Laporan...' : 'Kirim Laporan'}
              </button>
            </div>
          </form>
      </div>
    </main>
  )
}
