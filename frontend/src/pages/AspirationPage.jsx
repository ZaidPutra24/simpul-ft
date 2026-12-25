import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { ASPIRATION_TOPICS } from '../data/formOptions'
import { createAspirationApi, listMyAspirationsApi } from '../lib/api'
import { formatDateTime } from '../lib/constants'

export function AspirationPage({ onNavigate }) {
  const { isAuthenticated, isInitializing, user } = useAuth()
  const [topicCategory, setTopicCategory] = useState('')
  const [subject, setSubject] = useState('')
  const [content, setContent] = useState('')
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [mine, setMine] = useState([])
  const [loadingMine, setLoadingMine] = useState(false)
  const [mineError, setMineError] = useState(null)

  const loadMine = useCallback(async () => {
    if (!isAuthenticated) return
    setLoadingMine(true)
    setMineError(null)
    try {
      const data = await listMyAspirationsApi()
      setMine(Array.isArray(data) ? data : [])
    } catch (err) {
      setMineError(err)
    } finally {
      setLoadingMine(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    loadMine()
  }, [loadMine])

  const validate = () => {
    const next = {}
    if (!topicCategory) next.topicCategory = 'Pilih bidang aspirasi.'
    if (subject.trim().length < 4) {
      next.subject = 'Judul singkat minimal 4 karakter.'
    }
    if (content.trim().length < 10) {
      next.content = 'Uraian aspirasi minimal 10 karakter.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError('')
    setSubmitSuccess('')
    if (!validate()) return

    const topicLabel =
      ASPIRATION_TOPICS.find((t) => t.value === topicCategory)?.label || topicCategory
    const composedTopic = `${topicLabel}: ${subject.trim()}`.slice(0, 200)

    setIsSubmitting(true)
    try {
      await createAspirationApi({
        topic: composedTopic,
        content: content.trim(),
      })
      setTopicCategory('')
      setSubject('')
      setContent('')
      setSubmitSuccess('Aspirasi berhasil dikirim dan berstatus diajukan.')
      await loadMine()
    } catch (err) {
      setSubmitError(err?.message || 'Gagal mengirim aspirasi. Silakan coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="py-8 sm:py-10 px-5 sm:px-8 lg:px-10">
      <div className="max-w-[960px] mx-auto space-y-8">
        <div>
          <h1 className="text-[32px] sm:text-[40px] font-extrabold tracking-[-0.035em] text-dark leading-[1.12]">
            Sampaikan Aspirasi
          </h1>
          <p className="mt-3 text-muted leading-[1.6] max-w-[660px]">
            Ruang saran, usulan perbaikan layanan akademik, fasilitas, dan
            kegiatan kemahasiswaan Fakultas Teknik tanpa perlu membuat laporan
            pengaduan.
          </p>
        </div>

        {isInitializing ? (
          <LoadingState label="Memeriksa sesi akun..." />
        ) : !isAuthenticated ? (
          <section className="bg-white border border-line rounded-lg p-7 sm:p-9 max-w-[640px]">
            <h2 className="text-[20px] font-bold text-dark mb-2">
              Masuk untuk Menyampaikan Aspirasi
            </h2>
            <p className="text-[14.5px] text-muted leading-[1.65] mb-6">
              Sesuai ketentuan layanan SIMPUL FT, pengiriman aspirasi memerlukan
              akun civitas yang aktif agar tanggapan resmi fakultas dapat
              tercatat pada akun Anda. Jika Anda ingin melapor secara anonim,
              gunakan formulir pengaduan.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/login?redirect=/aspirasi')}
                className="inline-flex items-center justify-center rounded bg-dark px-6 min-h-[46px] text-[14.5px] font-semibold text-white hover:bg-[#32353b] transition-colors"
              >
                Masuk Akun
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/lapor')}
                className="inline-flex items-center justify-center rounded bg-accent px-6 min-h-[46px] text-[14.5px] font-semibold text-dark hover:bg-accent-hover transition-colors"
              >
                Buat Laporan Anonim
              </button>
            </div>
          </section>
        ) : (
          <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-7 items-start">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="bg-white border border-line rounded-lg p-6 sm:p-8 space-y-5"
            >
              <div>
                <h2 className="text-[19px] font-bold text-dark">
                  Formulir Aspirasi Baru
                </h2>
                <p className="text-[13px] text-muted mt-1">
                  Pengirim: <strong className="text-dark">{user?.name}</strong> (
                  {user?.nim_nip})
                </p>
              </div>

              <div>
                <label
                  htmlFor="asp-topic"
                  className="block text-[14px] font-bold text-dark mb-1.5"
                >
                  Bidang Aspirasi <span className="text-[#b42318]">*</span>
                </label>
                <select
                  id="asp-topic"
                  value={topicCategory}
                  onChange={(e) => {
                    setTopicCategory(e.target.value)
                    setErrors((prev) => ({ ...prev, topicCategory: undefined }))
                  }}
                  className="w-full h-[46px] px-3.5 rounded border border-line bg-white text-[14px] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                >
                  <option value="">Pilih bidang...</option>
                  {ASPIRATION_TOPICS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {errors.topicCategory && (
                  <p className="mt-1.5 text-[13px] font-medium text-[#b42318]">
                    {errors.topicCategory}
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
                  maxLength={140}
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
                  maxLength={4000}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value)
                    setErrors((prev) => ({ ...prev, content: undefined }))
                  }}
                  placeholder="Jelaskan usulan Anda beserta manfaat atau konteksnya..."
                  className="w-full p-3.5 rounded border border-line text-[14px] leading-[1.6] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 resize-y"
                />
                {errors.content && (
                  <p className="mt-1.5 text-[13px] font-medium text-[#b42318]">
                    {errors.content}
                  </p>
                )}
              </div>

              {submitError && <InlineAlert tone="error">{submitError}</InlineAlert>}
              {submitSuccess && <InlineAlert tone="success">{submitSuccess}</InlineAlert>}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto inline-flex items-center justify-center rounded bg-accent px-7 min-h-[48px] text-[15px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
              >
                {isSubmitting ? 'Mengirim...' : 'Kirim Aspirasi'}
              </button>
            </form>

            {/* User's Aspiration History */}
            <section className="space-y-4">
              <h2 className="text-[19px] font-bold text-dark">
                Riwayat Aspirasi Saya
              </h2>

              {loadingMine && <LoadingState label="Memuat riwayat aspirasi..." />}
              {!loadingMine && mineError && (
                <ErrorState
                  title="Gagal memuat aspirasi"
                  error={mineError}
                  onRetry={loadMine}
                />
              )}
              {!loadingMine && !mineError && mine.length === 0 && (
                <EmptyState
                  title="Belum ada aspirasi"
                  description="Aspirasi yang Anda kirim akan muncul di sini beserta tanggapan dari fakultas."
                />
              )}

              {!loadingMine && !mineError && mine.length > 0 && (
                <ul className="space-y-3">
                  {mine.map((item) => (
                    <li
                      key={item.id}
                      className="bg-white border border-line rounded-lg p-5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-[15px] font-bold text-dark">
                          {item.topic}
                        </h3>
                        <StatusBadge type="aspiration" value={item.status} />
                      </div>
                      <p className="text-[13.5px] text-dark/90 leading-[1.6] whitespace-pre-line">
                        {item.content}
                      </p>
                      <p className="text-[12px] text-muted">
                        Dikirim {formatDateTime(item.created_at)}
                      </p>
                      {item.response && (
                        <div className="mt-2 rounded border-l-[3px] border-accent bg-surface p-3.5 text-[13.5px]">
                          <strong className="block text-[12px] uppercase tracking-[0.04em] text-accent-ink mb-1">
                            Tanggapan Fakultas
                          </strong>
                          <p className="text-dark leading-[1.55] whitespace-pre-line">
                            {item.response}
                          </p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  )
}
