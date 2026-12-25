import { useMemo, useRef, useState } from 'react'
import {
  IDENTITY_MODES,
  REPORT_CATEGORIES,
  URGENCY_LEVELS,
} from '../data/formOptions'
import { Icon } from '../components/Icon'

const MAX_FILES = 5
const MAX_BYTES = 20 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function generatePreviewTicket() {
  const hex = Array.from({ length: 16 }, () =>
    Math.floor(Math.random() * 16).toString(16).toUpperCase()
  ).join('')
  const pin = String(Math.floor(100000 + Math.random() * 900000))
  return { ticketNo: `SFT-${hex}`, pin }
}

export function ReportPage({ onNavigate }) {
  const [categoryCode, setCategoryCode] = useState('')
  const [identityMode, setIdentityMode] = useState('ANONIM')
  const [urgency, setUrgency] = useState('normal')
  const [incidentAt, setIncidentAt] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [contactPref, setContactPref] = useState('')
  const [files, setFiles] = useState([])
  const [fileError, setFileError] = useState('')
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(null)
  const [copied, setCopied] = useState(false)
  const fileInputRef = useRef(null)

  const selectedCategory = useMemo(
    () => REPORT_CATEGORIES.find((c) => c.code === categoryCode) || null,
    [categoryCode]
  )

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

  const validate = () => {
    const nextErrors = {}
    if (!categoryCode) nextErrors.categoryCode = 'Pilih salah satu kategori laporan.'
    if (!location.trim()) nextErrors.location = 'Tuliskan lokasi kejadian secara spesifik.'
    if (description.trim().length < 20) {
      nextErrors.description = 'Jelaskan kronologi kejadian minimal 20 karakter.'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    setSubmitError('')
    if (!validate()) return

    setIsSubmitting(true)
    try {
      const { ticketNo, pin } = generatePreviewTicket()
      setSubmitted({
        ticketNo,
        pin,
        identityMode,
        urgency,
        category: selectedCategory,
        location: location.trim(),
        incidentAt,
        fileCount: files.length,
        createdAt: new Date().toLocaleString('id-ID'),
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setSubmitError('Gagal menyiapkan draf laporan. Silakan coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyTicket = async () => {
    if (!submitted) return
    const text = `Nomor Tiket: ${submitted.ticketNo}\nPIN Akses: ${submitted.pin}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  const resetForm = () => {
    setCategoryCode('')
    setIdentityMode('ANONIM')
    setUrgency('normal')
    setIncidentAt('')
    setLocation('')
    setDescription('')
    setContactPref('')
    setFiles([])
    setFileError('')
    setErrors({})
    setSubmitted(null)
    setCopied(false)
  }

  if (submitted) {
    return (
      <main className="min-h-screen bg-surface pt-[112px] pb-20">
        <div className="w-[88%] md:w-[84%] max-w-[760px] mx-auto">
          <div className="bg-white border border-line rounded-lg p-7 sm:p-10 shadow-sm">
            <div className="inline-flex items-center gap-2 rounded bg-[#fff8e1] border border-[#f7d97e] px-3 py-1.5 text-[12.5px] font-semibold text-accent-ink mb-5">
              Mode Pratinjau (belum terhubung ke server backend)
            </div>
            <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-[-0.03em] text-dark mb-3">
              Draf Laporan Siap Dikirim
            </h1>
            <p className="text-muted text-[15px] leading-[1.65] mb-7">
              Saat backend aktif, sistem akan menyimpan laporan Anda dan
              menampilkan nomor tiket serta PIN akses <strong>satu kali</strong>.
              Simpan keduanya untuk memantau perkembangan laporan.
            </p>

            <div className="grid sm:grid-cols-2 gap-4 p-5 rounded-lg bg-[#141517] text-white mb-6">
              <div>
                <span className="block text-[11px] uppercase tracking-[0.8px] text-[#b8bcc6] mb-1">
                  Contoh Nomor Tiket
                </span>
                <strong className="font-mono text-[16px] sm:text-[17px] tracking-[0.5px] break-all text-accent">
                  {submitted.ticketNo}
                </strong>
              </div>
              <div>
                <span className="block text-[11px] uppercase tracking-[0.8px] text-[#b8bcc6] mb-1">
                  Contoh PIN Akses
                </span>
                <strong className="font-mono text-[20px] tracking-[4px] text-white">
                  {submitted.pin}
                </strong>
              </div>
            </div>

            <dl className="grid sm:grid-cols-2 gap-y-3 gap-x-6 text-[14px] border-t border-b border-line py-5 mb-7">
              <div>
                <dt className="text-muted">Kategori</dt>
                <dd className="font-semibold text-dark mt-0.5">
                  {submitted.category?.name}
                  {submitted.category?.isSensitive ? ' (Sensitif)' : ''}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Mode Identitas</dt>
                <dd className="font-semibold text-dark mt-0.5">
                  {submitted.identityMode}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Lokasi</dt>
                <dd className="font-semibold text-dark mt-0.5">
                  {submitted.location}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Lampiran Bukti</dt>
                <dd className="font-semibold text-dark mt-0.5">
                  {submitted.fileCount} berkas
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleCopyTicket}
                className="inline-flex items-center justify-center rounded bg-accent px-5 py-3 text-[14px] font-semibold text-dark hover:bg-accent-hover transition-colors"
              >
                {copied ? 'Berhasil Disalin' : 'Salin Tiket & PIN'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 py-3 text-[14px] font-semibold text-dark hover:border-dark transition-colors"
              >
                Buat Laporan Lain
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center justify-center rounded px-4 py-3 text-[14px] font-semibold text-muted hover:text-dark transition-colors"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-surface pt-[104px] pb-20">
      <div className="w-[88%] md:w-[84%] max-w-[1100px] mx-auto">
        <div className="mb-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-[14px] font-semibold text-muted hover:text-dark mb-4 inline-flex items-center gap-1.5"
          >
            ← Kembali ke Beranda
          </button>
          <h1 className="text-[32px] sm:text-[40px] font-extrabold tracking-[-0.035em] text-dark leading-[1.12]">
            Buat Laporan Pengaduan
          </h1>
          <p className="mt-3 text-muted max-w-[680px] leading-[1.6]">
            Sampaikan kejadian yang Anda alami atau saksikan di lingkungan
            Fakultas Teknik UHO. Semua bidang pada formulir ini sudah
            disesuaikan dengan struktur data API SIMPUL FT.
          </p>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-white border border-line rounded-lg p-6 sm:p-9 space-y-8"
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
                {REPORT_CATEGORIES.map((cat) => {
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
                      className={`flex flex-col items-start gap-2 rounded border p-3.5 text-left transition-colors ${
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

              {selectedCategory?.isSensitive && (
                <div className="mt-4 p-4 rounded border-l-4 border-accent bg-[#fff8e1] text-[13.5px] leading-[1.6] text-[#5e4200]">
                  <strong className="block text-dark mb-1">
                    Kategori Sensitif: Penanganan Terbatas
                  </strong>
                  Laporan ini hanya dapat diakses oleh Satgas PPKPT dan petugas
                  berwenang. Opsi mediasi dinonaktifkan untuk kategori ini.
                  Gunakan mode <strong>Anonim</strong> atau{' '}
                  <strong>Rahasia</strong> bila diperlukan.
                </div>
              )}
            </fieldset>

            {/* 2. Mode Identitas */}
            <div>
              <label className="block text-[15px] font-bold text-dark mb-1.5">
                2. Mode Identitas Pelapor
              </label>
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
                        onChange={(e) => setIdentityMode(e.target.value)}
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
              {identityMode !== 'ANONIM' && (
                <p className="mt-2.5 text-[12.5px] text-muted">
                  Catatan: saat terhubung ke backend, mode{' '}
                  <strong>{identityMode}</strong> memerlukan akun mahasiswa
                  yang sudah masuk (Bearer token).
                </p>
              )}
            </div>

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
                  Waktu Kejadian (opsional)
                </label>
                <input
                  id="report-date"
                  type="datetime-local"
                  value={incidentAt}
                  onChange={(e) => setIncidentAt(e.target.value)}
                  className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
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
                  <span className="text-muted">Minimal 20 karakter.</span>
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
                  Preferensi Kontak (opsional)
                </label>
                <input
                  id="report-contact"
                  type="text"
                  value={contactPref}
                  onChange={(e) => setContactPref(e.target.value)}
                  placeholder="Contoh: email atau telepon"
                  className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
            </div>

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
                file. Samarkan data pribadi yang tidak relevan sebelum
                mengunggah.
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
                  className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 py-2.5 text-[14px] font-semibold text-dark hover:border-dark transition-colors"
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
                          className="text-[12.5px] font-semibold text-[#b42318] hover:underline"
                        >
                          Hapus
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded border border-[#f5c2c0] bg-[#fef3f2] px-4 py-3 text-[13.5px] font-medium text-[#b42318]"
              >
                {submitError}
              </div>
            )}

            <div className="pt-2 border-t border-line flex flex-wrap items-center justify-between gap-4">
              <p className="text-[12.5px] text-muted max-w-[380px]">
                Pratinjau UI: pengiriman saat ini hanya membuat contoh tiket
                secara lokal di browser.
              </p>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center rounded bg-accent px-7 py-3.5 text-[15px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
              >
                {isSubmitting ? 'Mengirim...' : 'Kirim Laporan'}
              </button>
            </div>
          </form>

          <aside className="bg-white border border-line rounded-lg p-6 space-y-5 lg:sticky lg:top-[96px]">
            <h2 className="text-[17px] font-bold text-dark">
              Sebelum Mengirim
            </h2>
            <ul className="space-y-3 text-[13.5px] leading-[1.6] text-muted list-disc pl-5">
              <li>Pastikan lokasi dan urutan kejadian tertulis jelas.</li>
              <li>
                Untuk laporan <strong>Anonim</strong>, simpan baik-baik nomor
                tiket dan PIN 6 digit karena hanya tampil satu kali.
              </li>
              <li>
                Metadata foto (EXIF) akan otomatis dibersihkan saat diunggah ke
                backend.
              </li>
              <li>
                Target respons awal: <strong>1 × 24 jam</strong> untuk kasus
                sensitif, dan <strong>3 hari kerja</strong> untuk kategori
                lainnya.
              </li>
            </ul>
            <div className="pt-4 border-t border-line">
              <p className="text-[13px] text-muted mb-2">
                Hanya ingin menyampaikan saran atau usulan tanpa pengaduan?
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/aspirasi')}
                className="text-[14px] font-semibold text-accent-ink hover:underline"
              >
                Buka Form Aspirasi
              </button>
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
