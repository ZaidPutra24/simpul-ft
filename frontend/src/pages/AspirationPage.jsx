import { useState } from 'react'
import { ASPIRATION_TOPICS } from '../data/formOptions'

export function AspirationPage({ onNavigate }) {
  const [topic, setTopic] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(null)

  const validate = () => {
    const next = {}
    if (!topic) next.topic = 'Pilih topik aspirasi.'
    if (subject.trim().length < 5) {
      next.subject = 'Judul aspirasi minimal 5 karakter.'
    }
    if (message.trim().length < 15) {
      next.message = 'Isi aspirasi minimal 15 karakter.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    setSubmitError('')
    if (!validate()) return
    setIsSubmitting(true)
    try {
      const selected = ASPIRATION_TOPICS.find((t) => t.value === topic)
      setSubmitted({
        topicLabel: selected?.label || topic,
        subject: subject.trim(),
        message: message.trim(),
        createdAt: new Date().toLocaleString('id-ID'),
      })
    } catch {
      setSubmitError('Gagal menyiapkan aspirasi. Silakan coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReset = () => {
    setTopic('')
    setSubject('')
    setMessage('')
    setErrors({})
    setSubmitted(null)
  }

  return (
    <main className="min-h-screen bg-surface pt-[104px] pb-20">
      <div className="w-[88%] md:w-[84%] max-w-[780px] mx-auto">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="text-[14px] font-semibold text-muted hover:text-dark mb-4 inline-flex items-center gap-1.5"
        >
          ← Kembali ke Beranda
        </button>

        <h1 className="text-[32px] sm:text-[40px] font-extrabold tracking-[-0.035em] text-dark leading-[1.12]">
          Sampaikan Aspirasi
        </h1>
        <p className="mt-3 text-muted leading-[1.6] max-w-[620px] mb-8">
          Gunakan halaman ini untuk menyampaikan saran, usulan perbaikan
          layanan, atau masukan bagi Fakultas Teknik tanpa mengajukan laporan
          pengaduan.
        </p>

        {submitted ? (
          <div className="bg-white border border-line rounded-lg p-7 sm:p-10">
            <div className="inline-flex items-center gap-2 rounded bg-[#fff8e1] border border-[#f7d97e] px-3 py-1.5 text-[12.5px] font-semibold text-accent-ink mb-5">
              Mode Pratinjau (belum terhubung ke server backend)
            </div>
            <h2 className="text-[24px] font-bold text-dark mb-2">
              Aspirasi Tercatat di Pratinjau
            </h2>
            <p className="text-[14.5px] text-muted mb-6">
              Saat backend aktif, aspirasi akan dikirim ke endpoint{' '}
              <code className="text-[13px] bg-surface px-1.5 py-0.5 rounded">
                POST /api/v1/simpul/aspirations
              </code>{' '}
              dengan status awal <strong>diajukan</strong>.
            </p>

            <div className="rounded border border-line bg-surface p-5 space-y-2.5 text-[14px] mb-7">
              <div>
                <span className="text-muted">Topik: </span>
                <strong className="text-dark">{submitted.topicLabel}</strong>
              </div>
              <div>
                <span className="text-muted">Judul: </span>
                <strong className="text-dark">{submitted.subject}</strong>
              </div>
              <div className="pt-2 border-t border-line text-dark leading-[1.6]">
                {submitted.message}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center rounded bg-accent px-5 py-3 text-[14px] font-semibold text-dark hover:bg-accent-hover transition-colors"
              >
                Kirim Aspirasi Lain
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 py-3 text-[14px] font-semibold text-dark hover:border-dark transition-colors"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-white border border-line rounded-lg p-6 sm:p-9 space-y-6"
          >
            <div>
              <label
                htmlFor="asp-topic"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Topik Aspirasi <span className="text-[#b42318]">*</span>
              </label>
              <select
                id="asp-topic"
                value={topic}
                onChange={(e) => {
                  setTopic(e.target.value)
                  setErrors((prev) => ({ ...prev, topic: undefined }))
                }}
                className="w-full h-[46px] px-3.5 rounded border border-line bg-white text-[14px] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                <option value="">Pilih topik...</option>
                {ASPIRATION_TOPICS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              {errors.topic && (
                <p className="mt-1.5 text-[13px] font-medium text-[#b42318]">
                  {errors.topic}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="asp-subject"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Judul Singkat <span className="text-[#b42318]">*</span>
              </label>
              <input
                id="asp-subject"
                type="text"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value)
                  setErrors((prev) => ({ ...prev, subject: undefined }))
                }}
                placeholder="Contoh: Penambahan stop kontak di ruang baca"
                className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
              {errors.subject && (
                <p className="mt-1.5 text-[13px] font-medium text-[#b42318]">
                  {errors.subject}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="asp-message"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Uraian Saran / Masukan <span className="text-[#b42318]">*</span>
              </label>
              <textarea
                id="asp-message"
                rows={5}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value)
                  setErrors((prev) => ({ ...prev, message: undefined }))
                }}
                placeholder="Jelaskan usulan Anda beserta manfaat atau konteksnya..."
                className="w-full p-3.5 rounded border border-line text-[14px] leading-[1.6] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 resize-y"
              />
              {errors.message && (
                <p className="mt-1.5 text-[13px] font-medium text-[#b42318]">
                  {errors.message}
                </p>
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

            <div className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-4">
              <p className="text-[12.5px] text-muted max-w-[360px]">
                Catatan: saat terhubung ke backend, pengiriman aspirasi
                memerlukan akun mahasiswa yang sudah login.
              </p>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center rounded bg-accent px-7 py-3.5 text-[15px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
              >
                {isSubmitting ? 'Mengirim...' : 'Kirim Aspirasi'}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  )
}
